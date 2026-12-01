import type { GenerationTake } from "@/lib/versions";

export type PipelineStepId =
  | "characters"
  | "planning"
  | "produce"
  | "audio"
  | "export";

export type CharacterViews = {
  front: string;
  side: string;
  back: string;
};

export type CharacterStatus = "draft" | "generating" | "preview" | "accepted";

export type CostumeStatus = "draft" | "generating" | "preview" | "accepted";

export type CharacterCostume = {
  id: string;
  description: string;
  views: CharacterViews | null;
  /** Kept generations until the user accepts one. */
  viewTakes: GenerationTake<CharacterViews>[];
  selectedViewTakeId: string | null;
  status: CostumeStatus;
};

/** designing = base look; costuming = base accepted, costumes open; done = finished for testing */
export type CharacterPhase = "designing" | "costuming" | "done";

export type Character = {
  id: string;
  name: string;
  /** Body / face look used for generation. Do not include clothes. */
  description: string;
  /** Short note shown on the cast card; not used for generation. */
  shortDescription: string;
  /** How they should sound for later audio / lipsync. */
  voiceDescription: string;
  referenceImage: string | null;
  /** Currently selected base turnaround in plain medium-gray clothes. */
  views: CharacterViews | null;
  viewTakes: GenerationTake<CharacterViews>[];
  selectedViewTakeId: string | null;
  status: CharacterStatus;
  phase: CharacterPhase;
  costumes: CharacterCostume[];
};

export type SceneCastMember = {
  characterId: string;
  /** null means the base gray look */
  costumeId: string | null;
};

export type Scene = {
  id: string;
  title: string;
  cast: SceneCastMember[];
  description: string;
};

export type ClipStatus =
  | "suggested"
  | "generating"
  | "generated"
  | "accepted"
  | "cut";

export type SceneClip = {
  id: string;
  sceneId: string;
  order: number;
  prompt: string;
  durationSec: number;
  trimStartSec: number;
  trimEndSec: number;
  status: ClipStatus;
  mediaUrl: string | null;
  mediaTakes: GenerationTake<string>[];
  selectedMediaTakeId: string | null;
  characterIds: string[];
};

export type DialogueLineStatus =
  | "draft"
  | "generating"
  | "review"
  | "accepted";

export type DialogueTake = {
  lipsyncedMediaUrl: string;
  audioUrl: string;
};

export type DialogueLine = {
  id: string;
  sceneId: string;
  clipId: string | null;
  text: string;
  speakerCharacterId: string | null;
  /** Currently selected lipsynced video; original clip stays on SceneClip.mediaUrl */
  lipsyncedMediaUrl: string | null;
  /** Currently selected line audio */
  audioUrl: string | null;
  takes: GenerationTake<DialogueTake>[];
  selectedTakeId: string | null;
  status: DialogueLineStatus;
  pitch: number;
  volume: number;
};

/** One shared script for the whole short — write first, then generate & review. */
export type FilmScript = {
  lines: DialogueLine[];
  backgroundMusicName: string | null;
  backgroundMusicDataUrl: string | null;
  backgroundMusicVolume: number;
  /** True after the user has run Generate on the written script at least once. */
  hasGenerated: boolean;
};

export type PipelineStep = {
  id: PipelineStepId;
  number: number;
  label: string;
  summary: string;
  ready: boolean;
};
