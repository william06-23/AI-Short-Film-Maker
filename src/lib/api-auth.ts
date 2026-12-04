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

const PASSWORD_FAIL_LIMIT = 10;
const PASSWORD_FAIL_WINDOW_MS = 60 * 60 * 1000;

/** Shared-password host spend caps (defense in depth even while private). */
const HOST_SPEND_IP_LIMIT = 20;
const HOST_SPEND_GLOBAL_LIMIT = 60;
const HOST_SPEND_WINDOW_MS = 60 * 60 * 1000;

const BYOK_CACHE_TTL_MS = 10 * 60 * 1000;
const byokCache = new Map<string, { ok: boolean; expiresAt: number }>();

function looksLikeFalKey(value: string): boolean {
  return /^fal[_-][A-Za-z0-9:_-]{16,}$/.test(value);
}

function fingerprint(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 24);
}

function configuredAccessPassword(): string {
  return process.env.SHORTSTAGE_ACCESS_PASSWORD?.trim() ?? "";
}

function passwordMatches(provided: string): boolean {
  const expected = configuredAccessPassword();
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
    PASSWORD_FAIL_WINDOW_MS,
    "Too many failed password attempts. Try again in an hour."
  );
  if (limited) {
    return { ok: false, response: limited };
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
 * Confirm a visitor fal key with fal.ai (format check alone is not enough).
 * Results are cached briefly by key fingerprint — never log the key.
 */
async function verifyByokKey(key: string): Promise<boolean> {
  const fp = fingerprint(key);
  const cached = byokCache.get(fp);
  const now = Date.now();
  if (cached && cached.expiresAt > now) return cached.ok;

  let ok = false;
  try {
    const res = await fetch("https://api.fal.ai/v1/models?limit=1", {
      method: "GET",
      headers: {
        Authorization: `Key ${key}`,
        Accept: "application/json",
      },
      redirect: "error",
      signal: AbortSignal.timeout(12_000),
    });
    ok = res.ok;
  } catch {
    ok = false;
  }

  byokCache.set(fp, { ok, expiresAt: now + BYOK_CACHE_TTL_MS });
  return ok;
}

async function acceptByok(
  byok: string
): Promise<FalAuthOk | FalAuthFail> {
  if (!looksLikeFalKey(byok)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "invalid_byok", message: "That fal key does not look valid." },
        { status: 400 }
      ),
    };
  }

  const valid = await verifyByokKey(byok);
  if (!valid) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: "invalid_byok",
          message: "That fal API key was rejected by fal.ai.",
        },
        { status: 401 }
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

/** Charge host fal spend; `units` should match fal jobs started (e.g. 3 views). */
export function enforceHostSpendQuota(
  request: Request,
  units = 1
): NextResponse | null {
  const ip = clientIp(request);
  const perIp = rateLimit(
    ip,
    "host-fal-spend-ip",
    HOST_SPEND_IP_LIMIT,
    HOST_SPEND_WINDOW_MS,
    "Host fal quota for this network is used up for the hour. Use your own fal key, or wait.",
    units
  );
  if (perIp) return perIp;

  return rateLimit(
    "all",
    "host-fal-spend-global",
    HOST_SPEND_GLOBAL_LIMIT,
    HOST_SPEND_WINDOW_MS,
    "Shared host fal quota is used up for the hour. Paste your own fal key to keep generating.",
    units
  );
}

const NO_HOST_KEY = {
  error: "missing_fal_key",
  message:
    "No host fal key is set on this computer. Paste your own fal key.",
} as const;

export type AccessCheck =
  | { ok: true }
  | { ok: false; status: number; error: string; message: string };

/**
 * Whether the saved password or fal key can actually generate.
 * Does not count a miss toward the hourly lock.
 */
export async function inspectAccess(request: Request): Promise<AccessCheck> {
  // Confirms credentials without starting a paid generation.
  const byok = readByok(request);
  if (byok) {
    const accepted = await acceptByok(byok);
    if (!accepted.ok) {
      const body = (await accepted.response.json()) as {
        error?: string;
        message?: string;
      };
      return {
        ok: false,
        status: accepted.response.status,
        error: body.error || "invalid_byok",
        message: body.message || "That fal API key was rejected.",
      };
    }
    return { ok: true };
  }

  const provided = readPassword(request);
  if (configuredAccessPassword()) {
    if (!passwordMatches(provided)) {
      return {
        ok: false,
        status: 401,
        error: "unauthorized",
        message: provided
          ? "That access password was not accepted."
          : "Enter the access password, or paste your own fal key.",
      };
    }
  }

  if (!getHostFalKey()) {
    return { ok: false, status: 503, ...NO_HOST_KEY };
  }

  return { ok: true };
}

/**
 * Paid fal work requires either:
 * - the access password when one is configured (uses host FAL_KEY, quota-capped), or
 * - a fal-verified visitor key via x-fal-key (BYOK; never logged).
 * With no access password configured, the host key is used directly.
 */
export async function requireFalAccess(
  request: Request,
  hostSpendUnits = 1
): Promise<FalAuthOk | FalAuthFail> {
  const byok = readByok(request);
  if (byok) {
    return acceptByok(byok);
  }

  const password = readPassword(request);
  if (configuredAccessPassword() && !passwordMatches(password)) {
    return rejectBadPassword(request);
  }

  const hostKey = getHostFalKey();
  if (!hostKey) {
    return {
      ok: false,
      response: NextResponse.json(NO_HOST_KEY, { status: 503 }),
    };
  }

  const spendGate = enforceHostSpendQuota(request, hostSpendUnits);
  if (spendGate) {
    return { ok: false, response: spendGate };
  }

  const ip = clientIp(request);
  return {
    ok: true,
    client: createFal(hostKey),
    rateKey: `host:${ip}:${fingerprint(password)}`,
    source: "host",
  };
}

/**
 * Lipsync / localize need a real gate: verified BYOK or access password.
 * Format-only fal keys are rejected so forged keys cannot burn CPU/bandwidth.
 */
export async function requireCallerGate(
  request: Request
): Promise<{ ok: true; rateKey: string; source: "host" | "byok" } | FalAuthFail> {
  const byok = readByok(request);
  if (byok) {
    const accepted = await acceptByok(byok);
    if (!accepted.ok) return accepted;
    return {
      ok: true,
      rateKey: accepted.rateKey,
      source: "byok",
    };
  }

  const password = readPassword(request);
  if (passwordMatches(password)) {
    const ip = clientIp(request);
    return {
      ok: true,
      rateKey: `host:${ip}:${fingerprint(password)}`,
      source: "host",
    };
  }

  return rejectBadPassword(request);
}

export type { FalFile };
