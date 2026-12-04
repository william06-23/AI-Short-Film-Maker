import { NextResponse } from "next/server";

/** Public probe — no config flags that reveal host setup. */
export async function GET() {
  return NextResponse.json({
    ok: true,
    models: {
      characterDefault: "local Anything V5 (anything-v5.safetensors)",
      characterAlt:
        "local NoobAI XL V-Pred 1.0, fal Anything V5 via fal-ai/lora, fal-ai/flux/dev (+ flux-general IP-Adapter), fal-ai/flux-2-pro, or fal-ai/flux-2-pro with fal-ai/flux-kontext/dev costume edits",
      videoDefault: "fal-ai/vidu/q2/reference-to-video",
      videoAlt: "minimax/h3-max/reference-to-video",
      tts: "elevenlabs/tts/eleven-v4 (model_id eleven_v4)",
      lipsync: "local SadTalker (OpenTalker/SadTalker)",
    },
  });
}
