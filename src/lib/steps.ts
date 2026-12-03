import type { PipelineStep } from "@/lib/types";

export const PIPELINE_STEPS: PipelineStep[] = [
  {
    id: "characters",
    number: 1,
    label: "Character design",
    summary: "Base look, then costumes.",
    ready: true,
  },
  {
    id: "planning",
    number: 2,
    label: "Scene planning",
    summary: "Scenes, cast, costumes.",
    ready: true,
  },
  {
    id: "produce",
    number: 3,
    label: "Generate & edit",
    summary: "Clips, generate, trim.",
    ready: true,
  },
  {
    id: "audio",
    number: 4,
    label: "Audio & lipsync",
    summary: "Lines, voice, lipsync.",
    ready: true,
  },
  {
    id: "export",
    number: 5,
    label: "Export as a video",
    summary: "Watch and download.",
    ready: true,
  },
];
