"use client";

import { useState } from "react";

import { AudioStudio } from "@/components/audio-studio";
import { CharacterDesigner } from "@/components/character-designer";
import { ExportStudio } from "@/components/export-studio";
import { PipelineSidebar } from "@/components/pipeline-sidebar";
import { ProduceStudio } from "@/components/produce-studio";
import { ScenePlanner } from "@/components/scene-planner";
import { StepPlaceholder } from "@/components/step-placeholder";
import { TestModeToggle } from "@/components/test-mode-toggle";
import { createEmptyScript } from "@/lib/audio";
import { createInitialCharacters } from "@/lib/characters";
import { createInitialScenes } from "@/lib/scenes";
import { setTestModeEnabled } from "@/lib/test-mode";
import type {
  Character,
  FilmScript,
  PipelineStepId,
  Scene,
  SceneClip,
} from "@/lib/types";

export function FilmStudio() {
  const [activeStep, setActiveStep] = useState<PipelineStepId>("characters");
  const [testMode, setTestMode] = useState(false);
  const [characters, setCharacters] = useState<Character[]>(() =>
    createInitialCharacters()
  );
  const [scenes, setScenes] = useState<Scene[]>(() => createInitialScenes());
  const [clipsByScene, setClipsByScene] = useState<Record<string, SceneClip[]>>(
    {}
  );
  const [script, setScript] = useState<FilmScript>(() => createEmptyScript());

  function handleCharactersChange(next: Character[]) {
    const selectableIds = new Set(
      next
        .filter(
          (character) =>
            (character.status === "accepted" || character.phase === "done") &&
            character.name.trim()
        )
        .map((character) => character.id)
    );
    const costumeIds = new Set(
      next.flatMap((character) =>
        character.costumes
          .filter((costume) => costume.status === "accepted")
          .map((costume) => costume.id)
      )
    );

    setCharacters(next);
    setScenes((current) =>
      current.map((scene) => ({
        ...scene,
        cast: scene.cast
          .filter((entry) => selectableIds.has(entry.characterId))
          .map((entry) => ({
            ...entry,
            costumeId:
              entry.costumeId && costumeIds.has(entry.costumeId)
                ? entry.costumeId
                : null,
          })),
      }))
    );
  }

  const fullBleed =
    activeStep === "produce" ||
    activeStep === "audio" ||
    activeStep === "export";

  return (
    <div className="relative flex h-svh overflow-hidden bg-canvas text-foreground">
      <div className="pointer-events-none absolute inset-0 bg-studio-glow" aria-hidden />

      <div className="relative z-20 w-56 shrink-0 sm:w-64 xl:w-72">
        <div className="h-svh">
          <PipelineSidebar
            activeStep={activeStep}
            onSelectStep={setActiveStep}
          />
        </div>
      </div>

      <div className="relative z-10 flex min-w-0 flex-1 flex-col overflow-hidden">
        <div className="flex shrink-0 items-center justify-end border-b border-border/60 bg-background/70 px-3 py-2 backdrop-blur">
          <TestModeToggle
            enabled={testMode}
            onChange={(enabled) => {
              setTestModeEnabled(enabled);
              setTestMode(enabled);
            }}
          />
        </div>

        <main
          className={
            fullBleed
              ? "flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
              : "min-w-0 flex-1 overflow-y-auto px-3 py-5 sm:px-6 lg:px-8 lg:py-8"
          }
        >
          {activeStep === "characters" ? (
            <CharacterDesigner
              characters={characters}
              onChange={handleCharactersChange}
            />
          ) : activeStep === "planning" ? (
            <ScenePlanner
              scenes={scenes}
              characters={characters}
              onChange={setScenes}
            />
          ) : activeStep === "produce" ? (
            <div className="flex min-h-0 flex-1 flex-col px-2 pt-3 sm:px-3">
              <ProduceStudio
                scenes={scenes}
                characters={characters}
                clipsByScene={clipsByScene}
                onClipsBySceneChange={setClipsByScene}
              />
            </div>
          ) : activeStep === "audio" ? (
            <AudioStudio
              scenes={scenes}
              characters={characters}
              clipsByScene={clipsByScene}
              script={script}
              onScriptChange={setScript}
            />
          ) : activeStep === "export" ? (
            <ExportStudio
              scenes={scenes}
              characters={characters}
              clipsByScene={clipsByScene}
              script={script}
            />
          ) : (
            <StepPlaceholder stepId={activeStep} />
          )}
        </main>
      </div>
    </div>
  );
}
