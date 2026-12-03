"use client";

import { useEffect, useRef, useState } from "react";

import { AudioStudio } from "@/components/audio-studio";
import { CharacterDesigner } from "@/components/character-designer";
import { ExportStudio } from "@/components/export-studio";
import { FalKeyPanel } from "@/components/fal-key-panel";
import { ImageLightboxProvider } from "@/components/image-lightbox";
import { ModelSettings } from "@/components/model-settings";
import { PipelineSidebar } from "@/components/pipeline-sidebar";
import { ProduceStudio } from "@/components/produce-studio";
import { ScenePlanner } from "@/components/scene-planner";
import { StepPlaceholder } from "@/components/step-placeholder";
import { TestModeToggle } from "@/components/test-mode-toggle";
import { createEmptyScript } from "@/lib/audio";
import { createInitialCharacters } from "@/lib/characters";
import { loadProject, saveProject } from "@/lib/local-media";
import {
  migrateCharacter,
  migrateClipsByScene,
  migrateScript,
} from "@/lib/project-migrate";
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
  const [ready, setReady] = useState(false);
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
  const [saveNote, setSaveNote] = useState<string | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const saved = await loadProject();
        if (cancelled || !saved) return;
        if (saved.activeStep) {
          setActiveStep(saved.activeStep as PipelineStepId);
        }
        setTestMode(Boolean(saved.testMode));
        setTestModeEnabled(Boolean(saved.testMode));
        if (Array.isArray(saved.characters) && saved.characters.length > 0) {
          setCharacters(
            (saved.characters as Character[]).map(migrateCharacter)
          );
        }
        if (Array.isArray(saved.scenes) && saved.scenes.length > 0) {
          setScenes(saved.scenes as Scene[]);
        }
        if (saved.clipsByScene && typeof saved.clipsByScene === "object") {
          setClipsByScene(
            migrateClipsByScene(
              saved.clipsByScene as Record<string, SceneClip[]>
            )
          );
        }
        if (saved.script && typeof saved.script === "object") {
          setScript(migrateScript(saved.script as FilmScript));
        }
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      void saveProject({
        activeStep,
        testMode,
        characters,
        scenes,
        clipsByScene,
        script,
        updatedAt: Date.now(),
      })
        .then(() => {
          setSaveNote("Saved on this device");
          window.setTimeout(() => setSaveNote(null), 1600);
        })
        .catch(() => {
          setSaveNote("Could not save locally");
        });
    }, 450);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [ready, activeStep, testMode, characters, scenes, clipsByScene, script]);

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

  if (!ready) {
    return (
      <div className="flex h-svh items-center justify-center bg-canvas text-sm text-muted-foreground">
        Loading saved project…
      </div>
    );
  }

  return (
    <ImageLightboxProvider>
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
          <div className="flex shrink-0 items-center justify-end gap-3 border-b border-border/60 bg-background/70 px-3 py-2 backdrop-blur">
            {saveNote ? (
              <p className="text-[11px] text-muted-foreground">{saveNote}</p>
            ) : (
              <p className="text-[11px] text-muted-foreground">Saved locally</p>
            )}
            <ModelSettings />
            <FalKeyPanel />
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
    </ImageLightboxProvider>
  );
}
