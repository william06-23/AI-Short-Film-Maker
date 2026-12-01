import "server-only";

import { createHash, timingSafeEqual } from "node:crypto";

import { NextResponse } from "next/server";
import type { FalClient } from "@fal-ai/client";

import { clientIp, rateLimit } from "@/lib/api-guard";
import { createFal, getHostFalKey, type FalFile } from "@/lib/fal-server";

export type FalAuthOk = {
  ok: true;
  client: FalClient;
  rateKey: string;
  source: "host" | "byok";
};

export type FalAuthFail = {
  ok: false;
  response: NextResponse;
};

export const BYOK_HEADER = "x-fal-key";
export const PASSWORD_HEADER = "x-shortstage-password";

const PASSWORD_FAIL_LIMIT = 5;
const PASSWORD_FAIL_WINDOW_MS = 60 * 60 * 1000;

function looksLikeFalKey(value: string): boolean {
  return /^fal[_-][A-Za-z0-9:_-]{16,}$/.test(value);
}

function fingerprint(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 24);
}

function passwordMatches(provided: string): boolean {
  const expected = process.env.SHORTSTAGE_ACCESS_PASSWORD?.trim() ?? "";
  if (!expected || !provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function readByok(request: Request): string {
  return request.headers.get(BYOK_HEADER)?.trim() || "";
}

function readPassword(request: Request): string {
  return request.headers.get(PASSWORD_HEADER)?.trim() || "";
}

function rejectBadPassword(request: Request): FalAuthFail {
  const limited = rateLimit(
    clientIp(request),
    "password-fail",
    PASSWORD_FAIL_LIMIT,
    PASSWORD_FAIL_WINDOW_MS
  );
  if (limited) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: "rate_limited",
          message: "Too many failed password attempts. Try again in an hour.",
        },
        { status: 429 }
      ),
    };
  }
  return {
    ok: false,
    response: NextResponse.json(
      {
        error: "unauthorized",
        message:
          "Enter the access password to use the host fal key, or paste your own fal API key.",
      },
      { status: 401 }
    ),
  };
}

/**
 * Paid fal work requires either:
 * - the access password (uses host FAL_KEY), or
 * - the visitor's own fal key via x-fal-key (BYOK; never logged).
 */
export async function requireFalAccess(
  request: Request
): Promise<FalAuthOk | FalAuthFail> {
  const byok = readByok(request);
  if (byok) {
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

  const password = readPassword(request);
  if (!passwordMatches(password)) {
    return rejectBadPassword(request);
  }

  const hostKey = getHostFalKey();
  if (!hostKey) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: "missing_fal_key",
          message:
            "Host FAL_KEY is not configured. Paste your own fal key instead.",
        },
        { status: 503 }
      ),
    };
  }

  return {
    ok: true,
    client: createFal(hostKey),
    rateKey: `password:${fingerprint(password)}`,
    source: "host",
  };
}

/** Lipsync / localize still need password or BYOK so they are not open. */
export async function requireCallerGate(
  request: Request
): Promise<{ ok: true; rateKey: string } | FalAuthFail> {
  const byok = readByok(request);
  if (byok && looksLikeFalKey(byok)) {
    return { ok: true, rateKey: `byok:${fingerprint(byok)}` };
  }

  const password = readPassword(request);
  if (passwordMatches(password)) {
    return { ok: true, rateKey: `password:${fingerprint(password)}` };
  }

  return rejectBadPassword(request);
}

export type { FalFile };
