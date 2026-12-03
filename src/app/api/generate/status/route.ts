import { NextResponse } from "next/server";

/** Public probe — no config flags that reveal host setup. */
export async function GET() {
  return NextResponse.json({
    ok: true,
    models: {
      characterDefault: "genai-archive/anything-v5 via fal-ai/lora",
      characterAlt: "fal-ai/flux/dev (+ fal-ai/flux-general IP-Adapter)",
      videoDefault: "fal-ai/vidu/q2/reference-to-video",
      videoAlt: "minimax/h3-max/reference-to-video",
      tts: "elevenlabs/tts/eleven-v4 (model_id eleven_v4)",
      lipsync: "local SadTalker (OpenTalker/SadTalker)",
    },
  });
}
