/** Default visual style appended to image generation prompts (characters / costumes). */
export const ANIME_STYLE =
  "Anime style: Japanese anime aesthetic, clean cel-shaded look, expressive anime eyes and features, vivid but natural colors, high-quality anime illustration / anime film frame — not photorealistic live-action, not 3D CGI.";

/** Prefix prompts so image model calls default to anime. */
export function withAnimeStyle(prompt: string): string {
  const text = prompt.trim();
  if (!text) return ANIME_STYLE;
  if (text.toLowerCase().includes("anime style")) return text;
  return `${ANIME_STYLE}\n${text}`;
}

/** Append the anime line after the scene prompt. Used by Flux 2 Pro. */
export function appendAnimeStyle(prompt: string): string {
  const text = prompt.trim();
  if (!text) return ANIME_STYLE;
  if (text.toLowerCase().includes("anime style")) return text;
  return `${text} ${ANIME_STYLE}`;
}

/** Appended to video prompts server-side only — never shown in the clip textarea. */
export const SILENT_CLIP_INSTRUCTION =
  "Silent acting only — no dialogue, no subtitles, no on-screen text. Spoken lines are added later in the audio step.";
