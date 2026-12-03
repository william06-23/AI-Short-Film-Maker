"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type KeyboardEvent,
  type SetStateAction,
} from "react";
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
  const inputRefs = useRef<Map<string, HTMLInputElement>>(new Map());
  const focusLineId = useRef<string | null>(null);

  const allClips = useMemo(() => {
    return scenes.flatMap((scene) =>
      timelineClipsForScene(clipsByScene[scene.id] ?? [], scene.id).map(
        (clip) => ({ scene, clip })
      )
    );
  }, [scenes, clipsByScene]);

  // Ensure every clip has at least one blank line so the script reads as Scene → Clip → lines.
  useEffect(() => {
    onScriptChange((current) => {
      const extras: DialogueLine[] = [];
      for (const scene of scenes) {
        const clips = timelineClipsForScene(
          clipsByScene[scene.id] ?? [],
          scene.id
        );
        for (const clip of clips) {
          const hasLine = current.lines.some((line) => line.clipId === clip.id);
          if (!hasLine) {
            extras.push(createDialogueLine(scene.id, clip.id));
          }
        }
      }
      if (extras.length === 0) return current;
      return { ...current, lines: [...current.lines, ...extras] };
    });
  }, [scenes, clipsByScene, onScriptChange]);

  useEffect(() => {
    if (!focusLineId.current) return;
    const node = inputRefs.current.get(focusLineId.current);
    if (node) {
      node.focus();
      node.select();
      focusLineId.current = null;
    }
  }, [script.lines]);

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

  function linesForClip(clipId: string) {
    return script.lines.filter((line) => line.clipId === clipId);
  }

  function removeLine(lineId: string) {
    onScriptChange((current) => {
      const target = current.lines.find((line) => line.id === lineId);
      if (!target?.clipId) {
        return {
          ...current,
          lines: current.lines.filter((line) => line.id !== lineId),
        };
      }
      const siblings = current.lines.filter(
        (line) => line.clipId === target.clipId
      );
      // Keep at least one empty row per clip.
      if (siblings.length <= 1) {
        return {
          ...current,
          lines: current.lines.map((line) =>
            line.id === lineId
              ? {
                  ...line,
                  text: "",
                  speakerCharacterId: null,
                  status: "draft" as const,
                  lipsyncedMediaUrl: null,
                  audioUrl: null,
                  takes: [],
                  selectedTakeId: null,
                }
              : line
          ),
        };
      }
      return {
        ...current,
        lines: current.lines.filter((line) => line.id !== lineId),
      };
    });
  }

  function addLineAfter(line: DialogueLine) {
    const next = createDialogueLine(line.sceneId, line.clipId);
    focusLineId.current = next.id;
    onScriptChange((current) => {
      const index = current.lines.findIndex((item) => item.id === line.id);
      if (index < 0) {
        return { ...current, lines: [...current.lines, next] };
      }
      const lines = [...current.lines];
      lines.splice(index + 1, 0, next);
      return { ...current, lines };
    });
  }

  function handleLineEnter(line: DialogueLine, event: KeyboardEvent) {
    if (event.key !== "Enter" || event.shiftKey) return;
    event.preventDefault();

    const siblings = linesForClip(line.clipId ?? "");
    const index = siblings.findIndex((item) => item.id === line.id);
    const nextSibling = index >= 0 ? siblings[index + 1] : undefined;

    if (nextSibling) {
      focusLineId.current = nextSibling.id;
      const node = inputRefs.current.get(nextSibling.id);
      node?.focus();
      node?.select();
      return;
    }

    addLineAfter(line);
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
        speaker?.views?.front ?? speaker?.referenceImage ?? null;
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
        <header className="space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-amber-ink">
            Step 4 · Audio & lipsync
          </p>
          <h1 className="font-heading text-3xl tracking-tight">
            Write the script
          </h1>
          <p className="text-sm text-muted-foreground">
            Scene → clip → line. Pick a character, type, press Enter for the next
            line.
          </p>
        </header>

        <section className="space-y-5">
          {scenes.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border px-3 py-6 text-center text-sm text-muted-foreground">
              Add scenes in Step 2 first.
            </p>
          ) : (
            scenes.map((scene, sceneIndex) => {
              const clips = timelineClipsForScene(
                clipsByScene[scene.id] ?? [],
                scene.id
              );
              const speakers = speakersForScene(scene.id);

              return (
                <article
                  key={scene.id}
                  className="rounded-2xl border border-border/80 bg-card/90 p-3 sm:p-4"
                >
                  <h2 className="font-heading text-lg tracking-tight">
                    Scene {sceneIndex + 1}
                    {scene.title.trim() ? (
                      <span className="text-muted-foreground">
                        {" "}
                        · {scene.title.trim()}
                      </span>
                    ) : null}
                  </h2>

                  {clips.length === 0 ? (
                    <p className="mt-3 text-sm text-muted-foreground">
                      No clips yet — generate some in Step 3.
                    </p>
                  ) : (
                    <div className="mt-3 space-y-4">
                      {clips.map((clip) => {
                        const lines = linesForClip(clip.id);
                        return (
                          <div key={clip.id} className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                                Clip {clip.order + 1}
                              </p>
                              <Button
                                type="button"
                                size="xs"
                                variant="ghost"
                                onClick={() => {
                                  const anchor =
                                    lines[lines.length - 1] ??
                                    createDialogueLine(scene.id, clip.id);
                                  if (!lines.length) {
                                    const created = createDialogueLine(
                                      scene.id,
                                      clip.id
                                    );
                                    focusLineId.current = created.id;
                                    onScriptChange((current) => ({
                                      ...current,
                                      lines: [...current.lines, created],
                                    }));
                                    return;
                                  }
                                  addLineAfter(anchor);
                                }}
                              >
                                <Plus />
                                Line
                              </Button>
                            </div>

                            <div className="space-y-1.5">
                              {lines.map((line) => (
                                <div
                                  key={line.id}
                                  className="flex items-center gap-2"
                                >
                                  <select
                                    aria-label="Character"
                                    className="h-8 w-[9.5rem] shrink-0 rounded-lg border border-input bg-transparent px-2 text-sm"
                                    value={line.speakerCharacterId ?? ""}
                                    onChange={(event) =>
                                      updateLineFields(line.id, {
                                        speakerCharacterId:
                                          event.target.value || null,
                                      })
                                    }
                                  >
                                    <option value="">Character</option>
                                    {speakers.map((character) => (
                                      <option
                                        key={character.id}
                                        value={character.id}
                                      >
                                        {character.name || "Unnamed"}
                                      </option>
                                    ))}
                                  </select>

                                  <input
                                    ref={(node) => {
                                      if (node) {
                                        inputRefs.current.set(line.id, node);
                                      } else {
                                        inputRefs.current.delete(line.id);
                                      }
                                    }}
                                    value={line.text}
                                    placeholder="Line"
                                    className="h-8 min-w-0 flex-1 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                                    onChange={(event) =>
                                      updateLineFields(line.id, {
                                        text: event.target.value,
                                      })
                                    }
                                    onKeyDown={(event) =>
                                      handleLineEnter(line, event)
                                    }
                                  />

                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-xs"
                                    aria-label="Remove line"
                                    className="shrink-0 text-muted-foreground hover:text-destructive"
                                    onClick={() => removeLine(line.id)}
                                  >
                                    <Trash2 />
                                  </Button>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-3">
          <p className="text-xs text-muted-foreground">
            Enter adds / jumps to the next line under the same clip.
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

        {(script.hasGenerated || reviewLines.length > 0) && (
          <section className="space-y-3">
            <div>
              <h2 className="font-heading text-lg tracking-tight">Review</h2>
              <p className="text-sm text-muted-foreground">
                Accept or regenerate per line.
              </p>
            </div>

            {reviewLines.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nothing generated yet.
              </p>
            ) : (
              reviewLines.map((line) => {
                const original =
                  allClips.find((item) => item.clip.id === line.clipId)?.clip ??
                  null;
                const scene = scenes.find((item) => item.id === line.sceneId);
                const sceneIndex = scenes.findIndex(
                  (item) => item.id === line.sceneId
                );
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
                        Scene {sceneIndex >= 0 ? sceneIndex + 1 : "?"}
                        {original ? ` · Clip ${original.order + 1}` : ""}
                        {line.status === "accepted" ? " · accepted" : ""}
                      </p>
                      <p className="text-sm font-medium">
                        {speaker?.name || "Unknown speaker"}
                        {scene?.title.trim()
                          ? ` · ${scene.title.trim()}`
                          : ""}
                      </p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        “{line.text}”
                      </p>
                    </div>

                    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_14rem]">
                      <div className="space-y-1">
                        <p className="text-[11px] text-muted-foreground">
                          Original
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
                          Lipsync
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
                          Audio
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
