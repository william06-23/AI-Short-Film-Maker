import { NextResponse } from "next/server";

import {
  assertDataUriOrEmpty,
  clampText,
  rateLimit,
} from "@/lib/api-guard";
import {
  FAL_MODELS,
  falSubscribe,
  getFalKey,
  uploadMediaUrl,
  type FalFile,
} from "@/lib/fal-server";

type Body = {
  prompt?: string;
  durationSec?: number;
  referenceImageUrls?: string[];
  firstFrameUrl?: string | null;
};

export async function POST(request: Request) {
  try {
    const limited = rateLimit(request, "clip", 4);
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
    const prompt = clampText(body.prompt, 8000, "prompt");
    if (!prompt) {
      return NextResponse.json({ error: "prompt is required" }, { status: 400 });
    }

    const duration = Math.min(
      15,
      Math.max(2, Number(body.durationSec ?? 5) || 5)
    );

    const rawRefs = (body.referenceImageUrls ?? []).filter(Boolean).slice(0, 6);
    for (const [index, url] of rawRefs.entries()) {
      assertDataUriOrEmpty(url, `referenceImageUrls[${index}]`);
    }
    const firstFrame = assertDataUriOrEmpty(
      body.firstFrameUrl,
      "firstFrameUrl"
    );

    const reference_image_urls = await Promise.all(
      rawRefs.map((url, index) => uploadMediaUrl(url!, `ref-${index + 1}`))
    );

    let image_url: string | undefined;
    if (firstFrame) {
      image_url = await uploadMediaUrl(firstFrame, "first-frame");
    }

    const refLines =
      reference_image_urls.length > 0
        ? reference_image_urls.map((_, i) => `Image ${i + 1}`).join(", ")
        : "";

    const fullPrompt = [
      prompt,
      refLines
        ? `Keep cast identity consistent with ${refLines}. Silent acting only — no dialogue, no subtitles, no on-screen text.`
        : "Silent acting only — no dialogue, no subtitles, no on-screen text.",
    ].join("\n");

    const data = await falSubscribe<
      Record<string, unknown>,
      { video: FalFile; seed?: number }
    >(FAL_MODELS.minimaxRef2Video, {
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
      mediaUrl: videoUrl,
      durationSec: duration,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Generation failed";
    console.error("[generate/clip]", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
