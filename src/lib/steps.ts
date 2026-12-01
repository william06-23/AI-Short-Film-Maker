import type { PipelineStep } from "@/lib/types";

export const PIPELINE_STEPS: PipelineStep[] = [
  {
    id: "characters",
    number: 1,
    label: "Character design",
    summary: "Build each person in gray base clothes, then add costumes.",
    ready: true,
  },
  {
    id: "planning",
    number: 2,
    label: "Scene planning",
    summary: "Design each scene and pick cast plus costumes.",
    ready: true,
  },
  {
    id: "produce",
    number: 3,
    label: "Generate & edit",
    summary: "Split each scene into short clips, generate, trim, and reorder.",
    ready: true,
  },
  {
    id: "audio",
    number: 4,
    label: "Audio & lipsync",
    summary: "Write lines, lipsync clips, tune voice, add music.",
    ready: true,
  },
  {
    id: "export",
    number: 5,
    label: "Export as a video",
    summary: "Watch the finished short and download it.",
    ready: true,
  },
];
