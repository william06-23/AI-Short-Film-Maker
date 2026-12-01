import { NextResponse } from "next/server";

import { getHostFalKey } from "@/lib/fal-server";

/** Safe status probe — never returns secrets. */
export async function GET() {
  return NextResponse.json({
    hostFalConfigured: Boolean(getHostFalKey()),
    accessPasswordConfigured: Boolean(
      process.env.SHORTSTAGE_ACCESS_PASSWORD?.trim()
    ),
    sadtalkerConfigured: Boolean(process.env.SADTALKER_ROOT?.trim()),
    models: {
      character: "fal-ai/flux/dev (+ fal-ai/flux-general IP-Adapter)",
      video: "minimax/h3-max/reference-to-video",
      tts: "elevenlabs/tts/eleven-v4 (model_id eleven_v4)",
      lipsync: "local SadTalker (OpenTalker/SadTalker)",
    },
  });
}
