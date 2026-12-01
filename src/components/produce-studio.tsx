"use client";

import {
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { Plus, X } from "lucide-react";

import { ClipCard } from "@/components/clip-card";
import { MediaFrame } from "@/components/media-frame";
import { SceneTimeline } from "@/components/scene-timeline";
import { Button } from "@/components/ui/button";
import {
  buildStoryboardForScene,
  createClip,
  keptDurationSec,
  reorderClips,
  sceneLengthSec,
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
  const [focusedClipId, setFocusedClipId] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sceneFingerprint]);

  useEffect(() => {
    setPlaying(false);
    setElapsedSec(0);
    setFocusedClipId(null);
    setPreviewOpen(false);
  }, [selectedSceneId]);

  const clips = selectedScene ? (clipsByScene[selectedScene.id] ?? []) : [];
  const timelineClips = useMemo(
    () =>
      selectedScene ? timelineClipsForScene(clips, selectedScene.id) : [],
    [clips, selectedScene]
  );

  const sceneSeconds = sceneLengthSec(clips);
  const timelineSeconds = timelineClips.reduce(
    (sum, clip) => sum + keptDurationSec(clip),
    0
  );

  const previewClip = useMemo(() => {
    if (focusedClipId) {
      return (
        timelineClips.find((clip) => clip.id === focusedClipId) ??
        clips.find((clip) => clip.id === focusedClipId) ??
        null
      );
    }
    if (!playing || timelineClips.length === 0) {
      return timelineClips[0] ?? null;
    }
    let cursor = 0;
    for (const clip of timelineClips) {
      const end = cursor + keptDurationSec(clip);
      if (elapsedSec <= end) return clip;
      cursor = end;
    }
    return timelineClips[timelineClips.length - 1] ?? null;
  }, [focusedClipId, playing, timelineClips, clips, elapsedSec]);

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

  function addClip() {
    if (!selectedScene) return;
    updateSceneClips((current) => {
      const ordered = [...current].sort((a, b) => a.order - b.order);
      const next = createClip(selectedScene, characters, ordered.length);
      return [...ordered, next].map((clip, index) => ({
        ...clip,
        order: index,
      }));
    });
  }

  function removeClip(id: string) {
    updateSceneClips((current) => {
      if (current.length <= 1) return current;
      return current
        .filter((clip) => clip.id !== id)
        .map((clip, index) => ({ ...clip, order: index }));
    });
    if (focusedClipId === id) setFocusedClipId(null);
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

  function openPreview(clipId?: string) {
    if (clipId) setFocusedClipId(clipId);
    setPreviewOpen(true);
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 overflow-hidden">
        <div className="flex h-full min-h-0 gap-2">
          <aside className="flex w-40 shrink-0 flex-col sm:w-44">
            <div className="mb-2 px-1">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-amber-ink">
                Step 3 · Generate & edit
              </p>
              <h1 className="font-heading mt-1 text-lg tracking-tight">
                Scenes
              </h1>
            </div>
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
              {scenes.map((scene, index) => {
                const selected = scene.id === selectedSceneId;
                const sceneClips = clipsByScene[scene.id] ?? [];
                const length = sceneLengthSec(sceneClips);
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
                      "w-full rounded-xl border px-2.5 py-2 text-left transition-all",
                      selected
                        ? "border-primary bg-card"
                        : "border-border/70 bg-card/70 hover:border-primary/30"
                    )}
                  >
                    <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                      Scene {index + 1}
                    </p>
                    <p className="font-heading mt-0.5 line-clamp-2 text-sm leading-snug">
                      {scene.title.trim() || "Untitled scene"}
                    </p>
                    <p className="mt-1 text-[10px] tabular-nums text-muted-foreground">
                      {length.toFixed(1)}s · {done}/{sceneClips.length || 0}{" "}
                      clips
                    </p>
                  </button>
                );
              })}
            </div>
          </aside>

          <section className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border/80 bg-background/70">
            {selectedScene ? (
              <>
                <header className="shrink-0 border-b border-border/70 px-3 py-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="font-heading text-xl tracking-tight">
                        {selectedScene.title.trim() || "Untitled scene"}
                      </h2>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Scene length:{" "}
                        <span className="font-medium text-foreground">
                          {sceneSeconds.toFixed(1)}s
                        </span>
                        {timelineSeconds > 0
                          ? ` · timeline kept ${timelineSeconds.toFixed(1)}s`
                          : ""}
                        {" · "}
                        spoken lines come in Step 4.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" size="sm" onClick={addClip}>
                        <Plus />
                        Add clip
                      </Button>
                      <button
                        type="button"
                        onClick={rebuildStoryboard}
                        className="rounded-lg border border-border px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        Rebuild suggestions
                      </button>
                    </div>
                  </div>
                </header>

                <div className="flex min-h-0 flex-1 overflow-hidden">
                  <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2">
                    {clips.length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        No clips yet. Add a clip or rebuild suggestions.
                      </p>
                    ) : (
                      clips.map((clip) => (
                        <ClipCard
                          key={clip.id}
                          clip={clip}
                          scene={selectedScene}
                          characters={characters}
                          canRemove={clips.length > 1}
                          onChange={updateClip}
                          onRemove={removeClip}
                          onFocus={(id) => openPreview(id)}
                        />
                      ))
                    )}
                  </div>

                  {previewOpen && (
                    <aside className="flex w-56 shrink-0 flex-col border-l border-border/70 bg-card/80 sm:w-64">
                      <div className="flex items-center justify-between border-b border-border/70 px-2 py-1.5">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                          Preview
                        </p>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          aria-label="Close preview"
                          onClick={() => {
                            setPreviewOpen(false);
                            setPlaying(false);
                          }}
                        >
                          <X />
                        </Button>
                      </div>
                      <div className="p-2">
                        <div className="overflow-hidden rounded-lg border border-border/70 bg-muted/30">
                          {previewClip?.mediaUrl ? (
                            <MediaFrame
                              src={previewClip.mediaUrl}
                              alt={
                                previewClip
                                  ? `Clip ${previewClip.order + 1}`
                                  : "Preview"
                              }
                              className="aspect-video w-full"
                              autoPlay={playing}
                              muted
                            />
                          ) : (
                            <div className="flex aspect-video items-center justify-center text-xs text-muted-foreground">
                              Select or play a generated clip
                            </div>
                          )}
                        </div>
                        <p className="mt-2 text-xs text-muted-foreground">
                          {previewClip
                            ? `Clip ${previewClip.order + 1} · ${keptDurationSec(previewClip).toFixed(1)}s kept`
                            : "Nothing selected"}
                        </p>
                      </div>
                    </aside>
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
        focusedClipId={focusedClipId}
        playing={playing}
        elapsedSec={elapsedSec}
        onPlayingChange={(next) => {
          setPlaying(next);
          if (next) setPreviewOpen(true);
        }}
        onElapsedChange={setElapsedSec}
        onFocusClip={(id) => openPreview(id)}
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
