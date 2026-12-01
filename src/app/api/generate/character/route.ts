import { NextResponse } from "next/server";

import {
  assertDataUriOrEmpty,
  clampText,
  rateLimit,
} from "@/lib/api-guard";
import {
  FAL_MODELS,
  FLUX_IP_ADAPTER,
  falSubscribe,
  getFalKey,
  uploadMediaUrl,
  type FalFile,
} from "@/lib/fal-server";

type Body = {
  name?: string;
  description?: string;
  referenceImage?: string | null;
  mode?: "base" | "costume";
  costumeDescription?: string;
  baseFrontUrl?: string | null;
  attempt?: number;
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
  const look = opts.description.trim() || "a cinematic character";
  const angle =
    opts.view === "front"
      ? "front view, facing camera"
      : opts.view === "side"
        ? "strict side profile view, facing left"
        : "back view, facing away from camera";

  if (opts.mode === "costume") {
    const costume = opts.costumeDescription.trim() || "distinct costume";
    return [
      `Full-body character reference sheet tile, ${angle}, of ${person}.`,
      `Same person identity and body as the reference: ${look}.`,
      `Wearing this costume: ${costume}.`,
      "Clean neutral studio backdrop, even lighting, production design turnaround, high detail, no text, no watermark, no collage.",
    ].join(" ");
  }

  return [
    `Full-body character reference sheet tile, ${angle}, of ${person}.`,
    `Look / face / body: ${look}.`,
    "Wearing plain medium-gray clothes only (simple gray shirt and pants), no logos.",
    "Clean neutral studio backdrop, even lighting, production design turnaround, high detail, no text, no watermark, no collage.",
  ].join(" ");
}

async function generateOneView(opts: {
  prompt: string;
  referenceUrl: string | null;
  seed: number;
}): Promise<string> {
  if (opts.referenceUrl) {
    const data = await falSubscribe<
      Record<string, unknown>,
      { images: FalFile[] }
    >(FAL_MODELS.fluxGeneral, {
      prompt: opts.prompt,
      image_size: "portrait_4_3",
      num_images: 1,
      num_inference_steps: 28,
      guidance_scale: 3.5,
      output_format: "jpeg",
      seed: opts.seed,
      ip_adapters: [
        {
          ...FLUX_IP_ADAPTER,
          image_url: opts.referenceUrl,
          scale: FLUX_IP_ADAPTER.scale,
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
  >(FAL_MODELS.fluxDev, {
    prompt: opts.prompt,
    image_size: "portrait_4_3",
    num_images: 1,
    num_inference_steps: 28,
    guidance_scale: 3.5,
    output_format: "jpeg",
    seed: opts.seed,
  });
  const url = data.images?.[0]?.url;
  if (!url) throw new Error("Flux Dev returned no image");
  return url;
}

export async function POST(request: Request) {
  try {
    const limited = rateLimit(request, "character", 6);
    if (limited) return limited;

    if (!getFalKey()) {
      return NextResponse.json(
        {
          error: "missing_fal_key",
          message:
            "FAL_KEY is not configured on the server. Use Test mode or set .env.local.",
        },
        { status: 503 }
      );
    }

    const body = (await request.json()) as Body;
    const name = clampText(body.name, 120, "name");
    const description = clampText(body.description, 4000, "description");
    const mode = body.mode === "costume" ? "costume" : "base";
    const costumeDescription = clampText(
      body.costumeDescription,
      4000,
      "costumeDescription"
    );
    const attempt = Math.min(50, Math.max(1, Number(body.attempt ?? 1) || 1));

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

    let referenceUrl: string | null = null;
    const source = mode === "costume" ? baseFrontUrl || referenceImage : referenceImage;
    if (source) {
      referenceUrl = await uploadMediaUrl(
        source,
        mode === "costume" ? "base-front" : "character-ref"
      );
    }

    const views = ["front", "side", "back"] as const;
    const urls = await Promise.all(
      views.map((view, index) =>
        generateOneView({
          prompt: viewPrompt({
            mode,
            name,
            description,
            costumeDescription,
            view,
          }),
          referenceUrl,
          seed: attempt * 1000 + index * 17,
        })
      )
    );

    return NextResponse.json({
      provider: referenceUrl ? FAL_MODELS.fluxGeneral : FAL_MODELS.fluxDev,
      views: {
        front: urls[0],
        side: urls[1],
        back: urls[2],
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Generation failed";
    console.error("[generate/character]", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
