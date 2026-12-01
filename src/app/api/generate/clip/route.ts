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
import { withAnimeStyle } from "@/lib/style";

type Body = {
  prompt?: string;
  durationSec?: number;
  referenceImageUrls?: string[];
  firstFrameUrl?: string | null;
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
      rawRefs.map((url, index) =>
        uploadMediaUrl(auth.client, url!, `ref-${index + 1}`)
      )
    );

    let image_url: string | undefined;
    if (firstFrame) {
      image_url = await uploadMediaUrl(auth.client, firstFrame, "first-frame");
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
