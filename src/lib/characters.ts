import type {
  Character,
  CharacterCostume,
  CharacterViewInputs,
  CharacterViewKey,
  CharacterViews,
} from "@/lib/types";
import { emptyViews, mergeViews } from "@/lib/character-views";
import { falFetchInit } from "@/lib/fal-client";
import { readResponseJson } from "@/lib/fetch-json";
import {
  mediaToDataUriOrNull,
  stashMedia,
} from "@/lib/local-media";
import { getCostumeImageModelPref, getImageModelPref } from "@/lib/model-prefs";
import { isTestModeEnabled, generationDelay } from "@/lib/test-mode";

export const VOICE_PRESETS = [
  "Soft and quiet",
  "Clear and neutral",
  "Warm and low",
  "Rough and textured",
  "Bright and quick",
] as const;

export function createCharacter(id?: string): Character {
  return {
    id: id ?? crypto.randomUUID(),
    name: "",
    kind: "lead",
    description: "",
    outfitDescription: "",
    shortDescription: "",
    voiceDescription: "",
    referenceImage: null,
    views: emptyViews(),
    viewTakes: [],
    selectedViewTakeId: null,
    status: "draft",
    phase: "designing",
    costumes: [],
  };
}

export function createCostume(id?: string): CharacterCostume {
  return {
    id: id ?? crypto.randomUUID(),
    description: "",
    views: null,
    viewTakes: [],
    selectedViewTakeId: null,
    status: "draft",
  };
}

export function createInitialCharacters(): Character[] {
  return [createCharacter("character-1")];
}

