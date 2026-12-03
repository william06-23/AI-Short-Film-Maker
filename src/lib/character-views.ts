import type { CharacterViews, CharacterViewKey } from "@/lib/types";

export const VIEW_KEYS: CharacterViewKey[] = ["front", "side", "back"];

export function emptyViews(): CharacterViews {
  return { front: null, side: null, back: null };
}

export function ensureViews(views: CharacterViews | null | undefined): CharacterViews {
  return {
    front: views?.front ?? null,
    side: views?.side ?? null,
    back: views?.back ?? null,
  };
}

export function hasAllViews(views: CharacterViews | null | undefined): boolean {
  return Boolean(views?.front && views?.side && views?.back);
}

export function missingViewKeys(views: CharacterViews | null | undefined): CharacterViewKey[] {
  const current = ensureViews(views);
  return VIEW_KEYS.filter((key) => !current[key]);
}

export function mergeViews(
  current: CharacterViews | null | undefined,
  patch: Partial<CharacterViews>
): CharacterViews {
  return {
    ...ensureViews(current),
    ...patch,
  };
}
