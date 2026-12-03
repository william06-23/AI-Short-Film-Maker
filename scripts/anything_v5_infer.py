#!/usr/bin/env python3
"""Local Anything V5 (SD 1.5) for Shortstage character sheets.

Reads a JSON job and writes front.png / side.png / back.png into --out-dir.
Prints one JSON object on stdout: {"ok": true}.

Env:
  ANYTHING_V5_CHECKPOINT  safetensors path
  ANYTHING_V5_IP_ADAPTER  folder that contains models/ip-adapter_sd15.safetensors
                          and models/image_encoder/ (only needed with a reference)
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

import torch
from diffusers import EulerAncestralDiscreteScheduler, StableDiffusionPipeline
from PIL import Image
DEFAULT_NEGATIVE = (
    "photorealistic, 3d render, low quality, blurry, deformed, extra limbs, "
    "watermark, text, collage"
)


@torch.no_grad()
def encode_clip(pipe: StableDiffusionPipeline, text: str, clip_skip: int) -> torch.Tensor:
    """Anything V5 CLIP skip 2 = penultimate CLIP layer, then final LayerNorm.

    Uses the real CLIP forward pass. Walking the layers by hand with this
    Transformers build collapsed every prompt into almost the same embedding,
    so the description never reached the image.
    """
    if clip_skip < 1:
        raise ValueError("clip_skip must be >= 1")

    tokenizer = pipe.tokenizer
    tokens = tokenizer(
        text,
        padding="max_length",
        max_length=tokenizer.model_max_length,
        truncation=True,
        return_tensors="pt",
    )
    untruncated = tokenizer(text, truncation=False, add_special_tokens=False).input_ids
    if len(untruncated) > tokenizer.model_max_length - 2:
        kept = tokenizer.decode(tokens.input_ids[0][1:-1])
        print(f"CLIP kept {tokenizer.model_max_length} tokens: {kept}", file=sys.stderr)

    text_encoder = pipe.text_encoder
    encoded = text_encoder(
        tokens.input_ids.to(text_encoder.device),
        output_hidden_states=True,
    )
    hidden_states = encoded.hidden_states
    if hidden_states is None or clip_skip >= len(hidden_states):
        raise ValueError(f"clip_skip {clip_skip} exceeds the CLIP hidden states")
    # hidden_states[-1] is the last layer. Skip 2 uses the penultimate layer.
    return text_encoder.final_layer_norm(hidden_states[-clip_skip])


def load_pipe(checkpoint: Path) -> StableDiffusionPipeline:
    pipe = StableDiffusionPipeline.from_single_file(
        str(checkpoint),
        torch_dtype=torch.float16,
        safety_checker=None,
    )
    pipe.scheduler = EulerAncestralDiscreteScheduler.from_config(pipe.scheduler.config)
    return pipe.to("cuda")


def load_ip_adapter(pipe: StableDiffusionPipeline) -> None:
    root = Path(os.environ.get("ANYTHING_V5_IP_ADAPTER", "")).expanduser()
    weights = root / "models" / "ip-adapter_sd15.safetensors"
    encoder = root / "models" / "image_encoder" / "model.safetensors"
    if not weights.is_file() or not encoder.is_file():
        raise FileNotFoundError(
            "IP-Adapter weights are missing. Set ANYTHING_V5_IP_ADAPTER to a folder "
            "with models/ip-adapter_sd15.safetensors and models/image_encoder/."
        )
    pipe.load_ip_adapter(
        str(root),
        subfolder="models",
        weight_name="ip-adapter_sd15.safetensors",
        image_encoder_folder="image_encoder",
    )


def resolve_reference(spec: object, produced: dict[str, Image.Image]) -> Image.Image | None:
    if not spec:
        return None
    if isinstance(spec, dict) and spec.get("view"):
        view_id = str(spec["view"])
        image = produced.get(view_id)
        if image is None:
            raise RuntimeError(f"Reference view '{view_id}' was not generated yet")
        return image
    if isinstance(spec, dict) and spec.get("file"):
        return Image.open(spec["file"]).convert("RGB")
    raise RuntimeError("Invalid reference spec")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--job", required=True)
    parser.add_argument("--out-dir", required=True)
    args = parser.parse_args()

    if not torch.cuda.is_available():
        print(json.dumps({"ok": False, "error": "CUDA is not available"}))
        return 1

    checkpoint = Path(os.environ.get("ANYTHING_V5_CHECKPOINT", "")).expanduser()
    if not checkpoint.is_file():
        print(
            json.dumps(
                {
                    "ok": False,
                    "error": "ANYTHING_V5_CHECKPOINT is missing. Point it at anything-v5.safetensors.",
                }
            )
        )
        return 1

    job = json.loads(Path(args.job).read_text(encoding="utf-8"))
    views = job.get("views") or []
    if not views:
        print(json.dumps({"ok": False, "error": "No views requested"}))
        return 1

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    width = int(job.get("width") or 512)
    height = int(job.get("height") or 768)
    steps = int(job.get("steps") or 28)
    guidance = float(job.get("guidance") or 7)
    clip_skip = int(job.get("clipSkip") or 2)
    negative = str(job.get("negative") or DEFAULT_NEGATIVE)

    pipe = load_pipe(checkpoint)
    negative_embeds = encode_clip(pipe, negative, clip_skip)
    produced: dict[str, Image.Image] = {}
    ip_loaded = False

    for view in views:
        view_id = str(view["id"])
        if view_id not in {"front", "side", "back"}:
            raise RuntimeError(f"Unexpected view '{view_id}'")
        reference = resolve_reference(view.get("reference"), produced)
        if reference is not None and not ip_loaded:
            load_ip_adapter(pipe)
            ip_loaded = True

        prompt_embeds = encode_clip(pipe, str(view.get("prompt") or ""), clip_skip)
        generator = torch.Generator(device="cuda").manual_seed(int(view.get("seed") or 0))
        call = {
            "prompt_embeds": prompt_embeds,
            "negative_prompt_embeds": negative_embeds,
            "num_inference_steps": steps,
            "guidance_scale": guidance,
            "width": width,
            "height": height,
            "generator": generator,
        }
        if reference is not None:
            pipe.set_ip_adapter_scale(float(view.get("scale") or 0.75))
            call["ip_adapter_image"] = reference

        image = pipe(**call).images[0]
        produced[view_id] = image
        image.save(out_dir / f"{view_id}.png")

    print(json.dumps({"ok": True, "views": list(produced)}))
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as exc:  # noqa: BLE001 — last line must be JSON for the API
        print(json.dumps({"ok": False, "error": str(exc)}))
        sys.exit(1)
