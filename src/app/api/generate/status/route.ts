import { NextResponse } from "next/server";

import { getFalKey } from "@/lib/fal-server";

/** Safe status probe — never returns the key value. */
export async function GET() {
  return NextResponse.json({
    falConfigured: Boolean(getFalKey()),
    sadtalkerConfigured: Boolean(process.env.SADTALKER_ROOT?.trim()),
    models: {
      character: "fal-ai/flux/dev (+ fal-ai/flux-general IP-Adapter)",
      video: "minimax/h3-max/reference-to-video",
      tts: "elevenlabs/tts/eleven-v4 (model_id eleven_v4)",
      lipsync: "local SadTalker (OpenTalker/SadTalker)",
    },
  });
}
