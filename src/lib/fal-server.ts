import "server-only";

import { createFalClient, type FalClient } from "@fal-ai/client";

import { currentAbortSignal } from "@/lib/request-abort";

export const FAL_MODELS = {
  fluxDev: "fal-ai/flux/dev",
  fluxGeneral: "fal-ai/flux-general",
  flux2Pro: "fal-ai/flux-2-pro",
  flux2ProEdit: "fal-ai/flux-2-pro/edit",
  fluxKontextDev: "fal-ai/flux-kontext/dev",
  /** SD1.5 + custom checkpoint / IP-Adapter (Anything V5). */
  sdLora: "fal-ai/lora",
  minimaxRef2Video: "minimax/h3-max/reference-to-video",
  viduQ2Ref2Video: "fal-ai/vidu/q2/reference-to-video",
  elevenLabsV4: "elevenlabs/tts/eleven-v4",
} as const;

/**
 * Hugging Face Anything V5 (SD 1.5 checkpoint).
 * Prefer the single-file safetensors URL — the HF repo also has diffusers
 * folders and fal-ai/lora is more reliable with an explicit checkpoint URL.
 */
export const ANYTHING_V5 = {
  modelName:
    "https://huggingface.co/genai-archive/anything-v5/resolve/main/anything-v5.safetensors",
  /** SD1.5-friendly portrait size (fal portrait_4_3 is Flux-oriented). */
  imageSize: { width: 512, height: 768 },
  clipSkip: 2,
  guidanceScale: 7,
  steps: 28,
} as const;

/** XLabs Flux IP-Adapter defaults used by fal-ai/flux-general. */
export const FLUX_IP_ADAPTER = {
  path: "XLabs-AI/flux-ip-adapter",
  image_encoder_path: "openai/clip-vit-large-patch14",
  scale: 0.75,
} as const;

/** SD1.5 IP-Adapter for fal-ai/lora + Anything V5 identity lock. */
export const SD15_IP_ADAPTER = {
  path: "h94/IP-Adapter",
  model_subfolder: "models",
  weight_name: "ip-adapter_sd15.bin",
  image_encoder_path: "h94/IP-Adapter",
  image_encoder_subfolder: "models/image_encoder",
  scale: 0.75,
} as const;

/** Max bytes accepted for a single client-supplied data URI upload. */
export const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;

export function getHostFalKey(): string | null {
  const key = process.env.FAL_KEY?.trim();
  return key ? key : null;
}

export type FalFile = {
  url: string;
  content_type?: string;
  file_name?: string;
  file_size?: number;
  width?: number;
  height?: number;
};

export function createFal(credentials: string): FalClient {
  return createFalClient({ credentials });
}

export async function falSubscribe<TInput extends Record<string, unknown>, TOut>(
  client: FalClient,
  modelId: string,
  input: TInput
): Promise<TOut> {
  const result = await client.subscribe(modelId, {
    input,
    logs: false,
    abortSignal: currentAbortSignal(),
  });
  return result.data as TOut;
}

/**
 * Accept only client data URIs, then upload to fal storage.
 * Never forward arbitrary remote URLs into fal (SSRF / cost abuse).
 */
export async function uploadMediaUrl(
  client: FalClient,
  mediaUrl: string,
  fileName: string
): Promise<string> {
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
      return client.storage.upload(file);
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
  return client.storage.upload(file);
}
