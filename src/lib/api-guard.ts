import "server-only";

import { NextResponse } from "next/server";

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

const DEFAULT_WINDOW_MS = 60_000;

/** Default max JSON body for generate routes (bytes). */
export const MAX_JSON_BODY_BYTES = 2 * 1024 * 1024;

/** Larger cap when routes accept inline data: images (character / lipsync). */
export const MAX_MEDIA_JSON_BODY_BYTES = 20 * 1024 * 1024;

/** Best-effort in-memory rate limit. */
export function rateLimit(
  rateKey: string,
  route: string,
  limit: number,
  windowMs = DEFAULT_WINDOW_MS,
  message = "Too many requests. Wait and try again."
): NextResponse | null {
  const bucketKey = `${route}:${rateKey}`;
  const now = Date.now();
  const existing = buckets.get(bucketKey);

  if (!existing || existing.resetAt <= now) {
    buckets.set(bucketKey, { count: 1, resetAt: now + windowMs });
    return null;
  }

  existing.count += 1;
  if (existing.count > limit) {
    return NextResponse.json(
      {
        error: "rate_limited",
        message,
      },
      { status: 429 }
    );
  }
  return null;
}

export function clientIp(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "local"
  );
}

/** Reject oversized bodies before JSON parse. */
export function assertBodySize(
  request: Request,
  maxBytes: number
): NextResponse | null {
  const raw = request.headers.get("content-length");
  if (!raw) return null;
  const length = Number(raw);
  if (!Number.isFinite(length) || length < 0) {
    return NextResponse.json(
      { error: "bad_request", message: "Invalid Content-Length." },
      { status: 400 }
    );
  }
  if (length > maxBytes) {
    return NextResponse.json(
      { error: "payload_too_large", message: "Request body is too large." },
      { status: 413 }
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
