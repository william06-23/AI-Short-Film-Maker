import { NextResponse } from "next/server";

import { requireFalAccess } from "@/lib/api-auth";
import {
  clampText,
  MAX_JSON_BODY_BYTES,
  rateLimit,
  readJsonBody,
} from "@/lib/api-guard";
import {
  FAL_MODELS,
  falSubscribe,
  type FalFile,
} from "@/lib/fal-server";

type Body = {
  text?: string;
  voiceDescription?: string;
  voice?: string;
};

function pickVoice(voiceDescription: string, explicit?: string): string {
  if (explicit?.trim()) return explicit.trim().slice(0, 120);
  const v = voiceDescription.toLowerCase();
  if (v.includes("warm") || v.includes("low")) return "Adam";
  if (v.includes("rough") || v.includes("texture")) return "Antoni";
  if (v.includes("bright") || v.includes("quick")) return "Josh";
  if (v.includes("soft") || v.includes("quiet")) return "Rachel";
  return "Aria";
}

export async function POST(request: Request) {
  try {
    const auth = await requireFalAccess(request, 1);
    if (!auth.ok) return auth.response;

    const limited = rateLimit(auth.rateKey, "tts", 8);
    if (limited) return limited;

    const parsed = await readJsonBody<Body>(request, MAX_JSON_BODY_BYTES);
    if (!parsed.ok) return parsed.response;
    const body = parsed.body;
    const text = clampText(body.text, 5000, "text");
    if (!text) {
      return NextResponse.json({ error: "text is required" }, { status: 400 });
    }

    const voice = pickVoice(
      clampText(body.voiceDescription, 500, "voiceDescription"),
      body.voice
    );

    // Anime short-film default: slightly more expressive delivery for dialogue.
    const spoken = text.includes("[")
      ? text
      : `[anime character, clear and expressive] ${text}`;

    const data = await falSubscribe<
      Record<string, unknown>,
      { audio: FalFile }
    >(auth.client, FAL_MODELS.elevenLabsV4, {
      text: spoken,
      voice,
      stability: 0.45,
      similarity_boost: 0.75,
      output_format: "mp3_44100_128",
      apply_text_normalization: "auto",
      enable_safety_checker: true,
    });

    const audioUrl = data.audio?.url;
    if (!audioUrl) {
      throw new Error("ElevenLabs v4 returned no audio");
    }

    return NextResponse.json({
      provider: FAL_MODELS.elevenLabsV4,
      model_id: "eleven_v4",
      authSource: auth.source,
      voice,
      audioUrl,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "TTS failed";
    console.error("[generate/tts]", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
