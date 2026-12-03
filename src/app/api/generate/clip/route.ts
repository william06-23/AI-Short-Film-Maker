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
  FAL_MODELS,
  falSubscribe,
  uploadMediaUrl,
  type FalFile,
} from "@/lib/fal-server";
import {
  parseVideoModel,
  parseViduResolution,
  VIDEO_MODELS,
  VIDU_DURATIONS,
} from "@/lib/generation-models";
import { withAnimeStyle } from "@/lib/style";

type Body = {
  prompt?: string;
  durationSec?: number;
  referenceImageUrls?: string[];
  firstFrameUrl?: string | null;
  videoModel?: string;
  resolution?: string;
};

export async function POST(request: Request) {
  try {
    const auth = await requireFalAccess(request, 1);
    if (!auth.ok) return auth.response;

    const limited = rateLimit(auth.rateKey, "clip", 2);
    if (limited) return limited;

    const parsed = await readJsonBody<Body>(request, MAX_MEDIA_JSON_BODY_BYTES);
    if (!parsed.ok) return parsed.response;
    const body = parsed.body;
    const prompt = clampText(body.prompt, 8000, "prompt");
    if (!prompt) {
      return NextResponse.json({ error: "prompt is required" }, { status: 400 });
    }

    const videoModel = parseVideoModel(body.videoModel);
    const resolution = parseViduResolution(body.resolution);

    const requested = Number(body.durationSec ?? 4) || 4;
    const duration =
      videoModel === VIDEO_MODELS.viduQ2
        ? Math.min(
            8,
            Math.max(
              1,
              (VIDU_DURATIONS as readonly number[]).includes(requested)
                ? requested
                : Math.round(requested)
            )
          )
        : Math.min(15, Math.max(2, requested));

    const maxRefs = videoModel === VIDEO_MODELS.viduQ2 ? 7 : 6;
    const rawRefs = (body.referenceImageUrls ?? [])
      .filter(Boolean)
      .slice(0, maxRefs);
    for (const [index, url] of rawRefs.entries()) {
      assertDataUriOrEmpty(url, `referenceImageUrls[${index}]`);
    }
    const firstFrame = assertDataUriOrEmpty(
      body.firstFrameUrl,
      "firstFrameUrl"
    );

    const reference_image_urls = await Promise.all(
      rawRefs.map((url, index) =>
        uploadMediaUrl(auth.client, url!, `ref-${index + 1}`)
      )
    );

    let image_url: string | undefined;
    if (firstFrame && videoModel === VIDEO_MODELS.minimax) {
      image_url = await uploadMediaUrl(auth.client, firstFrame, "first-frame");
    }

    // Vidu requires at least one reference image.
    if (
      videoModel === VIDEO_MODELS.viduQ2 &&
      reference_image_urls.length === 0
    ) {
      return NextResponse.json(
        {
          error: "missing_reference",
          message:
            "Vidu Q2 needs at least one cast reference image. Accept a character first.",
        },
        { status: 400 }
      );
    }

    const refLines =
      reference_image_urls.length > 0
        ? reference_image_urls.map((_, i) => `Image ${i + 1}`).join(", ")
        : "";

    const fullPrompt = withAnimeStyle(
      [
        prompt,
        refLines
          ? `Keep anime cast identity consistent with ${refLines}. Silent acting only — no dialogue, no subtitles, no on-screen text.`
          : "Silent anime acting only — no dialogue, no subtitles, no on-screen text.",
      ].join("\n")
    );

    if (videoModel === VIDEO_MODELS.viduQ2) {
      const data = await falSubscribe<
        Record<string, unknown>,
        { video: FalFile }
      >(auth.client, FAL_MODELS.viduQ2Ref2Video, {
        prompt: fullPrompt.slice(0, 3000),
        reference_image_urls,
        duration,
        resolution,
        aspect_ratio: "16:9",
        movement_amplitude: "auto",
        enable_safety_checker: true,
        bgm: false,
      });

      const videoUrl = data.video?.url;
      if (!videoUrl) throw new Error("Vidu Q2 returned no video");

      return NextResponse.json({
        provider: FAL_MODELS.viduQ2Ref2Video,
        videoModel,
        resolution,
        authSource: auth.source,
        mediaUrl: videoUrl,
        durationSec: duration,
      });
    }

    const data = await falSubscribe<
      Record<string, unknown>,
      { video: FalFile; seed?: number }
    >(auth.client, FAL_MODELS.minimaxRef2Video, {
      prompt: fullPrompt,
      prompt_expansion_mode: "balanced",
      duration,
      resolution: "768P",
      aspect_ratio: "16:9",
      enable_safety_checker: true,
      ...(reference_image_urls.length > 0 ? { reference_image_urls } : {}),
      ...(image_url ? { image_url } : {}),
    });

    const videoUrl = data.video?.url;
    if (!videoUrl) {
      throw new Error("MiniMax H3 Max returned no video");
    }

    return NextResponse.json({
      provider: FAL_MODELS.minimaxRef2Video,
      videoModel,
      authSource: auth.source,
      mediaUrl: videoUrl,
      durationSec: duration,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Generation failed";
    console.error("[generate/clip]", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
