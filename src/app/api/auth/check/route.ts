import { NextResponse } from "next/server";

import * as auth from "@/lib/api-auth";

/** Confirm a saved password or fal key without starting a generation. */
export async function POST(request: Request) {
  const result = await auth.inspectAccess(request);
  if (!result.ok) {
    return NextResponse.json(
      { ok: false, error: result.error, message: result.message },
      { status: result.status }
    );
  }
  return NextResponse.json({ ok: true });
}
