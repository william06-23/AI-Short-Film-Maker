"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";

import { Button } from "@/components/ui/button";
import { keptDurationSec } from "@/lib/clips";
import type { SceneClip } from "@/lib/types";

type SceneTimelineProps = {
  clips: SceneClip[];
  onReorder: (fromId: string, toId: string) => void;
  onTrim: (id: string, trimStartSec: number, trimEndSec: number) => void;
};

export function SceneTimeline({
  clips,
  onReorder,
  onTrim,
}: SceneTimelineProps) {
  const [playing, setPlaying] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [dragEdge, setDragEdge] = useState<{
    clipId: string;
    edge: "start" | "end";
  } | null>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  const segments = useMemo(
    () =>
      clips.map((clip) => ({
        clip,
        duration: keptDurationSec(clip),
      })),
    [clips]
  );

  const totalSec = segments.reduce((sum, segment) => sum + segment.duration, 0);
  const clipKey = clips
    .map(
      (clip) =>
        `${clip.id}:${clip.order}:${clip.trimStartSec}:${clip.trimEndSec}`
    )
    .join("|");

  useEffect(() => {
    setPlaying(false);
    setElapsedSec(0);
  }, [clipKey]);

  useEffect(() => {
    if (!playing || totalSec <= 0) return;

    let frame = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const delta = (now - last) / 1000;
      last = now;
      setElapsedSec((current) => {
        const next = current + delta;
        if (next >= totalSec) {
          setPlaying(false);
          return totalSec;
        }
        return next;
      });
      frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, totalSec]);

  useEffect(() => {
    if (!dragEdge) return;
    const activeDrag = dragEdge;

    function onMove(event: PointerEvent) {
      const clip = clips.find((item) => item.id === activeDrag.clipId);
      const track = trackRef.current;
      if (!clip || !track) return;

      const clipEl = track.querySelector(
        `[data-clip-id="${clip.id}"]`
      ) as HTMLElement | null;
      if (!clipEl) return;

      const rect = clipEl.getBoundingClientRect();
      const ratio = Math.min(
        1,
        Math.max(0, (event.clientX - rect.left) / Math.max(rect.width, 1))
      );
      const absolute = ratio * clip.durationSec;

      if (activeDrag.edge === "start") {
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
  }, [dragEdge, clips, onTrim, segments, totalSec]);

  let cursor = 0;
  let activeIndex = -1;
  let activeLocal = 0;
  for (let i = 0; i < segments.length; i += 1) {
    const end = cursor + segments[i].duration;
    if (elapsedSec <= end || i === segments.length - 1) {
      activeIndex = i;
      activeLocal = Math.min(
        segments[i].duration,
        Math.max(0, elapsedSec - cursor)
      );
      break;
    }
    cursor = end;
  }

  const active = activeIndex >= 0 ? segments[activeIndex] : null;

  function shiftOrder(clipId: string, direction: -1 | 1) {
    const sorted = [...clips].sort((a, b) => a.order - b.order);
    const index = sorted.findIndex((clip) => clip.id === clipId);
    const target = sorted[index + direction];
    if (!target) return;
    onReorder(clipId, target.id);
  }

  return (
    <div className="border-t border-border/80 bg-background/95 px-3 py-3 backdrop-blur">
      <div className="mb-2 flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Scene timeline
          </p>
          <p className="text-xs text-muted-foreground">
            {clips.length === 0
              ? "Generate clips to fill this scene’s timeline in order."
              : `${clips.length} clip${clips.length === 1 ? "" : "s"} · drag edges to crop · click ◀ ▶ to change order · ${totalSec.toFixed(1)}s kept`}
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={clips.length === 0}
          onClick={() => {
            if (playing) {
              setPlaying(false);
              return;
            }
            if (elapsedSec >= totalSec) setElapsedSec(0);
            setPlaying(true);
          }}
        >
          {playing ? <Pause /> : <Play />}
          {playing ? "Pause" : "Play"}
        </Button>
      </div>

      <div className="mb-3 overflow-hidden rounded-lg border border-border/70 bg-muted/20">
        {active?.clip.mediaUrl ? (
          <div className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={active.clip.mediaUrl}
              alt={`Playing clip ${active.clip.order + 1}`}
              className="aspect-video max-h-48 w-full object-cover"
            />
            <div className="absolute bottom-2 left-2 rounded-md bg-background/85 px-2 py-1 text-[11px]">
              Clip {active.clip.order + 1} · {activeLocal.toFixed(1)}s /{" "}
              {active.duration.toFixed(1)}s
            </div>
          </div>
        ) : (
          <div className="flex h-28 items-center justify-center text-xs text-muted-foreground">
            No generated clips in this scene yet
          </div>
        )}
      </div>

      <div
        ref={trackRef}
        className="flex h-14 overflow-hidden rounded-lg border border-border/70 bg-muted/30"
      >
        {segments.length === 0 ? (
          <div className="flex flex-1 items-center justify-center text-[11px] text-muted-foreground">
            Timeline empty
          </div>
        ) : (
          segments.map((segment, index) => {
            const width = `${(segment.duration / totalSec) * 100}%`;
            const isActive = index === activeIndex;
            const startPct =
              (segment.clip.trimStartSec / segment.clip.durationSec) * 100;
            const endPct =
              (segment.clip.trimEndSec / segment.clip.durationSec) * 100;

            return (
              <div
                key={segment.clip.id}
                data-clip-id={segment.clip.id}
                style={{ width }}
                className={`relative border-r border-background/70 last:border-r-0 ${
                  isActive ? "bg-primary/20" : "bg-secondary/70"
                }`}
              >
                {segment.clip.mediaUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={segment.clip.mediaUrl}
                    alt=""
                    className="size-full object-cover opacity-75"
                  />
                ) : null}

                <div
                  className="pointer-events-none absolute inset-y-0 bg-background/35"
                  style={{ left: 0, width: `${startPct}%` }}
                />
                <div
                  className="pointer-events-none absolute inset-y-0 bg-background/35"
                  style={{
                    left: `${endPct}%`,
                    width: `${100 - endPct}%`,
                  }}
                />

                <button
                  type="button"
                  aria-label={`Crop start of clip ${segment.clip.order + 1}`}
                  className="absolute inset-y-0 left-0 z-10 w-2 cursor-ew-resize bg-primary/80"
                  style={{ left: `calc(${startPct}% - 4px)` }}
                  onPointerDown={(event) => {
                    event.preventDefault();
                    setDragEdge({ clipId: segment.clip.id, edge: "start" });
                  }}
                />
                <button
                  type="button"
                  aria-label={`Crop end of clip ${segment.clip.order + 1}`}
                  className="absolute inset-y-0 z-10 w-2 cursor-ew-resize bg-primary/80"
                  style={{ left: `calc(${endPct}% - 4px)` }}
                  onPointerDown={(event) => {
                    event.preventDefault();
                    setDragEdge({ clipId: segment.clip.id, edge: "end" });
                  }}
                />

                <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-background/75 px-0.5 text-[10px] tabular-nums">
                  <button
                    type="button"
                    className="px-1 hover:text-primary"
                    aria-label="Move earlier"
                    onClick={() => shiftOrder(segment.clip.id, -1)}
                  >
                    ◀
                  </button>
                  <span>{segment.clip.order + 1}</span>
                  <button
                    type="button"
                    className="px-1 hover:text-primary"
                    aria-label="Move later"
                    onClick={() => shiftOrder(segment.clip.id, 1)}
                  >
                    ▶
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-100"
          style={{
            width: totalSec > 0 ? `${(elapsedSec / totalSec) * 100}%` : "0%",
          }}
        />
      </div>
    </div>
  );
}
