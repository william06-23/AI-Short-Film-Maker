import "server-only";

import { createHash } from "node:crypto";

import { NextResponse } from "next/server";
import type { FalClient } from "@fal-ai/client";

import { createFal, type FalFile } from "@/lib/fal-server";

export type FalAuthOk = {
  ok: true;
  client: FalClient;
  rateKey: string;
  source: "byok";
};

export type FalAuthFail = {
  ok: false;
  response: NextResponse;
};

export const BYOK_HEADER = "x-fal-key";

function looksLikeFalKey(value: string): boolean {
  return /^fal[_-][A-Za-z0-9:_-]{16,}$/.test(value);
}

function fingerprint(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 24);
}

function readByok(request: Request): string {
  return request.headers.get(BYOK_HEADER)?.trim() || "";
}

function missingByok(): FalAuthFail {
  return {
    ok: false,
    response: NextResponse.json(
      {
        error: "unauthorized",
        message:
          "Paste your own fal.ai API key in Unlock generate (top right) to continue.",
      },
      { status: 401 }
    ),
  };
}

/**
 * Paid fal work requires the visitor's own fal key (BYOK).
 * Host FAL_KEY is never used for visitor generate calls.
 */
export async function requireFalAccess(
  request: Request
): Promise<FalAuthOk | FalAuthFail> {
  const byok = readByok(request);
  if (!byok) return missingByok();
  if (!looksLikeFalKey(byok)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "invalid_byok", message: "That fal key does not look valid." },
        { status: 400 }
      ),
    };
  }
  return {
    ok: true,
    client: createFal(byok),
    rateKey: `byok:${fingerprint(byok)}`,
    source: "byok",
  };
}

/** Lipsync / localize require BYOK so routes are not open to the public. */
export async function requireCallerGate(
  request: Request
): Promise<{ ok: true; rateKey: string; source: "byok" } | FalAuthFail> {
  const byok = readByok(request);
  if (!byok) return missingByok();
  if (!looksLikeFalKey(byok)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "invalid_byok", message: "That fal key does not look valid." },
        { status: 400 }
      ),
    };
  }
  return {
    ok: true,
    rateKey: `byok:${fingerprint(byok)}`,
    source: "byok",
  };
}

export type { FalFile };
