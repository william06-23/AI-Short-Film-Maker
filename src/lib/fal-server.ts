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

/** Upload a data URL or remote URL so fal endpoints can fetch it. */
export async function uploadMediaUrl(mediaUrl: string, fileName: string): Promise<string> {
  ensureFalConfigured();

  if (mediaUrl.startsWith("https://") || mediaUrl.startsWith("http://")) {
    return mediaUrl;
  }

  if (!mediaUrl.startsWith("data:")) {
    throw new Error("Unsupported media URL for upload");
  }

  const match = /^data:([^;]+);base64,([\s\S]+)$/.exec(mediaUrl);
  if (!match) {
    // SVG data URIs in this app use charset=utf-8,url-encoded form
    if (mediaUrl.startsWith("data:image/svg+xml")) {
      const comma = mediaUrl.indexOf(",");
      const meta = mediaUrl.slice(5, comma);
      const payload = mediaUrl.slice(comma + 1);
      const svg = meta.includes("base64")
        ? Buffer.from(payload, "base64")
        : Buffer.from(decodeURIComponent(payload), "utf8");
      const file = new File([svg], fileName.endsWith(".svg") ? fileName : `${fileName}.svg`, {
        type: "image/svg+xml",
      });
      return fal.storage.upload(file);
    }
    throw new Error("Unsupported data URI");
  }

  const mime = match[1];
  const bytes = Buffer.from(match[2], "base64");
  const ext =
    mime.includes("png")
      ? "png"
      : mime.includes("jpeg") || mime.includes("jpg")
        ? "jpg"
        : mime.includes("webp")
          ? "webp"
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
