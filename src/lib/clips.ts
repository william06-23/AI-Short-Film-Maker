import type { Character, Scene, SceneClip } from "@/lib/types";
import { falFetchInit } from "@/lib/fal-client";
import { DEFAULT_CLIP_DURATION_SEC } from "@/lib/generation-models";
import { mediaToDataUri, stashMedia } from "@/lib/local-media";
import {
  getVideoModelPref,
  getViduResolutionPref,
} from "@/lib/model-prefs";
import { withAnimeStyle } from "@/lib/style";
import { isTestModeEnabled, generationDelay } from "@/lib/test-mode";

export const CLIP_DURATION_SEC = DEFAULT_CLIP_DURATION_SEC;

export function createClip(
  scene: Scene,
  characters: Character[],
  order: number,
  promptText?: string
): SceneClip {
  const cast = characters.filter((character) =>
    scene.cast.some((entry) => entry.characterId === character.id)
  );
  const castNames = cast.map((character) => character.name).filter(Boolean);
  const castLine =
    castNames.length > 0
      ? `Cast in frame: ${castNames.join(", ")}.`
      : "No cast tagged — generate from the scene description alone.";
  const part =
    promptText?.trim() ||
    `New clip for ${scene.title.trim() || "this scene"}.`;

  return {
    id: `${scene.id}-clip-${Date.now()}-${order + 1}`,
    sceneId: scene.id,
    order,
    prompt: withAnimeStyle(
      [
        `Scene: ${scene.title.trim() || "Untitled scene"}`,
        castLine,
        `Clip (~${CLIP_DURATION_SEC}s): ${part}`,
        "Anime short-film shot. Do not include spoken dialogue yet — lines are added in the audio step.",
      ].join("\n")
    ),
    durationSec: CLIP_DURATION_SEC,
    trimStartSec: 0,
    trimEndSec: CLIP_DURATION_SEC,
    status: "suggested",
    mediaUrl: null,
    mediaTakes: [],
    selectedMediaTakeId: null,
    characterIds: scene.cast.map((entry) => entry.characterId),
  };
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function hashHue(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) % 360;
  }
  return hash;
}

function splitSceneParts(description: string, title: string): string[] {
  const cleaned = description.replace(/\s+/g, " ").trim();

  if (!cleaned) {
    return [
      `Open on ${title || "the location"} with a clear wide shot.`,
      "Bring the cast into frame and set the mood.",
      "Show a detail that matters for what happens next.",
      "Move the action forward in one clear step.",
      "End the scene on a reaction or hold on the space.",
    ];
  }

  const sentences = cleaned
    .split(/(?<=[.!?])\s+/)
    .map((part) => part.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const sentence of sentences) {
    if (sentence.length <= 110) {
      chunks.push(sentence);
      continue;
    }
    const pieces = sentence.split(/,\s+/);
    let buffer = "";
    for (const piece of pieces) {
      const next = buffer ? `${buffer}, ${piece}` : piece;
      if (next.length > 110 && buffer) {
        chunks.push(buffer);
        buffer = piece;
      } else {
        buffer = next;
      }
    }
    if (buffer) chunks.push(buffer);
  }

  while (chunks.length < 8) {
    const seed = chunks[chunks.length % Math.max(chunks.length, 1)] ?? cleaned;
    chunks.push(`${seed} — same moment from another camera angle.`);
  }

  if (chunks.length > 16) return chunks.slice(0, 16);
  return chunks;
}

export function buildStoryboardForScene(
  scene: Scene,
  characters: Character[]
): SceneClip[] {
  const cast = characters.filter((character) =>
    scene.cast.some((entry) => entry.characterId === character.id)
  );
  const castNames = cast.map((character) => {
    const entry = scene.cast.find((item) => item.characterId === character.id);
    const costume = character.costumes.find(
      (item) => item.id === entry?.costumeId && item.status === "accepted"
    );
    return costume
      ? `${character.name} (${costume.description.slice(0, 28) || "costume"})`
      : `${character.name} (base gray)`;
  });

  const castLine =
    castNames.length > 0
      ? `Cast in frame: ${castNames.join(", ")}.`
      : "No cast tagged — generate from the scene description alone.";

  const parts = splitSceneParts(scene.description, scene.title);

  return parts.map((part, index) => {
    const prompt = withAnimeStyle(
      [
        `Scene: ${scene.title.trim() || "Untitled scene"}`,
        castLine,
        `Clip ${index + 1}/${parts.length} (~${CLIP_DURATION_SEC}s): ${part}`,
        "Anime short-film shot. Do not include spoken dialogue yet — lines are added in the audio step.",
      ].join("\n")
    );

    return {
      id: `${scene.id}-clip-${index + 1}`,
      sceneId: scene.id,
      order: index,
      prompt,
      durationSec: CLIP_DURATION_SEC,
      trimStartSec: 0,
      trimEndSec: CLIP_DURATION_SEC,
      status: "suggested" as const,
      mediaUrl: null,
      mediaTakes: [],
      selectedMediaTakeId: null,
      characterIds: scene.cast.map((entry) => entry.characterId),
    };
  });
}

