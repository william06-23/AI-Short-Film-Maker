import { NextResponse } from "next/server";

import { requireCallerGate } from "@/lib/api-auth";
import {
  MAX_JSON_BODY_BYTES,
  rateLimit,
  readJsonBody,
} from "@/lib/api-guard";

const MAX_BYTES = 40 * 1024 * 1024;

function isAllowedHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host === "fal.media" ||
    host.endsWith(".fal.media") ||
    host.endsWith(".fal.ai")
  );
}

/**
 * Download a fal CDN result so the browser can stash it in IndexedDB.
 * Gated like generate routes — not an open proxy.
 */
export async function POST(request: Request) {
  try {
    const gate = await requireCallerGate(request);
    if (!gate.ok) return gate.response;

    const limited = rateLimit(gate.rateKey, "localize", 20);
    if (limited) return limited;

    const json = await readJsonBody<{ url?: string }>(
      request,
      MAX_JSON_BODY_BYTES
    );
    if (!json.ok) return json.response;
    const body = json.body;
    const raw = body.url?.trim() ?? "";
    let target: URL;
    try {
      target = new URL(raw);
    } catch {
      return NextResponse.json({ error: "Invalid URL" }, { status: 400 });
    }
    if (target.protocol !== "https:") {
      return NextResponse.json(
        { error: "Only https URLs are allowed" },
        { status: 400 }
      );
    }
    if (!isAllowedHost(target.hostname)) {
      return NextResponse.json(
        { error: "Host is not allowed" },
        { status: 400 }
      );
    }

    const res = await fetch(target.toString(), {
      redirect: "error",
      signal: AbortSignal.timeout(90_000),
    });
    if (!res.ok) {
      return NextResponse.json(
        { error: `Download failed (${res.status})` },
        { status: 502 }
      );
    }

    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength > MAX_BYTES) {
      return NextResponse.json({ error: "File too large" }, { status: 413 });
    }

    const mime =
      res.headers.get("content-type")?.split(";")[0]?.trim() ||
      "application/octet-stream";
    if (
      !mime.startsWith("image/") &&
      !mime.startsWith("audio/") &&
      !mime.startsWith("video/")
    ) {
      return NextResponse.json(
        { error: "Unsupported media type" },
        { status: 415 }
      );
    }

    return NextResponse.json({
      dataUrl: `data:${mime};base64,${buf.toString("base64")}`,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Localize failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
