import { createTake } from "@/lib/versions";
import type {
  Character,
  CharacterCostume,
  DialogueLine,
  FilmScript,
  SceneClip,
} from "@/lib/types";

function migrateCostume(costume: CharacterCostume): CharacterCostume {
  const viewTakes =
    costume.viewTakes?.length > 0
      ? costume.viewTakes
      : costume.views
        ? [createTake(costume.views)]
        : [];
  const selectedViewTakeId =
    costume.selectedViewTakeId ??
    viewTakes.at(-1)?.id ??
    null;
  return {
    ...costume,
    viewTakes,
    selectedViewTakeId,
    views:
      viewTakes.find((take) => take.id === selectedViewTakeId)?.value ??
      costume.views ??
      null,
  };
}

export function migrateCharacter(character: Character): Character {
  const viewTakes =
    character.viewTakes?.length > 0
      ? character.viewTakes
      : character.views
        ? [createTake(character.views)]
        : [];
  const selectedViewTakeId =
    character.selectedViewTakeId ?? viewTakes.at(-1)?.id ?? null;
  const views =
    viewTakes.find((take) => take.id === selectedViewTakeId)?.value ??
    character.views ??
    null;
  return {
    ...character,
    kind: character.kind === "npc" ? "npc" : "lead",
    outfitDescription: character.outfitDescription ?? "",
    viewTakes,
    selectedViewTakeId,
    views: views
      ? {
          front: views.front ?? null,
          side: views.side ?? null,
          back: views.back ?? null,
        }
      : { front: null, side: null, back: null },
    costumes: (character.costumes ?? []).map(migrateCostume),
  };
}

export function migrateClip(clip: SceneClip): SceneClip {
  const mediaTakes =
    clip.mediaTakes?.length > 0
      ? clip.mediaTakes
      : clip.mediaUrl
        ? [createTake(clip.mediaUrl)]
        : [];
  const selectedMediaTakeId =
    clip.selectedMediaTakeId ?? mediaTakes.at(-1)?.id ?? null;
  return {
    ...clip,
    mediaTakes,
    selectedMediaTakeId,
    mediaUrl:
      mediaTakes.find((take) => take.id === selectedMediaTakeId)?.value ??
      clip.mediaUrl ??
      null,
  };
}

export function migrateLine(line: DialogueLine): DialogueLine {
  const takes =
    line.takes?.length > 0
      ? line.takes
      : line.lipsyncedMediaUrl && line.audioUrl
        ? [
            createTake({
              lipsyncedMediaUrl: line.lipsyncedMediaUrl,
              audioUrl: line.audioUrl,
            }),
          ]
        : [];
  const selectedTakeId = line.selectedTakeId ?? takes.at(-1)?.id ?? null;
  const selected = takes.find((take) => take.id === selectedTakeId)?.value;
  return {
    ...line,
    takes,
    selectedTakeId,
    lipsyncedMediaUrl: selected?.lipsyncedMediaUrl ?? line.lipsyncedMediaUrl,
    audioUrl: selected?.audioUrl ?? line.audioUrl,
  };
}

export function migrateScript(script: FilmScript): FilmScript {
  return {
    ...script,
    lines: (script.lines ?? []).map(migrateLine),
  };
}

export function migrateClipsByScene(
  clipsByScene: Record<string, SceneClip[]>
): Record<string, SceneClip[]> {
  const next: Record<string, SceneClip[]> = {};
  for (const [sceneId, clips] of Object.entries(clipsByScene ?? {})) {
    next[sceneId] = clips.map(migrateClip);
  }
  return next;
}
