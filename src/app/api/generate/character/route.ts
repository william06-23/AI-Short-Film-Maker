import { NextResponse } from "next/server";

import { requireFalAccess } from "@/lib/api-auth";
import {
  assertDataUriOrEmpty,
  clampText,
  MAX_MEDIA_JSON_BODY_BYTES,
  rateLimit,
  readJsonBody,
} from "@/lib/api-guard";
import {
  ANYTHING_V5,
  FAL_MODELS,
  FLUX_IP_ADAPTER,
  SD15_IP_ADAPTER,
  falSubscribe,
  uploadMediaUrl,
  type FalFile,
} from "@/lib/fal-server";
import { IMAGE_MODELS, parseImageModel } from "@/lib/generation-models";
import { withAnimeStyle } from "@/lib/style";

type Body = {
  name?: string;
  description?: string;
  referenceImage?: string | null;
  mode?: "base" | "costume";
  costumeDescription?: string;
  baseFrontUrl?: string | null;
  attempt?: number;
  imageModel?: string;
};

type ViewKey = "front" | "side" | "back";

function viewPrompt(opts: {
  mode: "base" | "costume";
  name: string;
  description: string;
  costumeDescription: string;
  view: ViewKey;
}): string {
  const person = opts.name.trim() || "character";
  const look = opts.description.trim() || "an anime character";
  const angle =
    opts.view === "front"
      ? "front view, facing camera"
      : opts.view === "side"
        ? "strict side profile view, facing left"
        : "back view, facing away from camera";

  if (opts.mode === "costume") {
    const costume = opts.costumeDescription.trim() || "distinct anime costume";
    return withAnimeStyle(
      [
        `Full-body anime character reference sheet tile, ${angle}, of ${person}.`,
        `Same anime character identity and body as the reference: ${look}.`,
        `Wearing this costume: ${costume}.`,
        "Clean neutral studio backdrop, even lighting, anime production turnaround, high detail, no text, no watermark, no collage.",
      ].join(" ")
    );
  }

  return withAnimeStyle(
    [
      `Full-body anime character reference sheet tile, ${angle}, of ${person}.`,
      `Look / face / body: ${look}.`,
      "Wearing plain medium-gray clothes only (simple gray shirt and pants), no logos.",
      "Clean neutral studio backdrop, even lighting, anime production turnaround, high detail, no text, no watermark, no collage.",
    ].join(" ")
  );
}

