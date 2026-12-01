import "server-only";

import { NextResponse } from "next/server";

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

const DEFAULT_WINDOW_MS = 60_000;

/** Default max JSON body for generate routes (bytes). */
export const MAX_JSON_BODY_BYTES = 2 * 1024 * 1024;

/** Larger cap when routes accept inline data: images (character / lipsync). */
export const MAX_MEDIA_JSON_BODY_BYTES = 20 * 1024 * 1024;

/** Best-effort in-memory rate limit. `cost` counts multi-call work as multiple hits. */
export function rateLimit(
  rateKey: string,
  route: string,
  limit: number,
  windowMs = DEFAULT_WINDOW_MS,
  message = "Too many requests. Wait and try again.",
  cost = 1
): NextResponse | null {
  const bucketKey = `${route}:${rateKey}`;
  const now = Date.now();
  const add = Math.max(1, Math.floor(cost));
  const existing = buckets.get(bucketKey);

  if (!existing || existing.resetAt <= now) {
    buckets.set(bucketKey, { count: add, resetAt: now + windowMs });
    return add > limit
      ? NextResponse.json({ error: "rate_limited", message }, { status: 429 })
      : null;
  }

  existing.count += add;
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

/**
 * Prefer platform-set identity. Prefer x-real-ip; for X-Forwarded-For use the
 * rightmost hop (typically appended by the edge) so clients cannot spoof the first.
 */
export function clientIp(request: Request): string {
  const real = request.headers.get("x-real-ip")?.trim();
  if (real) return real;

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1]!;
  }

  return "local";
}

/** Reject oversized bodies when Content-Length is present. */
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

/**
 * Read JSON with a hard byte cap even when Content-Length is missing/omitted.
 */
export async function readJsonBody<T>(
  request: Request,
  maxBytes: number
): Promise<{ ok: true; body: T } | { ok: false; response: NextResponse }> {
  const headerCheck = assertBodySize(request, maxBytes);
  if (headerCheck) return { ok: false, response: headerCheck };

  const reader = request.body?.getReader();
  if (!reader) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "bad_request", message: "Empty request body." },
        { status: 400 }
      ),
    };
  }

  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > maxBytes) {
      try {
        await reader.cancel();
      } catch {
        // ignore
      }
      return {
        ok: false,
        response: NextResponse.json(
          { error: "payload_too_large", message: "Request body is too large." },
          { status: 413 }
        ),
      };
    }
    chunks.push(value);
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    const text = new TextDecoder("utf-8").decode(merged);
    return { ok: true, body: JSON.parse(text) as T };
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "bad_request", message: "Invalid JSON body." },
        { status: 400 }
      ),
    };
  }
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
