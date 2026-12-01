"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, Pause, Play } from "lucide-react";

import { MediaFrame } from "@/components/media-frame";
import { ResolvedAudio } from "@/components/resolved-audio";
import { Button } from "@/components/ui/button";
import { clipsForExport } from "@/lib/audio";
import { keptDurationSec } from "@/lib/clips";
import type {
  Character,
  FilmScript,
  Scene,
  SceneClip,
} from "@/lib/types";

type ExportStudioProps = {
  scenes: Scene[];
  characters: Character[];
  clipsByScene: Record<string, SceneClip[]>;
  script: FilmScript;
};

type PlayItem = {
  sceneId: string;
  sceneTitle: string;
  mediaUrl: string;
  audioUrl: string | null;
  duration: number;
  label: string;
};

export function ExportStudio({
  scenes,
  characters,
  clipsByScene,
  script,
}: ExportStudioProps) {
  const playlist = useMemo(() => {
    const items: PlayItem[] = [];
    for (const scene of scenes) {
      const clips = clipsForExport(clipsByScene[scene.id] ?? []);
      for (const clip of clips) {
        const line = script.lines.find(
          (item) =>
            item.clipId === clip.id &&
            (item.status === "accepted" || item.status === "review") &&
            item.lipsyncedMediaUrl
        );
        items.push({
          sceneId: scene.id,
          sceneTitle: scene.title.trim() || "Untitled scene",
          mediaUrl: line?.lipsyncedMediaUrl || clip.mediaUrl!,
          audioUrl: line?.audioUrl ?? null,
          duration: keptDurationSec(clip),
          label: `${scene.title.trim() || "Scene"} · Clip ${clip.order + 1}`,
        });
      }
    }
    return items;
  }, [scenes, clipsByScene, script.lines]);

  const totalSec = playlist.reduce((sum, item) => sum + item.duration, 0);
  const [playing, setPlaying] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  const playlistKey = playlist.map((item) => item.mediaUrl).join("|");

  useEffect(() => {
    setPlaying(false);
    setElapsedSec(0);
  }, [playlistKey]);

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

  let cursor = 0;
  let active: PlayItem | null = null;
  for (const item of playlist) {
    const end = cursor + item.duration;
    if (elapsedSec <= end || item === playlist[playlist.length - 1]) {
      active = item;
      break;
    }
    cursor = end;
  }

  function downloadFinished() {
    const lines = [
      "Shortstage export (sample)",
      `Scenes: ${scenes.length}`,
      `Clips: ${playlist.length}`,
      `Duration: ${totalSec.toFixed(1)}s`,
      "",
      ...playlist.map(
        (item, index) =>
          `${index + 1}. ${item.label} (${item.duration.toFixed(1)}s)`
      ),
      "",
      "Cast:",
      ...characters
        .filter((character) => character.name.trim())
        .map(
          (character) =>
            `- ${character.name}${
              character.voiceDescription
                ? ` · voice: ${character.voiceDescription}`
                : ""
            }`
        ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "shortstage-export.txt";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="mx-auto flex h-full w-full max-w-4xl flex-col px-3 py-4 sm:px-6">
      <header className="mb-4 flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-amber-ink">
            Step 5 · Export
          </p>
          <h1 className="font-heading text-3xl tracking-tight">
            Watch the finished short
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Full playback only — no editing timeline here. Download saves a
            sample export list until real video render is wired.
          </p>
        </div>
        <Button type="button" onClick={downloadFinished}>
          <Download />
          Download
        </Button>
      </header>

      <div className="min-h-0 flex-1 overflow-hidden rounded-2xl border border-border/80 bg-card/90">
        {active?.mediaUrl ? (
          <MediaFrame
            src={active.mediaUrl}
            alt={active.label}
            className="aspect-video max-h-[min(60vh,520px)] w-full"
            autoPlay={playing}
            muted={!active.audioUrl}
            controls
          />
        ) : (
          <div className="flex aspect-video max-h-[min(60vh,520px)] items-center justify-center text-sm text-muted-foreground">
            Generate clips in Step 3 to build the finished cut.
          </div>
        )}

        <div className="flex items-center justify-between gap-3 border-t border-border/70 px-4 py-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">
              {active?.label ?? "Nothing to play yet"}
            </p>
            <p className="text-xs text-muted-foreground">
              {playlist.length} clip{playlist.length === 1 ? "" : "s"} ·{" "}
              {totalSec.toFixed(1)}s total
            </p>
            {active?.audioUrl ? (
              <ResolvedAudio
                src={active.audioUrl}
                autoPlay={playing}
                className="mt-2 w-full max-w-sm"
              />
            ) : null}
          </div>
          <Button
            type="button"
            variant="outline"
            disabled={playlist.length === 0}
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

        <div className="px-4 pb-4">
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary"
              style={{
                width:
                  totalSec > 0 ? `${(elapsedSec / totalSec) * 100}%` : "0%",
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
