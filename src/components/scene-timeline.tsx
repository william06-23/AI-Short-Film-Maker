"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";

import { Button } from "@/components/ui/button";
import { keptDurationSec } from "@/lib/clips";
import type { SceneClip } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Pixels per second of source media — keeps clips short like an NLE. */
const PPS = 36;
const TRACK_HEIGHT = 56;

type SceneTimelineProps = {
  clips: SceneClip[];
  focusedClipId: string | null;
  playing: boolean;
  elapsedSec: number;
  onPlayingChange: (playing: boolean) => void;
  onElapsedChange: (elapsedSec: number) => void;
  onFocusClip: (clipId: string) => void;
  onReorder: (fromId: string, toId: string) => void;
  onTrim: (id: string, trimStartSec: number, trimEndSec: number) => void;
};

export function SceneTimeline({
  clips,
  focusedClipId,
  playing,
  elapsedSec,
  onPlayingChange,
  onElapsedChange,
  onFocusClip,
  onReorder,
  onTrim,
}: SceneTimelineProps) {
  const [dragEdge, setDragEdge] = useState<{
    clipId: string;
    edge: "start" | "end";
  } | null>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  const segments = useMemo(
    () =>
      clips.map((clip) => ({
        clip,
        kept: keptDurationSec(clip),
        fullWidth: Math.max(clip.durationSec * PPS, 48),
      })),
    [clips]
  );

  const totalKeptSec = segments.reduce((sum, segment) => sum + segment.kept, 0);
  const totalTrackWidth = segments.reduce(
    (sum, segment) => sum + segment.fullWidth + 4,
    0
  );

  useEffect(() => {
    if (!playing || totalKeptSec <= 0) return;
    let frame = 0;
    let last = performance.now();
    let current = elapsedSec;
    const tick = (now: number) => {
      const delta = (now - last) / 1000;
      last = now;
      current += delta;
      if (current >= totalKeptSec) {
        onElapsedChange(totalKeptSec);
        onPlayingChange(false);
        return;
      }
      onElapsedChange(current);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // Capture start offset once when playback begins.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, totalKeptSec]);

  useEffect(() => {
    if (!dragEdge) return;
    const active = dragEdge;

    function onMove(event: PointerEvent) {
      const clip = clips.find((item) => item.id === active.clipId);
      const track = trackRef.current;
      if (!clip || !track) return;
      const clipEl = track.querySelector(
        `[data-clip-id="${clip.id}"]`
      ) as HTMLElement | null;
      if (!clipEl) return;

      const rect = clipEl.getBoundingClientRect();
      // Map against the FULL source-width block, not the kept slice.
      const ratio = Math.min(
        1,
        Math.max(0, (event.clientX - rect.left) / Math.max(rect.width, 1))
      );
      const absolute = ratio * clip.durationSec;

      if (active.edge === "start") {
        onTrim(
          clip.id,
          Math.min(absolute, clip.trimEndSec - 0.1),
          clip.trimEndSec
        );
      } else {
        onTrim(
          clip.id,
          clip.trimStartSec,
          Math.max(absolute, clip.trimStartSec + 0.1)
        );
      }
    }

    function onUp() {
      setDragEdge(null);
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [dragEdge, clips, onTrim]);

  let playCursor = 0;
  let activeIndex = -1;
  for (let i = 0; i < segments.length; i += 1) {
    const end = playCursor + segments[i].kept;
    if (elapsedSec <= end || i === segments.length - 1) {
      activeIndex = i;
      break;
    }
    playCursor = end;
  }

  function shiftOrder(clipId: string, direction: -1 | 1) {
    const sorted = [...clips].sort((a, b) => a.order - b.order);
    const index = sorted.findIndex((clip) => clip.id === clipId);
    const target = sorted[index + direction];
    if (!target) return;
    onReorder(clipId, target.id);
  }

  return (
    <div className="border-t border-border/80 bg-background/95 px-3 py-2.5 backdrop-blur">
      <div className="mb-2 flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Scene timeline
          </p>
          <p className="text-xs text-muted-foreground">
            {clips.length === 0
              ? "Generate clips to fill the timeline."
              : `${clips.length} clips · ${totalKeptSec.toFixed(1)}s kept · drag handles to crop · ◀ ▶ reorder`}
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={clips.length === 0}
          onClick={() => {
            if (playing) {
              onPlayingChange(false);
              return;
            }
            if (elapsedSec >= totalKeptSec) onElapsedChange(0);
            onPlayingChange(true);
          }}
        >
          {playing ? <Pause /> : <Play />}
          {playing ? "Pause" : "Play"}
        </Button>
      </div>

      <div className="overflow-x-auto rounded-lg border border-border/70 bg-muted/25">
        <div
          ref={trackRef}
          className="relative flex items-stretch gap-1 p-1.5"
          style={{
            width: Math.max(totalTrackWidth, 320),
            minHeight: TRACK_HEIGHT,
          }}
        >
          {segments.length === 0 ? (
            <div className="flex h-14 flex-1 items-center justify-center text-[11px] text-muted-foreground">
              Timeline empty
            </div>
          ) : (
            segments.map((segment, index) => {
              const startPct =
                (segment.clip.trimStartSec / segment.clip.durationSec) * 100;
              const endPct =
                (segment.clip.trimEndSec / segment.clip.durationSec) * 100;
              const isActive =
                index === activeIndex || focusedClipId === segment.clip.id;

              return (
                <div
                  key={segment.clip.id}
                  data-clip-id={segment.clip.id}
                  style={{ width: segment.fullWidth, height: TRACK_HEIGHT }}
                  className={cn(
                    "relative shrink-0 overflow-hidden rounded-md border bg-secondary/80",
                    isActive ? "border-primary ring-1 ring-primary/40" : "border-border/60"
                  )}
                  onClick={() => onFocusClip(segment.clip.id)}
                >
                  {segment.clip.mediaUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={segment.clip.mediaUrl}
                      alt=""
                      className="size-full object-cover opacity-80"
                      draggable={false}
                    />
                  ) : null}

                  {/* Trimmed-out regions */}
                  <div
                    className="pointer-events-none absolute inset-y-0 left-0 bg-background/55"
                    style={{ width: `${startPct}%` }}
                  />
                  <div
                    className="pointer-events-none absolute inset-y-0 bg-background/55"
                    style={{
                      left: `${endPct}%`,
                      width: `${100 - endPct}%`,
                    }}
                  />

                  {/* Kept range outline */}
                  <div
                    className="pointer-events-none absolute inset-y-1 rounded-sm border border-primary/70"
                    style={{
                      left: `${startPct}%`,
                      width: `${Math.max(endPct - startPct, 2)}%`,
                    }}
                  />

                  <button
                    type="button"
                    aria-label={`Crop start of clip ${segment.clip.order + 1}`}
                    className="absolute inset-y-0 z-20 w-2 -translate-x-1/2 cursor-ew-resize bg-primary"
                    style={{ left: `${startPct}%` }}
                    onPointerDown={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      setDragEdge({
                        clipId: segment.clip.id,
                        edge: "start",
                      });
                    }}
                  />
                  <button
                    type="button"
                    aria-label={`Crop end of clip ${segment.clip.order + 1}`}
                    className="absolute inset-y-0 z-20 w-2 -translate-x-1/2 cursor-ew-resize bg-primary"
                    style={{ left: `${endPct}%` }}
                    onPointerDown={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      setDragEdge({ clipId: segment.clip.id, edge: "end" });
                    }}
                  />

                  <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-background/80 px-0.5 text-[10px] tabular-nums">
                    <button
                      type="button"
                      className="px-1 hover:text-primary"
                      aria-label="Move earlier"
                      onClick={(event) => {
                        event.stopPropagation();
                        shiftOrder(segment.clip.id, -1);
                      }}
                    >
                      ◀
                    </button>
                    <span>
                      {segment.clip.order + 1} · {segment.kept.toFixed(1)}s
                    </span>
                    <button
                      type="button"
                      className="px-1 hover:text-primary"
                      aria-label="Move later"
                      onClick={(event) => {
                        event.stopPropagation();
                        shiftOrder(segment.clip.id, 1);
                      }}
                    >
                      ▶
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="mt-2 h-1 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-primary"
          style={{
            width:
              totalKeptSec > 0
                ? `${(elapsedSec / totalKeptSec) * 100}%`
                : "0%",
          }}
        />
      </div>
    </div>
  );
}