function hashHue(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) % 360;
  }
  return hash;
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function buildViewSvg(options: {
  name: string;
  lookLine: string;
  view: "Front" | "Side" | "Back";
  attempt: number;
  clothesLabel: string;
  clothesColor: string;
  clothesColorDark: string;
}): string {
  const hue = (hashHue(`${options.name}:${options.view}:${options.attempt}`) +
    options.attempt * 17) %
    360;
  const label = options.name.trim() || "Character";
  const blurb = options.lookLine.slice(0, 72);

  const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="480" height="640" viewBox="0 0 480 640">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="hsl(${hue} 18% 88%)"/>
      <stop offset="100%" stop-color="hsl(${(hue + 30) % 360} 12% 80%)"/>
    </linearGradient>
  </defs>
  <rect width="480" height="640" fill="url(#bg)"/>
  <rect x="36" y="36" width="408" height="568" rx="28" fill="hsla(0,0%,100%,0.55)" stroke="hsla(220,20%,30%,0.12)"/>
  <circle cx="240" cy="168" r="54" fill="hsl(${hue} 22% 48%)"/>
  <rect x="${options.view === "Side" ? 210 : 168}" y="230" width="${options.view === "Side" ? 60 : 144}" height="210" rx="28" fill="${options.clothesColor}"/>
  <rect x="150" y="440" width="70" height="120" rx="18" fill="${options.clothesColorDark}"/>
  <rect x="260" y="440" width="70" height="120" rx="18" fill="${options.clothesColorDark}"/>
  <text x="240" y="84" text-anchor="middle" font-family="Georgia, serif" font-size="28" fill="hsl(220 25% 22%)">${options.view}</text>
  <text x="240" y="540" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-size="20" font-weight="600" fill="hsl(220 25% 20%)">${escapeXml(label)}</text>
  <text x="240" y="568" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-size="13" fill="hsl(220 12% 36%)">${escapeXml(options.clothesLabel)}</text>
  <text x="240" y="592" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12" fill="hsl(220 12% 40%)">${escapeXml(blurb)}</text>
</svg>`.trim();

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

async function sampleCharacterViews(
  character: Character,
  attempt: number,
  keys: CharacterViewKey[] = ["front", "side", "back"]
): Promise<Partial<CharacterViews>> {
  await generationDelay(900 + attempt * 120);
  const lookLine = character.description.trim() || "No look notes yet";
  const npc = character.kind === "npc";
  const clothesLabel = npc
    ? character.outfitDescription.trim() || "NPC outfit"
    : "Base · medium gray clothes";
  const clothesColor = npc ? "#5a7a9a" : "#8a8a8a";
  const clothesColorDark = npc ? "#3f5a74" : "#6e6e6e";
  const label: Record<CharacterViewKey, "Front" | "Side" | "Back"> = {
    front: "Front",
    side: "Side",
    back: "Back",
  };
  const out: Partial<CharacterViews> = {};
  for (const key of keys) {
    out[key] = buildViewSvg({
      name: character.name,
      lookLine,
      view: label[key],
      attempt,
      clothesLabel,
      clothesColor,
      clothesColorDark,
    });
  }
  return out;
}

async function sampleCostumeViews(
  character: Character,
  costume: CharacterCostume,
  attempt: number
): Promise<CharacterViews> {
  await generationDelay(900 + attempt * 120);
  const hue = hashHue(costume.description || costume.id);
  const clothesColor = `hsl(${hue} 42% 46%)`;
  const clothesColorDark = `hsl(${hue} 38% 34%)`;
  const lookLine = costume.description.trim() || "Costume";
  const baseNote = character.views?.front
    ? "Base gray reference passed in"
    : "No base reference";

  return {
    front: buildViewSvg({
      name: character.name,
      lookLine: `${lookLine} · ${baseNote}`,
      view: "Front",
      attempt,
      clothesLabel: "Costume",
      clothesColor,
      clothesColorDark,
    }),
    side: buildViewSvg({
      name: character.name,
      lookLine: `${lookLine} · ${baseNote}`,
      view: "Side",
      attempt,
      clothesLabel: "Costume",
      clothesColor,
      clothesColorDark,
    }),
    back: buildViewSvg({
      name: character.name,
      lookLine: `${lookLine} · ${baseNote}`,
      view: "Back",
      attempt,
      clothesLabel: "Costume",
      clothesColor,
      clothesColorDark,
    }),
  };
}

async function stashPartialViews(
  views: Partial<CharacterViews>
): Promise<Partial<CharacterViews>> {
  const out: Partial<CharacterViews> = {};
  for (const key of ["front", "side", "back"] as const) {
    const value = views[key];
    if (value) out[key] = await stashMedia(value);
  }
  return out;
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

async function requestViews(
  body: Record<string, unknown>,
  signal?: AbortSignal
): Promise<Partial<CharacterViews>> {
  const res = await fetch(
    "/api/generate/character",
    falFetchInit({
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    })
  );
  const data = await readResponseJson<{
    views?: Partial<CharacterViews>;
    error?: string;
    message?: string;
  }>(res);
  if (!res.ok || !data.views) {
    if (
      data.error === "missing_fal_key" ||
      data.error === "unauthorized" ||
      data.error === "invalid_byok"
    ) {
      throw new Error(data.error);
    }
    throw new Error(data.message || data.error || "Character generation failed");
  }
  return stashPartialViews(data.views);
}

export function characterLookInputs(character: Character): CharacterViewInputs {
  return {
    description: character.description,
    outfitDescription: character.outfitDescription ?? "",
    referenceImage: character.referenceImage ?? null,
  };
}

/** True when the current look text or reference photo is not what made the shown views. */
export function lookInputsChanged(character: Character): boolean {
  const hasViews = Boolean(
    character.views?.front || character.views?.side || character.views?.back
  );
  const saved = character.viewInputs;
  if (!saved) return hasViews;
  const current = characterLookInputs(character);
  return (
    saved.description !== current.description ||
    saved.outfitDescription !== current.outfitDescription ||
    (saved.referenceImage ?? null) !== current.referenceImage
  );
}

/** Generate selected turnaround angles. Leads = gray base; NPCs = clothed. */
export async function generateCharacterViews(
  character: Character,
  attempt = 1,
  generateViews: CharacterViewKey[] = ["front", "side", "back"],
  imageModel = getImageModelPref(),
  signal?: AbortSignal
): Promise<CharacterViews> {
  const keys = generateViews.length
    ? generateViews
    : (["front", "side", "back"] as CharacterViewKey[]);

  if (isTestModeEnabled()) {
    const generated = await sampleCharacterViews(character, attempt, keys);
    return mergeViews(character.views, generated);
  }

  try {
    // A changed look or reference photo must not be pulled back toward the old front.
    const fresh = lookInputsChanged(character);
    const existing: Record<string, string | null> = fresh
      ? { front: null, side: null, back: null }
      : {
          front: await mediaToDataUriOrNull(character.views?.front ?? null),
          side: await mediaToDataUriOrNull(character.views?.side ?? null),
          back: await mediaToDataUriOrNull(character.views?.back ?? null),
        };
    const generated = await requestViews({
      name: character.name,
      description: character.description,
      // Separate seed photo — not the same as an uploaded front turnaround tile.
      referenceImage: await mediaToDataUriOrNull(character.referenceImage),
      mode: character.kind === "npc" ? "npc" : "base",
      costumeDescription: character.outfitDescription,
      existingViews: existing,
      generateViews: keys,
      attempt,
      imageModel,
    }, signal);
    return mergeViews(character.views, generated);
  } catch (error) {
    if (isAbortError(error)) throw error;
    if (
      error instanceof Error &&
      (error.message === "missing_fal_key" ||
        error.message === "unauthorized" ||
        error.message === "invalid_byok")
    ) {
      throw new Error(authErrorMessage(error.message));
    }
    throw error;
  }
}

function authErrorMessage(code: string): string {
  if (code === "unauthorized") {
    return "Unlock generate (top right): access password or your own fal key.";
  }
  if (code === "invalid_byok") {
    return "That fal API key does not look valid.";
  }
  return "No fal key available. Unlock with the password or paste your own key.";
}

/** Costume generation edits the accepted base. Flux 2 Pro + Kontext uses Kontext; other models keep their own path. */
export async function generateCostumeViews(
  character: Character,
  costume: CharacterCostume,
  attempt = 1,
  imageModel = getCostumeImageModelPref(),
  signal?: AbortSignal
): Promise<CharacterViews> {
  if (isTestModeEnabled()) {
    return sampleCostumeViews(character, costume, attempt);
  }

  try {
    const generated = await requestViews({
      name: character.name,
      description: character.description,
      referenceImage: await mediaToDataUriOrNull(character.referenceImage),
      baseFrontUrl: await mediaToDataUriOrNull(character.views?.front ?? null),
      mode: "costume",
      costumeDescription: costume.description,
      generateViews: ["front", "side", "back"],
      attempt,
      imageModel,
    }, signal);
    return mergeViews(null, generated);
  } catch (error) {
    if (isAbortError(error)) throw error;
    if (
      error instanceof Error &&
      (error.message === "missing_fal_key" ||
        error.message === "unauthorized" ||
        error.message === "invalid_byok")
    ) {
      throw new Error(authErrorMessage(error.message));
    }
    throw error;
  }
}

export function acceptedCostumes(character: Character): CharacterCostume[] {
  return character.costumes.filter(
    (costume) => costume.status === "accepted" && costume.views
  );
}
