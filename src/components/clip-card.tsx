"use client";

import { useState } from "react";
import {
  Check,
  LoaderCircle,
  RotateCcw,
  Scissors,
  Sparkles,
  Trash2,
} from "lucide-react";

import { MediaFrame } from "@/components/media-frame";
import { VersionPager } from "@/components/version-pager";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { generateClipMedia, keptDurationSec } from "@/lib/clips";
import { VIDU_DURATIONS } from "@/lib/generation-models";
import type { Character, Scene, SceneClip } from "@/lib/types";
import {
  appendTake,
  selectedTakeValue,
  shiftSelectedTakeId,
  takeIndex,
} from "@/lib/versions";

type ClipCardProps = {
  clip: SceneClip;
  scene: Scene;
  characters: Character[];
  canRemove: boolean;
  onChange: (id: string, patch: Partial<SceneClip>) => void;
  onRemove: (id: string) => void;
  onFocus?: (id: string) => void;
};

export function ClipCard({
  clip,
  scene,
  characters,
  canRemove,
  onChange,
  onRemove,
  onFocus,
}: ClipCardProps) {
  const [attempt, setAttempt] = useState(1);
  const cast = characters.filter((character) =>
    scene.cast.some((entry) => entry.characterId === character.id)
  );
  const kept = keptDurationSec(clip);
  const takes = clip.mediaTakes ?? [];
  const takeIdx = Math.max(0, takeIndex(takes, clip.selectedMediaTakeId));

  async function runGenerate(nextAttempt: number) {
    onChange(clip.id, { status: "generating" });
    try {
      const mediaUrl = await generateClipMedia(
        clip,
        scene,
        characters,
        nextAttempt
      );
      setAttempt(nextAttempt);
      const next = appendTake(takes, mediaUrl);
      onChange(clip.id, {
        mediaUrl: next.value,
        mediaTakes: next.takes,
        selectedMediaTakeId: next.selectedId,
        status: "generated",
        trimStartSec: 0,
        trimEndSec: clip.durationSec,
      });
    } catch {
      onChange(clip.id, {
        status: clip.mediaUrl ? "generated" : "suggested",
      });
    }
  }

  function browse(delta: -1 | 1) {
    const selectedId = shiftSelectedTakeId(
      takes,
      clip.selectedMediaTakeId,
      delta
    );
    onChange(clip.id, {
      selectedMediaTakeId: selectedId,
      mediaUrl: selectedTakeValue(takes, selectedId, clip.mediaUrl),
      trimStartSec: 0,
      trimEndSec: clip.durationSec,
    });
  }

  return (
    <article
      className="rounded-lg border border-border/80 bg-card/90 p-2"
      onClick={() => onFocus?.(clip.id)}
    >
      <div className="flex gap-2">
        <button
          type="button"
          className="w-28 shrink-0 overflow-hidden rounded-md border border-border/70 bg-muted/30"
          onClick={(event) => {
            event.stopPropagation();
            onFocus?.(clip.id);
          }}
        >
          {clip.mediaUrl && clip.status !== "cut" ? (
            <MediaFrame
              src={clip.mediaUrl}
              alt={`Clip ${clip.order + 1}`}
              className="aspect-video w-full"
            />
          ) : (
            <div className="flex aspect-video items-center justify-center px-1 text-center text-[10px] text-muted-foreground">
              {clip.status === "generating" ? (
                <LoaderCircle className="size-3.5 animate-spin" />
              ) : clip.status === "cut" ? (
                "Cut"
              ) : (
                "Empty"
              )}
            </div>
          )}
        </button>

        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Clip {clip.order + 1} · {clip.durationSec}s
                {clip.mediaUrl ? ` · ${kept.toFixed(1)}s` : ""}
                {clip.status === "accepted" ? " · ok" : ""}
              </p>
              <p className="truncate text-[11px] text-muted-foreground">
                {cast.length > 0
                  ? cast.map((c) => c.name).join(", ")
                  : "No cast"}
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={`Delete clip ${clip.order + 1}`}
              disabled={!canRemove}
              onClick={(event) => {
                event.stopPropagation();
                onRemove(clip.id);
              }}
              className="text-muted-foreground hover:text-destructive"
            >
              <Trash2 />
            </Button>
          </div>

          <Textarea
            value={clip.prompt}
            rows={2}
            className="min-h-12 py-1 text-xs"
            onClick={(event) => event.stopPropagation()}
            onChange={(event) =>
              onChange(clip.id, {
                prompt: event.target.value,
                status:
                  clip.status === "accepted" || clip.status === "generated"
                    ? "suggested"
                    : clip.status === "cut"
                      ? "suggested"
                      : clip.status,
              })
            }
          />

          <label
            className="flex items-center gap-2 text-[11px] text-muted-foreground"
            onClick={(event) => event.stopPropagation()}
          >
            Duration
            <select
              className="h-7 rounded-lg border border-input bg-transparent px-2 text-xs text-foreground"
              value={clip.durationSec}
              onChange={(event) => {
                const next = Number(event.target.value) || clip.durationSec;
                onChange(clip.id, {
                  durationSec: next,
                  trimStartSec: 0,
                  trimEndSec: next,
                });
              }}
            >
              {VIDU_DURATIONS.map((sec) => (
                <option key={sec} value={sec}>
                  {sec}s
                </option>
              ))}
              {/* MiniMax allows a bit longer; keep extras available */}
              <option value={10}>10s</option>
              <option value={12}>12s</option>
              <option value={15}>15s</option>
            </select>
          </label>

          <div
            className="flex flex-wrap items-center gap-1.5"
            onClick={(event) => event.stopPropagation()}
          >
            <VersionPager
              index={takeIdx}
              count={takes.length}
              onPrev={() => browse(-1)}
              onNext={() => browse(1)}
            />
            {clip.status === "generating" ? (
              <Button type="button" size="xs" disabled>
                <LoaderCircle className="animate-spin" />
                Generating
              </Button>
            ) : null}
            {(clip.status === "suggested" || clip.status === "cut") &&
              !clip.mediaUrl && (
                <Button type="button" size="xs" onClick={() => runGenerate(1)}>
                  <Sparkles />
                  Generate
                </Button>
              )}
            {(clip.status === "suggested" || clip.status === "cut") &&
              clip.mediaUrl && (
                <>
                  <Button
                    type="button"
                    size="xs"
                    onClick={() => onChange(clip.id, { status: "accepted" })}
                  >
                    <Check />
                    Accept
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => runGenerate(attempt + 1)}
                  >
                    <RotateCcw />
                    Regenerate
                  </Button>
                </>
              )}
            {(clip.status === "generated" || clip.status === "accepted") && (
              <>
                {clip.status !== "accepted" && (
                  <Button
                    type="button"
                    size="xs"
                    onClick={() => onChange(clip.id, { status: "accepted" })}
                  >
                    <Check />
                    Accept
                  </Button>
                )}
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  onClick={() => runGenerate(attempt + 1)}
                >
                  <RotateCcw />
                  Regenerate
                </Button>
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  onClick={() => onChange(clip.id, { status: "cut" })}
                >
                  <Scissors />
                  Cut
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
