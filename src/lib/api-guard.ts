import "server-only";

import { NextResponse } from "next/server";

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

const WINDOW_MS = 60_000;
const DEFAULT_LIMIT = 8;

/** Best-effort in-memory rate limit (per server instance). */
export function rateLimit(
  request: Request,
  key: string,
  limit = DEFAULT_LIMIT
): NextResponse | null {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "local";
  const bucketKey = `${key}:${ip}`;
  const now = Date.now();
  const existing = buckets.get(bucketKey);

  if (!existing || existing.resetAt <= now) {
    buckets.set(bucketKey, { count: 1, resetAt: now + WINDOW_MS });
    return null;
  }

  existing.count += 1;
  if (existing.count > limit) {
    return NextResponse.json(
      {
        error: "rate_limited",
        message: "Too many generate requests. Wait a minute and try again.",
      },
      { status: 429 }
    );
  }
  return null;
}

export function clampText(
  value: string | undefined,
  max: number,
  field: string
): string {
  const text = (value ?? "").trim();
  if (text.length > max) {
    throw new Error(`${field} is too long (max ${max} characters)`);
  }
  return text;
}

export function assertDataUriOrEmpty(
  value: string | null | undefined,
  field: string
): string | null {
  if (!value) return null;
  if (!value.startsWith("data:")) {
    throw new Error(`${field} must be an inline data: URL`);
  }
  if (value.length > 18_000_000) {
    throw new Error(`${field} is too large`);
  }
  return value;
}