export async function POST(request: Request) {
  try {
    const auth = await requireFalAccess(request, 3);
    if (!auth.ok) return auth.response;
    const { client, rateKey, source: authSource } = auth;

    const limited = rateLimit(rateKey, "character", 4, undefined, undefined, 3);
    if (limited) return limited;

    const parsed = await readJsonBody<Body>(request, MAX_MEDIA_JSON_BODY_BYTES);
    if (!parsed.ok) return parsed.response;
    const body = parsed.body;
    const name = clampText(body.name, 120, "name");
    const description = clampText(body.description, 4000, "description");
    const mode = body.mode === "costume" ? "costume" : "base";
    const costumeDescription = clampText(
      body.costumeDescription,
      4000,
      "costumeDescription"
    );
    const attempt = Math.min(50, Math.max(1, Number(body.attempt ?? 1) || 1));
    const imageModel = parseImageModel(body.imageModel);

    if (!name || !description) {
      return NextResponse.json(
        { error: "name and description are required" },
        { status: 400 }
      );
    }
    if (mode === "costume" && !costumeDescription) {
      return NextResponse.json(
        { error: "costumeDescription is required for costume mode" },
        { status: 400 }
      );
    }

    const referenceImage = assertDataUriOrEmpty(
      body.referenceImage,
      "referenceImage"
    );
    const baseFrontUrl = assertDataUriOrEmpty(
      body.baseFrontUrl,
      "baseFrontUrl"
    );

    let seedReferenceUrl: string | null = null;
    const source =
      mode === "costume" ? baseFrontUrl || referenceImage : referenceImage;
    if (source) {
      seedReferenceUrl = await uploadMediaUrl(
        client,
        source,
        mode === "costume" ? "base-front" : "character-ref"
      );
    }

    async function generateView(
      view: ViewKey,
      index: number,
      supportImageUrl: string | null
    ): Promise<string> {
      const prompt = viewPrompt({
        mode,
        name,
        description,
        costumeDescription,
        view,
      });
      const seed = attempt * 1000 + index * 17;
      const lockedPrompt =
        view === "front"
          ? prompt
          : `${prompt} Match identity, proportions, hair, and outfit to the provided front-view reference.`;

      if (imageModel === IMAGE_MODELS.flux) {
        if (supportImageUrl) {
          const data = await falSubscribe<
            Record<string, unknown>,
            { images: FalFile[] }
          >(client, FAL_MODELS.fluxGeneral, {
            prompt: lockedPrompt,
            image_size: "portrait_4_3",
            num_images: 1,
            num_inference_steps: 28,
            guidance_scale: 3.5,
            output_format: "jpeg",
            seed,
            ip_adapters: [
              {
                ...FLUX_IP_ADAPTER,
                image_url: supportImageUrl,
                scale: view === "front" ? FLUX_IP_ADAPTER.scale : 0.85,
              },
            ],
            use_real_cfg: true,
          });
          const url = data.images?.[0]?.url;
          if (!url) throw new Error("Flux General returned no image");
          return url;
        }

        const data = await falSubscribe<
          Record<string, unknown>,
          { images: FalFile[] }
        >(client, FAL_MODELS.fluxDev, {
          prompt,
          image_size: "portrait_4_3",
          num_images: 1,
          num_inference_steps: 28,
          guidance_scale: 3.5,
          output_format: "jpeg",
          seed,
        });
        const url = data.images?.[0]?.url;
        if (!url) throw new Error("Flux Dev returned no image");
        return url;
      }

      // Default: Anything V5 via fal-ai/lora
      const anythingInput: Record<string, unknown> = {
        model_name: ANYTHING_V5.modelName,
        prompt: lockedPrompt,
        negative_prompt:
          "photorealistic, 3d render, low quality, blurry, deformed, extra limbs, watermark, text, collage",
        image_size: "portrait_4_3",
        num_images: 1,
        num_inference_steps: ANYTHING_V5.steps,
        guidance_scale: ANYTHING_V5.guidanceScale,
        clip_skip: ANYTHING_V5.clipSkip,
        scheduler: "Euler A",
        image_format: "jpeg",
        seed,
        enable_safety_checker: true,
      };

      if (supportImageUrl) {
        anythingInput.image_encoder_path = SD15_IP_ADAPTER.image_encoder_path;
        anythingInput.image_encoder_subfolder =
          SD15_IP_ADAPTER.image_encoder_subfolder;
        anythingInput.ip_adapter = [
          {
            path: SD15_IP_ADAPTER.path,
            model_subfolder: SD15_IP_ADAPTER.model_subfolder,
            weight_name: SD15_IP_ADAPTER.weight_name,
            ip_adapter_image_url: supportImageUrl,
            scale: view === "front" ? SD15_IP_ADAPTER.scale : 0.85,
          },
        ];
      }

      const data = await falSubscribe<
        Record<string, unknown>,
        { images: FalFile[] }
      >(client, FAL_MODELS.sdLora, anythingInput);
      const url = data.images?.[0]?.url;
      if (!url) throw new Error("Anything V5 returned no image");
      return url;
    }

    const front = await generateView("front", 0, seedReferenceUrl);
    const [side, back] = await Promise.all([
      generateView("side", 1, front),
      generateView("back", 2, front),
    ]);

    return NextResponse.json({
      provider:
        imageModel === IMAGE_MODELS.flux
          ? seedReferenceUrl
            ? FAL_MODELS.fluxGeneral
            : FAL_MODELS.fluxDev
          : ANYTHING_V5.modelName,
      imageModel,
      authSource,
      views: { front, side, back },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Generation failed";
    console.error("[generate/character]", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
