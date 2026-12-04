#!/usr/bin/env python3
"""Local NoobAI XL V-Pred 1.0 (SDXL) for Shortstage character sheets.

This checkpoint is v-prediction. Euler + prediction_type=v_prediction +
rescale_betas_zero_snr is required. Other samplers do not match the model card.

Env:
  NOOBAI_XL_CHECKPOINT  path to NoobAI-XL-Vpred-v1.0.safetensors
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
from pathlib import Path

import torch
from diffusers import EulerDiscreteScheduler, StableDiffusionXLPipeline
from PIL import Image


def load_pipe(
    checkpoint: Path,
    *,
    prediction_type: str,
    rescale_betas_zero_snr: bool,
) -> StableDiffusionXLPipeline:
    pipe = StableDiffusionXLPipeline.from_single_file(
        str(checkpoint),
        torch_dtype=torch.float16,
    )
    pipe.scheduler = EulerDiscreteScheduler.from_config(
        pipe.scheduler.config,
        prediction_type=prediction_type,
        rescale_betas_zero_snr=rescale_betas_zero_snr,
    )
    if hasattr(pipe.vae, "enable_slicing"):
        pipe.vae.enable_slicing()
    # Slice attention so the SDXL UNet can sample on an 8GB GPU.
    pipe.enable_attention_slicing()
    pipe.set_progress_bar_config(disable=True)
    return pipe.to("cuda")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--job", required=True)
    parser.add_argument("--out-dir", required=True)
    args = parser.parse_args()

    if not torch.cuda.is_available():
        print(json.dumps({"ok": False, "error": "CUDA is not available"}))
        return 1

    checkpoint = Path(os.environ.get("NOOBAI_XL_CHECKPOINT", "")).expanduser()
    if not checkpoint.is_file():
        print(
            json.dumps(
                {
                    "ok": False,
                    "error": "NOOBAI_XL_CHECKPOINT is missing. Point it at NoobAI-XL-Vpred-v1.0.safetensors.",
                }
            )
        )
        return 1

    job = json.loads(Path(args.job).read_text(encoding="utf-8"))
    views = job.get("views") or []
    if not views:
        print(json.dumps({"ok": False, "error": "No views requested"}))
        return 1

    if job.get("predictionType") != "v_prediction":
        print(
            json.dumps(
                {
                    "ok": False,
                    "error": "NoobAI XL V-Pred must use predictionType v_prediction.",
                }
            )
        )
        return 1
    if job.get("scheduler") not in (None, "euler"):
        print(
            json.dumps(
                {
                    "ok": False,
                    "error": "NoobAI XL V-Pred needs the Euler scheduler. Other samplers do not match this checkpoint.",
                }
            )
        )
        return 1

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    width = int(job.get("width") or 832)
    height = int(job.get("height") or 1216)
    steps = int(job.get("steps") or 28)
    guidance = float(job.get("guidance") or 5)
    negative = str(job.get("negative") or "")
    rescale = bool(job.get("rescaleBetasZeroSnr", True))

    pipe = load_pipe(
        checkpoint,
        prediction_type="v_prediction",
        rescale_betas_zero_snr=rescale,
    )
    if pipe.scheduler.config.prediction_type != "v_prediction":
        raise RuntimeError("Scheduler did not switch to v_prediction")
    print(
        f"scheduler=euler prediction={pipe.scheduler.config.prediction_type} "
        f"zero_snr={pipe.scheduler.config.rescale_betas_zero_snr} "
        f"{width}x{height} steps={steps} guidance={guidance}",
        file=sys.stderr,
    )

    for view in views:
        view_id = str(view["id"])
        if view_id not in {"front", "side", "back"}:
            raise RuntimeError(f"Unexpected view '{view_id}'")
        started = time.perf_counter()

        def on_step(_pipe, step, _timestep, callback_kwargs, started=started, view_id=view_id):
            if step in (0, 1) or step + 1 == steps:
                print(
                    f"{view_id} step {step + 1}/{steps} {time.perf_counter() - started:.1f}s",
                    file=sys.stderr,
                )
            return callback_kwargs

        generator = torch.Generator(device="cuda").manual_seed(int(view.get("seed") or 0))
        image = pipe(
            prompt=str(view.get("prompt") or ""),
            negative_prompt=negative,
            width=width,
            height=height,
            num_inference_steps=steps,
            guidance_scale=guidance,
            generator=generator,
            callback_on_step_end=on_step,
        ).images[0]
        if not isinstance(image, Image.Image):
            raise RuntimeError("NoobAI XL returned no image")
        image.save(out_dir / f"{view_id}.png")
        print(f"{view_id} saved {time.perf_counter() - started:.1f}s", file=sys.stderr)

    print(json.dumps({"ok": True, "views": [str(view["id"]) for view in views]}))
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as exc:  # noqa: BLE001 — last line must be JSON for the API
        print(json.dumps({"ok": False, "error": str(exc)}))
        sys.exit(1)
