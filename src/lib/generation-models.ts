/** Client + server model choices for image / video generation. */

export const IMAGE_MODELS = {
  anythingV5: "anything-v5",
  flux: "flux",
} as const;

export type ImageModelId = (typeof IMAGE_MODELS)[keyof typeof IMAGE_MODELS];

export const IMAGE_MODEL_OPTIONS: {
  id: ImageModelId;
  label: string;
}[] = [
  { id: IMAGE_MODELS.anythingV5, label: "Anything V5 (default)" },
  { id: IMAGE_MODELS.flux, label: "Flux Dev / General" },
];

export const VIDEO_MODELS = {
  viduQ2: "vidu-q2",
  minimax: "minimax",
} as const;

export type VideoModelId = (typeof VIDEO_MODELS)[keyof typeof VIDEO_MODELS];

export const VIDEO_MODEL_OPTIONS: {
  id: VideoModelId;
  label: string;
}[] = [
  { id: VIDEO_MODELS.viduQ2, label: "Vidu Q2 (default)" },
  { id: VIDEO_MODELS.minimax, label: "MiniMax H3 Max" },
];

/** Vidu fal enums — no exact 480p; 520p is the closest default. */
export const VIDU_RESOLUTIONS = ["360p", "520p", "720p", "1080p"] as const;
export type ViduResolution = (typeof VIDU_RESOLUTIONS)[number];

export const VIDU_DURATIONS = [1, 2, 3, 4, 5, 6, 7, 8] as const;

export const DEFAULT_IMAGE_MODEL: ImageModelId = IMAGE_MODELS.anythingV5;
export const DEFAULT_VIDEO_MODEL: VideoModelId = VIDEO_MODELS.viduQ2;
export const DEFAULT_VIDU_RESOLUTION: ViduResolution = "520p";
export const DEFAULT_CLIP_DURATION_SEC = 4;

/**
 * Soft caps for user “look / outfit” fields by image model.
 * Anything V5 (SD1.5 CLIP) is ~77 tokens; we leave room for the turnaround
 * template and enable prompt_weighting on fal. Flux can take longer prompts.
 */
export const IMAGE_LOOK_LIMITS: Record<
  ImageModelId,
  { maxChars: number; approxTokens: number }
> = {
  [IMAGE_MODELS.anythingV5]: { maxChars: 320, approxTokens: 77 },
  [IMAGE_MODELS.flux]: { maxChars: 1800, approxTokens: 512 },
};

export function imageLookMaxChars(model: ImageModelId): number {
  return IMAGE_LOOK_LIMITS[model].maxChars;
}

export function parseImageModel(value: unknown): ImageModelId {
  return value === IMAGE_MODELS.flux
    ? IMAGE_MODELS.flux
    : IMAGE_MODELS.anythingV5;
}

export function parseVideoModel(value: unknown): VideoModelId {
  return value === VIDEO_MODELS.minimax
    ? VIDEO_MODELS.minimax
    : VIDEO_MODELS.viduQ2;
}

export function parseViduResolution(value: unknown): ViduResolution {
  return (VIDU_RESOLUTIONS as readonly string[]).includes(String(value))
    ? (value as ViduResolution)
    : DEFAULT_VIDU_RESOLUTION;
}
