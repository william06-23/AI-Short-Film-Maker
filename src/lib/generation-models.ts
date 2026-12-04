/** Client + server model choices for image / video generation. */

export const IMAGE_MODELS = {
  anythingV5Local: "anything-v5-local",
  anythingV5: "anything-v5",
  noobaiXlVpred: "noobai-xl-vpred",
  flux: "flux",
  flux2Pro: "flux-2-pro",
  flux2ProKontext: "flux-2-pro-kontext",
} as const;

export type ImageModelId = (typeof IMAGE_MODELS)[keyof typeof IMAGE_MODELS];

export const IMAGE_MODEL_OPTIONS: {
  id: ImageModelId;
  label: string;
}[] = [
  { id: IMAGE_MODELS.anythingV5Local, label: "Anything V5 local (free)" },
  { id: IMAGE_MODELS.anythingV5, label: "Anything V5 online (cheap)" },
  { id: IMAGE_MODELS.noobaiXlVpred, label: "NoobAI XL V-Pred (local)" },
  { id: IMAGE_MODELS.flux, label: "Flux (mid price)" },
  { id: IMAGE_MODELS.flux2Pro, label: "Flux 2 Pro (expensive)" },
  { id: IMAGE_MODELS.flux2ProKontext, label: "Flux 2 Pro + Kontext (expensive)" },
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

export const DEFAULT_IMAGE_MODEL: ImageModelId = IMAGE_MODELS.anythingV5Local;
export const DEFAULT_VIDEO_MODEL: VideoModelId = VIDEO_MODELS.viduQ2;
export const DEFAULT_VIDU_RESOLUTION: ViduResolution = "520p";
export const DEFAULT_CLIP_DURATION_SEC = 4;

/** Hard cap for look / outfit text (UI + API). */
export const IMAGE_LOOK_HARD_MAX = 1800;

/**
 * Anything V5 (SD1.5 CLIP) is ~77 tokens. Longer text still works with
 * prompt_weighting, but quality drops — warn past this length.
 */
export const ANYTHING_V5_LOOK_WARN_CHARS = 320;

export function imageLookMaxChars(_model?: ImageModelId): number {
  return IMAGE_LOOK_HARD_MAX;
}

export function isAnythingV5(model: ImageModelId): boolean {
  return (
    model === IMAGE_MODELS.anythingV5 || model === IMAGE_MODELS.anythingV5Local
  );
}

export function anythingLookWarn(model: ImageModelId, length: number): boolean {
  return isAnythingV5(model) && length > ANYTHING_V5_LOOK_WARN_CHARS;
}

export function imageModelLabel(value: unknown): string {
  const match = IMAGE_MODEL_OPTIONS.find((option) => option.id === value);
  return match?.label ?? "";
}

export function parseImageModel(value: unknown): ImageModelId {
  if (value === IMAGE_MODELS.flux) return IMAGE_MODELS.flux;
  if (value === IMAGE_MODELS.anythingV5) return IMAGE_MODELS.anythingV5;
  if (value === IMAGE_MODELS.anythingV5Local) return IMAGE_MODELS.anythingV5Local;
  if (value === IMAGE_MODELS.noobaiXlVpred) return IMAGE_MODELS.noobaiXlVpred;
  if (value === IMAGE_MODELS.flux2Pro) return IMAGE_MODELS.flux2Pro;
  if (value === IMAGE_MODELS.flux2ProKontext) return IMAGE_MODELS.flux2ProKontext;
  return DEFAULT_IMAGE_MODEL;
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
