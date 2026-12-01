import "server-only";

import { fal } from "@fal-ai/client";

export const FAL_MODELS = {
  fluxDev: "fal-ai/flux/dev",
  fluxGeneral: "fal-ai/flux-general",
  minimaxRef2Video: "minimax/h3-max/reference-to-video",
  elevenLabsV4: "elevenlabs/tts/eleven-v4",
} as const;

/** XLabs Flux IP-Adapter defaults used by fal-ai/flux-general. */
export const FLUX_IP_ADAPTER = {
  path: "XLabs-AI/flux-ip-adapter",
  image_encoder_path: "openai/clip-vit-large-patch14",
  scale: 0.75,
} as const;

/** Max bytes accepted for a single client-supplied data URI upload. */
export const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;

let configured = false;

export function getFalKey(): string | null {
  const key = process.env.FAL_KEY?.trim();
  return key ? key : null;
}

export function ensureFalConfigured(): string {
  const key = getFalKey();
  if (!key) {
    throw new Error(
      "FAL_KEY is not set. Add it to .env.local (gitignored) or bind it as an app secret."
    );
  }
  if (!configured) {
    fal.config({ credentials: key });
    configured = true;
  }
  return key;
}

export type FalFile = {
  url: string;
  content_type?: string;
  file_name?: string;
  file_size?: number;
  width?: number;
  height?: number;
};

export async function falSubscribe<TInput extends Record<string, unknown>, TOut>(
  modelId: string,
  input: TInput
): Promise<TOut> {
  ensureFalConfigured();
  const result = await fal.subscribe(modelId, {
    input,
    logs: false,
  });
  return result.data as TOut;
}

/**
 * Accept only client data URIs, then upload to fal storage.
 * Never forward arbitrary remote URLs into fal (SSRF / cost abuse).
 */
export async function uploadMediaUrl(
  mediaUrl: string,
  fileName: string
): Promise<string> {
  ensureFalConfigured();

  if (!mediaUrl.startsWith("data:")) {
    throw new Error(
      "Only inline data: media is accepted. Remote URLs cannot be forwarded to fal."
    );
  }

  if (mediaUrl.length > MAX_UPLOAD_BYTES * 1.4) {
    throw new Error("Media payload too large");
  }

  const match = /^data:([^;]+);base64,([\s\S]+)$/.exec(mediaUrl);
  if (!match) {
    if (mediaUrl.startsWith("data:image/svg+xml")) {
      const comma = mediaUrl.indexOf(",");
      const meta = mediaUrl.slice(5, comma);
      const payload = mediaUrl.slice(comma + 1);
      const svg = meta.includes("base64")
        ? Buffer.from(payload, "base64")
        : Buffer.from(decodeURIComponent(payload), "utf8");
      if (svg.byteLength > MAX_UPLOAD_BYTES) {
        throw new Error("Media payload too large");
      }
      const file = new File(
        [svg],
        fileName.endsWith(".svg") ? fileName : `${fileName}.svg`,
        { type: "image/svg+xml" }
      );
      return fal.storage.upload(file);
    }
    throw new Error("Unsupported data URI");
  }

  const mime = match[1];
  if (
    !mime.startsWith("image/") &&
    !mime.startsWith("audio/") &&
    !mime.startsWith("video/")
  ) {
    throw new Error("Unsupported media type");
  }

  const bytes = Buffer.from(match[2], "base64");
  if (bytes.byteLength > MAX_UPLOAD_BYTES) {
    throw new Error("Media payload too large");
  }

  const ext =
    mime.includes("png")
      ? "png"
      : mime.includes("jpeg") || mime.includes("jpg")
        ? "jpg"
        : mime.includes("webp")
          ? "webp"
          : mime.includes("svg")
            ? "svg"
            : mime.includes("mp4")
              ? "mp4"
              : mime.includes("webm")
                ? "webm"
                : mime.includes("mpeg") || mime.includes("mp3")
                  ? "mp3"
                  : mime.includes("wav")
                    ? "wav"
                    : "bin";
  const file = new File([bytes], `${fileName}.${ext}`, { type: mime });
  return fal.storage.upload(file);
}
