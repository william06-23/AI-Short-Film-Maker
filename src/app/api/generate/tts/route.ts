import { NextResponse } from "next/server";

import {
  FAL_MODELS,
  falSubscribe,
  getFalKey,
  type FalFile,
} from "@/lib/fal-server";

type Body = {
  text?: string;
  voiceDescription?: string;
  voice?: string;
};

/** Map free-text voice notes to a named ElevenLabs preset when possible. */
function pickVoice(voiceDescription: string, explicit?: string): string {
  if (explicit?.trim()) return explicit.trim();
  const v = voiceDescription.toLowerCase();
  if (v.includes("warm") || v.includes("low")) return "Adam";
  if (v.includes("rough") || v.includes("texture")) return "Antoni";
  if (v.includes("bright") || v.includes("quick")) return "Josh";
  if (v.includes("soft") || v.includes("quiet")) return "Rachel";
  return "Aria";
}

export async function POST(request: Request) {
  try {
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
    const text = body.text?.trim() ?? "";
    if (!text) {
      return NextResponse.json({ error: "text is required" }, { status: 400 });
    }
    if (text.length > 5000) {
      return NextResponse.json(
        { error: "text too long (max ~5000 characters for a line)" },
        { status: 400 }
      );
    }

    const voice = pickVoice(body.voiceDescription ?? "", body.voice);

    // Preferred: dedicated Eleven v4 endpoint (model_id eleven_v4 on fal).
    const data = await falSubscribe<
      Record<string, unknown>,
      { audio: FalFile }
    >(FAL_MODELS.elevenLabsV4, {
      text,
      voice,
      stability: 0.5,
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
      voice,
      audioUrl,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "TTS failed";
    console.error("[generate/tts]", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