export function createClipPoster(
  clip: SceneClip,
  sceneTitle: string,
  attempt = 1
): string {
  const hue = (hashHue(`${clip.id}:${attempt}`) + attempt * 23) % 360;
  const title = sceneTitle.trim() || "Scene";
  const promptLine = clip.prompt.split("\n").at(-2) ?? clip.prompt;

  const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="hsl(${hue} 32% 78%)"/>
      <stop offset="100%" stop-color="hsl(${(hue + 50) % 360} 28% 58%)"/>
    </linearGradient>
  </defs>
  <rect width="640" height="360" fill="url(#g)"/>
  <rect x="24" y="24" width="592" height="312" rx="18" fill="hsla(0,0%,100%,0.28)" stroke="hsla(220,20%,20%,0.12)"/>
  <text x="48" y="78" font-family="ui-sans-serif, system-ui, sans-serif" font-size="18" fill="hsl(220 25% 20%)">Clip ${clip.order + 1}</text>
  <text x="48" y="118" font-family="Georgia, serif" font-size="28" fill="hsl(220 25% 16%)">${escapeXml(title)}</text>
  <foreignObject x="48" y="150" width="544" height="140">
    <div xmlns="http://www.w3.org/1999/xhtml" style="font-family:ui-sans-serif,system-ui,sans-serif;font-size:16px;line-height:1.45;color:hsl(220 16% 28%)">
      ${escapeXml(promptLine.slice(0, 180))}
    </div>
  </foreignObject>
  <text x="48" y="318" font-family="ui-sans-serif, system-ui, sans-serif" font-size="14" fill="hsl(220 12% 34%)">Sample frame · ${clip.durationSec}s</text>
</svg>`.trim();

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** Collect costume/base front sheets for MiniMax reference-to-video. */
export function referenceImagesForClip(
  scene: Scene,
  characters: Character[]
): { referenceImageUrls: string[]; firstFrameUrl: string | null } {
  const urls: string[] = [];
  let firstFrameUrl: string | null = null;

  for (const entry of scene.cast) {
    const character = characters.find((item) => item.id === entry.characterId);
    if (!character) continue;
    const costume = character.costumes.find(
      (item) => item.id === entry.costumeId && item.status === "accepted"
    );
    const front =
      costume?.views?.front ?? character.views?.front ?? character.referenceImage;
    if (front) {
      urls.push(front);
      if (!firstFrameUrl) firstFrameUrl = front;
    }
  }

  return { referenceImageUrls: urls.slice(0, 9), firstFrameUrl };
}

export async function generateClipMedia(
  clip: SceneClip,
  scene: Scene,
  characters: Character[],
  attempt = 1
): Promise<string> {
  if (isTestModeEnabled()) {
    await generationDelay(700 + attempt * 90);
    return createClipPoster(clip, scene.title, attempt);
  }

  const { referenceImageUrls, firstFrameUrl } = referenceImagesForClip(
    scene,
    characters
  );

  try {
    const inlineRefs = await Promise.all(
      referenceImageUrls.map((url) => mediaToDataUri(url))
    );
    const inlineFirst = firstFrameUrl
      ? await mediaToDataUri(firstFrameUrl)
      : null;

    const res = await fetch(
      "/api/generate/clip",
      falFetchInit({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: clip.prompt,
          durationSec: clip.durationSec,
          referenceImageUrls: inlineRefs,
          firstFrameUrl: inlineFirst,
          attempt,
          videoModel: getVideoModelPref(),
          resolution: getViduResolutionPref(),
        }),
      })
    );
    const data = (await res.json()) as {
      mediaUrl?: string;
      error?: string;
      message?: string;
    };
    if (!res.ok || !data.mediaUrl) {
      throw new Error(
        data.error === "unauthorized"
          ? "Unlock generate (top right): access password or your own fal key."
          : data.error === "invalid_byok"
            ? "That fal API key does not look valid."
            : data.error === "missing_fal_key"
              ? "No fal key available. Unlock with the password or paste your own key."
              : data.message || data.error || "Clip generation failed"
      );
    }
    return stashMedia(data.mediaUrl);
  } catch (error) {
    throw error;
  }
}

export function keptDurationSec(clip: SceneClip): number {
  return Math.max(0.1, clip.trimEndSec - clip.trimStartSec);
}

export function sceneLengthSec(clips: SceneClip[]): number {
  return clips
    .filter((clip) => clip.status !== "cut")
    .reduce((sum, clip) => {
      if (
        clip.mediaUrl &&
        (clip.status === "generated" || clip.status === "accepted")
      ) {
        return sum + keptDurationSec(clip);
      }
      return sum + clip.durationSec;
    }, 0);
}

export function timelineClipsForScene(
  clips: SceneClip[],
  sceneId: string
): SceneClip[] {
  return clips
    .filter(
      (clip) =>
        clip.sceneId === sceneId &&
        clip.mediaUrl &&
        (clip.status === "generated" || clip.status === "accepted")
    )
    .sort((a, b) => a.order - b.order);
}

export function reorderClips(
  clips: SceneClip[],
  fromId: string,
  toId: string
): SceneClip[] {
  const sorted = [...clips].sort((a, b) => a.order - b.order);
  const fromIndex = sorted.findIndex((clip) => clip.id === fromId);
  const toIndex = sorted.findIndex((clip) => clip.id === toId);
  if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) return clips;

  const [moved] = sorted.splice(fromIndex, 1);
  sorted.splice(toIndex, 0, moved);
  return sorted.map((clip, index) => ({ ...clip, order: index }));
}
