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
  /** Base turnaround in plain medium-gray clothes. */
  views: CharacterViews | null;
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
  characterIds: string[];
};

export type DialogueLineStatus =
  | "draft"
  | "generating"
  | "review"
  | "accepted";

export type DialogueLine = {
  id: string;
  sceneId: string;
  clipId: string | null;
  text: string;
  speakerCharacterId: string | null;
  /** Lipsynced video stand-in; original clip media stays on SceneClip.mediaUrl */
  lipsyncedMediaUrl: string | null;
  /** Generated line audio stand-in */
  audioUrl: string | null;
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
