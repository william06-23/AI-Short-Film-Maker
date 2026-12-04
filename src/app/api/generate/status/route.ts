import { NextResponse } from "next/server";

/** Public probe — no config flags that reveal host setup. */
export async function GET() {
  return NextResponse.json({
    ok: true,
    models: {
      characterDefault: "local Anything V5 (anything-v5.safetensors)",
      characterAlt:
        "local NoobAI XL V-Pred 1.0, fal Anything V5 via fal-ai/lora, or fal-ai/flux/dev (+ flux-general IP-Adapter)",
      videoDefault: "fal-ai/vidu/q2/reference-to-video",
      videoAlt: "minimax/h3-max/reference-to-video",
      tts: "elevenlabs/tts/eleven-v4 (model_id eleven_v4)",
      lipsync: "local SadTalker (OpenTalker/SadTalker)",
    },
  });
}
