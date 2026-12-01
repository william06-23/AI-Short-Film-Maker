/** Default visual style appended to every image/video generation prompt. */
export const ANIME_STYLE =
  "Anime style: Japanese anime aesthetic, clean cel-shaded look, expressive anime eyes and features, vivid but natural colors, high-quality anime illustration / anime film frame — not photorealistic live-action, not 3D CGI.";

/** Prefix prompts so every model call defaults to anime. */
export function withAnimeStyle(prompt: string): string {
  const text = prompt.trim();
  if (!text) return ANIME_STYLE;
  if (text.toLowerCase().includes("anime style")) return text;
  return `${ANIME_STYLE}\n${text}`;
}
