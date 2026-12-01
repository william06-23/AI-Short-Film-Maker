"use client";

import { useEffect, useMemo, useState, type Dispatch, type SetStateAction } from "react";

import { ClipCard } from "@/components/clip-card";
import { SceneTimeline } from "@/components/scene-timeline";
import {
  buildStoryboardForScene,
  reorderClips,
  timelineClipsForScene,
} from "@/lib/clips";
import type { Character, Scene, SceneClip } from "@/lib/types";
import { cn } from "@/lib/utils";

type ProduceStudioProps = {
  scenes: Scene[];
  characters: Character[];
  clipsByScene: Record<string, SceneClip[]>;
  onClipsBySceneChange: Dispatch<SetStateAction<Record<string, SceneClip[]>>>;
};

export function ProduceStudio({
  scenes,
  characters,
  clipsByScene,
  onClipsBySceneChange,
}: ProduceStudioProps) {
  const [selectedSceneId, setSelectedSceneId] = useState<string | null>(
    scenes[0]?.id ?? null
  );

  useEffect(() => {
    if (!selectedSceneId && scenes[0]) {
      setSelectedSceneId(scenes[0].id);
    }
    if (
      selectedSceneId &&
      !scenes.some((scene) => scene.id === selectedSceneId)
    ) {
      setSelectedSceneId(scenes[0]?.id ?? null);
    }
  }, [scenes, selectedSceneId]);

  const selectedScene =
    scenes.find((scene) => scene.id === selectedSceneId) ?? null;

  const sceneFingerprint = selectedScene
    ? [
        selectedScene.id,
        selectedScene.title,
        selectedScene.description,
        selectedScene.cast
          .map((entry) => `${entry.characterId}:${entry.costumeId ?? "base"}`)
          .join(","),
      ].join("|")
    : "";

  useEffect(() => {
    if (!selectedScene) return;

    onClipsBySceneChange((current) => {
      const existing = current[selectedScene.id];
      const next = buildStoryboardForScene(selectedScene, characters);

      if (!existing?.length) {
        return { ...current, [selectedScene.id]: next };
      }

      const hasGeneratedWork = existing.some(
        (clip) => clip.mediaUrl || clip.status === "generating"
      );
      if (hasGeneratedWork) return current;

      const unchanged =
        existing.length === next.length &&
        existing.every(
          (clip, index) =>
            clip.prompt === next[index]?.prompt && clip.status === "suggested"
        );
      if (unchanged) return current;

      return { ...current, [selectedScene.id]: next };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- rebuild only when scene fingerprint changes
  }, [sceneFingerprint]);

  const clips = selectedScene ? (clipsByScene[selectedScene.id] ?? []) : [];
  const timelineClips = useMemo(
    () =>
      selectedScene ? timelineClipsForScene(clips, selectedScene.id) : [],
    [clips, selectedScene]
  );

  function updateSceneClips(updater: (clips: SceneClip[]) => SceneClip[]) {
    if (!selectedScene) return;
    const sceneId = selectedScene.id;
    onClipsBySceneChange((current) => ({
      ...current,
      [sceneId]: updater(current[sceneId] ?? []),
    }));
  }

  function updateClip(id: string, patch: Partial<SceneClip>) {
    updateSceneClips((current) =>
      current.map((clip) => (clip.id === id ? { ...clip, ...patch } : clip))
    );
  }

  function rebuildStoryboard() {
    if (!selectedScene) return;
    const sceneId = selectedScene.id;
    const scene = selectedScene;
    onClipsBySceneChange((current) => ({
      ...current,
      [sceneId]: buildStoryboardForScene(scene, characters),
    }));
  }

  const generatedCount = timelineClips.length;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 overflow-hidden">
        <div className="flex h-full min-h-0 gap-3">
          <aside className="flex w-44 shrink-0 flex-col sm:w-52">
            <div className="mb-2 px-1">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-amber-ink">
                Step 3 · Generate & edit
              </p>
              <h1 className="font-heading mt-1 text-xl tracking-tight">
                Scenes
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Pick a scene to open its clip list.
              </p>
            </div>
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
              {scenes.map((scene, index) => {
                const selected = scene.id === selectedSceneId;
                const sceneClips = clipsByScene[scene.id] ?? [];
                const done = sceneClips.filter(
                  (clip) =>
                    clip.mediaUrl &&
                    (clip.status === "generated" || clip.status === "accepted")
                ).length;
                return (
                  <button
                    key={scene.id}
                    type="button"
                    onClick={() => setSelectedSceneId(scene.id)}
                    className={cn(
                      "w-full rounded-xl border px-3 py-2.5 text-left transition-all",
                      selected
                        ? "scale-[1.02] border-primary bg-card shadow-[0_10px_24px_-18px_rgba(20,42,64,0.55)]"
                        : "border-border/70 bg-card/70 hover:border-primary/30"
                    )}
                  >
                    <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                      Scene {index + 1}
                    </p>
                    <p className="font-heading mt-0.5 line-clamp-2 text-sm leading-snug">
                      {scene.title.trim() || "Untitled scene"}
                    </p>
                    <p className="mt-1 line-clamp-2 text-[11px] text-muted-foreground">
                      {scene.description.trim() || "No description yet"}
                    </p>
                    <p className="mt-2 text-[10px] tabular-nums text-muted-foreground">
                      {done}/{sceneClips.length || "—"} clips generated
                    </p>
                  </button>
                );
              })}
            </div>
          </aside>

          <section className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border/80 bg-background/70">
            {selectedScene ? (
              <>
                <header className="shrink-0 border-b border-border/70 px-4 py-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                        Focused scene
                      </p>
                      <h2 className="font-heading text-2xl tracking-tight">
                        {selectedScene.title.trim() || "Untitled scene"}
                      </h2>
                      <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                        {selectedScene.description.trim() ||
                          "Add a scene description in Step 2 so clips can be suggested."}
                      </p>
                      <p className="mt-2 rounded-lg border border-amber-ink/20 bg-accent/40 px-2.5 py-1.5 text-xs text-foreground/80">
                        Spoken lines are added later in Step 4 (Audio &
                        lipsync). Keep these clip prompts visual only for now.
                      </p>
                      <p className="mt-2 text-xs text-muted-foreground">
                        ~4–5s clip suggestions with cast/costume context.{" "}
                        {generatedCount} on the timeline below.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={rebuildStoryboard}
                      className="rounded-lg border border-border px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      Rebuild suggestions
                    </button>
                  </div>
                </header>

                <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
                  {clips.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Building clip list…
                    </p>
                  ) : (
                    clips.map((clip) => (
                      <ClipCard
                        key={clip.id}
                        clip={clip}
                        scene={selectedScene}
                        characters={characters}
                        onChange={updateClip}
                      />
                    ))
                  )}
                </div>
              </>
            ) : (
              <div className="flex flex-1 items-center justify-center p-6 text-sm text-muted-foreground">
                Design at least one scene in Step 2, then come back here.
              </div>
            )}
          </section>
        </div>
      </div>

      <SceneTimeline
        clips={timelineClips}
        onReorder={(fromId, toId) => {
          updateSceneClips((current) => reorderClips(current, fromId, toId));
        }}
        onTrim={(id, trimStartSec, trimEndSec) => {
          updateClip(id, { trimStartSec, trimEndSec });
        }}
      />
    </div>
  );
}
