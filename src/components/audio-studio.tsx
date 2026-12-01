"use client";

import { useMemo, useState, type Dispatch, type SetStateAction } from "react";
import {
  Check,
  LoaderCircle,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  WandSparkles,
} from "lucide-react";

import { MediaFrame } from "@/components/media-frame";
import { ResolvedAudio } from "@/components/resolved-audio";
import { VersionPager } from "@/components/version-pager";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { createDialogueLine, runLipsyncAndAudio } from "@/lib/audio";
import { timelineClipsForScene } from "@/lib/clips";
import type {
  Character,
  DialogueLine,
  FilmScript,
  Scene,
  SceneClip,
} from "@/lib/types";
import {
  appendTake,
  selectedTakeValue,
  shiftSelectedTakeId,
  takeIndex,
} from "@/lib/versions";

type AudioStudioProps = {
  scenes: Scene[];
  characters: Character[];
  clipsByScene: Record<string, SceneClip[]>;
  script: FilmScript;
  onScriptChange: Dispatch<SetStateAction<FilmScript>>;
};

export function AudioStudio({
  scenes,
  characters,
  clipsByScene,
  script,
  onScriptChange,
}: AudioStudioProps) {
  const [batchRunning, setBatchRunning] = useState(false);

  const allClips = useMemo(() => {
    return scenes.flatMap((scene) =>
      timelineClipsForScene(clipsByScene[scene.id] ?? [], scene.id).map(
        (clip) => ({ scene, clip })
      )
    );
  }, [scenes, clipsByScene]);

  function patchLine(lineId: string, patch: Partial<DialogueLine>) {
    onScriptChange((current) => ({
      ...current,
      lines: current.lines.map((line) =>
        line.id === lineId ? { ...line, ...patch } : line
      ),
    }));
  }

  function updateLineFields(lineId: string, patch: Partial<DialogueLine>) {
    patchLine(lineId, {
      ...patch,
      status: "draft",
      lipsyncedMediaUrl: null,
      audioUrl: null,
    });
  }

  function speakersForScene(sceneId: string) {
    const scene = scenes.find((item) => item.id === sceneId);
    if (!scene) return characters;
    const ids = new Set(scene.cast.map((entry) => entry.characterId));
    const fromCast = characters.filter((character) => ids.has(character.id));
    return fromCast.length > 0 ? fromCast : characters;
  }

  function clipsForScene(sceneId: string) {
    return timelineClipsForScene(clipsByScene[sceneId] ?? [], sceneId);
  }

  function addLine() {
    const firstScene = scenes[0];
    const firstClip = firstScene
      ? (clipsForScene(firstScene.id)[0]?.id ?? null)
      : null;
    onScriptChange((current) => ({
      ...current,
      lines: [
        ...current.lines,
        createDialogueLine(firstScene?.id ?? "", firstClip),
      ],
    }));
  }

  async function generateOne(line: DialogueLine) {
    const clip =
      allClips.find((item) => item.clip.id === line.clipId)?.clip ?? null;
    const speaker = characters.find(
      (character) => character.id === line.speakerCharacterId
    );
    patchLine(line.id, { status: "generating" });
    try {
      const face =
        speaker?.views?.front ??
        speaker?.referenceImage ??
        null;
      const result = await runLipsyncAndAudio(
        line,
        clip?.mediaUrl ?? null,
        speaker?.voiceDescription ?? "",
        face
      );
      const next = appendTake(line.takes ?? [], result);
      patchLine(line.id, {
        ...result,
        takes: next.takes,
        selectedTakeId: next.selectedId,
        status: "review",
      });
    } catch {
      patchLine(line.id, {
        status:
          line.audioUrl || line.lipsyncedMediaUrl ? "review" : "draft",
      });
    }
  }

  function browseLine(line: DialogueLine, delta: -1 | 1) {
    const takes = line.takes ?? [];
    const selectedId = shiftSelectedTakeId(takes, line.selectedTakeId, delta);
    const value = selectedTakeValue(takes, selectedId);
    patchLine(line.id, {
      selectedTakeId: selectedId,
      lipsyncedMediaUrl: value?.lipsyncedMediaUrl ?? line.lipsyncedMediaUrl,
      audioUrl: value?.audioUrl ?? line.audioUrl,
    });
  }

  async function generateAll() {
    const ready = script.lines.filter(
      (line) =>
        line.text.trim() &&
        line.sceneId &&
        line.clipId &&
        line.speakerCharacterId
    );
    if (ready.length === 0) return;

    setBatchRunning(true);
    onScriptChange((current) => ({ ...current, hasGenerated: true }));

    for (const line of ready) {
      await generateOne(line);
    }
    setBatchRunning(false);
  }

  function handleMusicUpload(file: File | undefined) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      onScriptChange((current) => ({
        ...current,
        backgroundMusicName: file.name,
        backgroundMusicDataUrl:
          typeof reader.result === "string" ? reader.result : null,
      }));
    };
    reader.readAsDataURL(file);
  }

  const canGenerateAll = script.lines.some(
    (line) =>
      line.text.trim() &&
      line.sceneId &&
      line.clipId &&
      line.speakerCharacterId
  );

  const reviewLines = script.lines.filter(
    (line) =>
      line.status === "generating" ||
      line.status === "review" ||
      line.status === "accepted" ||
      Boolean(line.lipsyncedMediaUrl || line.audioUrl)
  );

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-6">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
        <header className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-amber-ink">
            Step 4 · Audio & lipsync
          </p>
          <h1 className="font-heading text-3xl tracking-tight">
            Write the script
          </h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Add every line in one place — pick scene, clip, and speaker, then
            write the dialogue. When the script is ready, generate all of it.
            Review each result below (video + audio) and accept or regenerate
            individually. Original clips stay unchanged.
          </p>
        </header>

        <section className="rounded-2xl border border-border/80 bg-card/90 p-3 sm:p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="font-heading text-lg tracking-tight">Script</h2>
            <Button type="button" size="sm" variant="outline" onClick={addLine}>
              <Plus />
              Add line
            </Button>
          </div>

          {script.lines.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border px-3 py-6 text-center text-sm text-muted-foreground">
              No lines yet. Add a line and start writing like a script.
            </p>
          ) : (
            <div className="space-y-2">
              {script.lines.map((line, index) => {
                const sceneClips = clipsForScene(line.sceneId);
                const speakers = speakersForScene(line.sceneId);
                const speaker = characters.find(
                  (character) => character.id === line.speakerCharacterId
                );

                return (
                  <div
                    key={line.id}
                    className="rounded-xl border border-border/70 bg-background/70 p-2.5"
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                        Line {index + 1}
                      </p>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label={`Remove line ${index + 1}`}
                        onClick={() =>
                          onScriptChange((current) => ({
                            ...current,
                            lines: current.lines.filter(
                              (item) => item.id !== line.id
                            ),
                          }))
                        }
                      >
                        <Trash2 />
                      </Button>
                    </div>

                    <div className="grid gap-2 sm:grid-cols-3">
                      <label className="space-y-1 text-xs text-muted-foreground">
                        Scene
                        <select
                          className="flex h-8 w-full rounded-lg border border-input bg-transparent px-2 text-sm text-foreground"
                          value={line.sceneId}
                          onChange={(event) => {
                            const sceneId = event.target.value;
                            const firstClip =
                              clipsForScene(sceneId)[0]?.id ?? null;
                            updateLineFields(line.id, {
                              sceneId,
                              clipId: firstClip,
                              speakerCharacterId: null,
                            });
                          }}
                        >
                          <option value="">Select scene</option>
                          {scenes.map((scene, sceneIndex) => (
                            <option key={scene.id} value={scene.id}>
                              Scene {sceneIndex + 1}
                              {scene.title.trim()
                                ? ` · ${scene.title.trim()}`
                                : ""}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="space-y-1 text-xs text-muted-foreground">
                        Clip
                        <select
                          className="flex h-8 w-full rounded-lg border border-input bg-transparent px-2 text-sm text-foreground"
                          value={line.clipId ?? ""}
                          disabled={!line.sceneId}
                          onChange={(event) =>
                            updateLineFields(line.id, {
                              clipId: event.target.value || null,
                            })
                          }
                        >
                          <option value="">
                            {line.sceneId
                              ? sceneClips.length === 0
                                ? "Generate clips in Step 3 first"
                                : "Select clip"
                              : "Pick a scene first"}
                          </option>
                          {sceneClips.map((clip) => (
                            <option key={clip.id} value={clip.id}>
                              Clip {clip.order + 1}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="space-y-1 text-xs text-muted-foreground">
                        Character
                        <select
                          className="flex h-8 w-full rounded-lg border border-input bg-transparent px-2 text-sm text-foreground"
                          value={line.speakerCharacterId ?? ""}
                          disabled={!line.sceneId}
                          onChange={(event) =>
                            updateLineFields(line.id, {
                              speakerCharacterId: event.target.value || null,
                            })
                          }
                        >
                          <option value="">Select character</option>
                          {speakers.map((character) => (
                            <option key={character.id} value={character.id}>
                              {character.name || "Unnamed"}
                              {character.voiceDescription
                                ? ` · ${character.voiceDescription}`
                                : ""}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    {speaker?.voiceDescription ? (
                      <p className="mt-1.5 text-[11px] text-muted-foreground">
                        Voice: {speaker.voiceDescription}
                      </p>
                    ) : null}

                    <label className="mt-2 block space-y-1 text-xs text-muted-foreground">
                      Dialogue
                      <Textarea
                        value={line.text}
                        rows={2}
                        className="min-h-14 text-sm"
                        placeholder="What they say"
                        onChange={(event) =>
                          updateLineFields(line.id, {
                            text: event.target.value,
                          })
                        }
                      />
                    </label>
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-3">
            <p className="text-xs text-muted-foreground">
              Finish writing first. Generate builds lipsync video and audio for
              every complete line.
            </p>
            <Button
              type="button"
              disabled={!canGenerateAll || batchRunning}
              onClick={() => generateAll()}
            >
              {batchRunning ? (
                <LoaderCircle className="animate-spin" />
              ) : (
                <WandSparkles />
              )}
              Generate script
            </Button>
          </div>
        </section>

        {(script.hasGenerated || reviewLines.length > 0) && (
          <section className="space-y-3">
            <div>
              <h2 className="font-heading text-lg tracking-tight">Review</h2>
              <p className="text-sm text-muted-foreground">
                Check each generated part. Accept what works, or regenerate
                video/audio for that line alone.
              </p>
            </div>

            {reviewLines.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nothing generated yet.
              </p>
            ) : (
              reviewLines.map((line, index) => {
                const original =
                  allClips.find((item) => item.clip.id === line.clipId)?.clip ??
                  null;
                const scene = scenes.find((item) => item.id === line.sceneId);
                const speaker = characters.find(
                  (character) => character.id === line.speakerCharacterId
                );

                return (
                  <article
                    key={line.id}
                    className="rounded-2xl border border-border/80 bg-card/90 p-3"
                  >
                    <div className="mb-2">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                        Line {index + 1}
                        {line.status === "accepted" ? " · accepted" : ""}
                      </p>
                      <p className="text-sm font-medium">
                        {speaker?.name || "Unknown speaker"}
                        {scene
                          ? ` · ${scene.title.trim() || "Untitled scene"}`
                          : ""}
                        {original ? ` · Clip ${original.order + 1}` : ""}
                      </p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        “{line.text}”
                      </p>
                    </div>

                    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_14rem]">
                      <div className="space-y-1">
                        <p className="text-[11px] text-muted-foreground">
                          Original clip (kept)
                        </p>
                        <div className="overflow-hidden rounded-lg border border-border/70 bg-muted/30">
                          {original?.mediaUrl ? (
                            <MediaFrame
                              src={original.mediaUrl}
                              alt="Original clip"
                              className="aspect-video w-full"
                            />
                          ) : (
                            <div className="flex aspect-video items-center justify-center text-xs text-muted-foreground">
                              Missing clip
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="space-y-1">
                        <p className="text-[11px] text-muted-foreground">
                          Lipsynced video
                        </p>
                        <div className="overflow-hidden rounded-lg border border-border/70 bg-muted/30">
                          {line.status === "generating" ? (
                            <div className="flex aspect-video items-center justify-center gap-2 text-xs text-muted-foreground">
                              <LoaderCircle className="size-4 animate-spin" />
                              Generating…
                            </div>
                          ) : line.lipsyncedMediaUrl ? (
                            <MediaFrame
                              src={line.lipsyncedMediaUrl}
                              alt="Lipsynced clip"
                              className="aspect-video w-full"
                              controls
                              muted={false}
                            />
                          ) : (
                            <div className="flex aspect-video items-center justify-center text-xs text-muted-foreground">
                              Not ready
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <p className="text-[11px] text-muted-foreground">
                          Generated audio
                        </p>
                        <ResolvedAudio src={line.audioUrl} className="w-full" />

                        <label className="block space-y-1 text-[11px] text-muted-foreground">
                          Pitch ({line.pitch.toFixed(2)})
                          <input
                            type="range"
                            min={0.5}
                            max={1.5}
                            step={0.01}
                            value={line.pitch}
                            className="w-full"
                            onChange={(event) =>
                              patchLine(line.id, {
                                pitch: Number(event.target.value),
                              })
                            }
                          />
                        </label>
                        <label className="block space-y-1 text-[11px] text-muted-foreground">
                          Volume ({line.volume.toFixed(2)})
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.01}
                            value={line.volume}
                            className="w-full"
                            onChange={(event) =>
                              patchLine(line.id, {
                                volume: Number(event.target.value),
                              })
                            }
                          />
                        </label>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <VersionPager
                        index={Math.max(
                          0,
                          takeIndex(line.takes ?? [], line.selectedTakeId)
                        )}
                        count={(line.takes ?? []).length}
                        onPrev={() => browseLine(line, -1)}
                        onNext={() => browseLine(line, 1)}
                      />
                      {line.status !== "accepted" &&
                        line.status !== "generating" && (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() =>
                              patchLine(line.id, { status: "accepted" })
                            }
                            disabled={!line.lipsyncedMediaUrl || !line.audioUrl}
                          >
                            <Check />
                            Accept
                          </Button>
                        )}
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={line.status === "generating"}
                        onClick={() => generateOne(line)}
                      >
                        {line.status === "generating" ? (
                          <LoaderCircle className="animate-spin" />
                        ) : (
                          <RotateCcw />
                        )}
                        Regenerate
                      </Button>
                    </div>
                  </article>
                );
              })
            )}
          </section>
        )}

        <section className="rounded-2xl border border-border/80 bg-card/90 p-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Background music
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-border px-3 py-2 text-sm hover:bg-muted/50">
              <Upload className="size-4" />
              Import music
              <input
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(event) => {
                  handleMusicUpload(event.target.files?.[0]);
                  event.target.value = "";
                }}
              />
            </label>
            <span className="text-sm text-muted-foreground">
              {script.backgroundMusicName ?? "No music imported"}
            </span>
          </div>
          {script.backgroundMusicDataUrl && (
            <>
              <audio
                controls
                src={script.backgroundMusicDataUrl}
                className="mt-3 w-full"
              />
              <label className="mt-2 block space-y-1 text-xs text-muted-foreground">
                Music volume ({script.backgroundMusicVolume.toFixed(2)})
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={script.backgroundMusicVolume}
                  className="w-full"
                  onChange={(event) =>
                    onScriptChange((current) => ({
                      ...current,
                      backgroundMusicVolume: Number(event.target.value),
                    }))
                  }
                />
              </label>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
