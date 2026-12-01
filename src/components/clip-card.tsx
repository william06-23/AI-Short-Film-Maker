"use client";

import { useState } from "react";
import {
  Check,
  LoaderCircle,
  RotateCcw,
  Scissors,
  Sparkles,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { generateClipMedia, keptDurationSec } from "@/lib/clips";
import type { Character, Scene, SceneClip } from "@/lib/types";

type ClipCardProps = {
  clip: SceneClip;
  scene: Scene;
  characters: Character[];
  onChange: (id: string, patch: Partial<SceneClip>) => void;
};

export function ClipCard({
  clip,
  scene,
  characters,
  onChange,
}: ClipCardProps) {
  const [attempt, setAttempt] = useState(1);
  const cast = characters.filter((character) =>
    scene.cast.some((entry) => entry.characterId === character.id)
  );

  async function runGenerate(nextAttempt: number) {
    onChange(clip.id, { status: "generating" });
    try {
      const mediaUrl = await generateClipMedia(
        clip,
        scene.title,
        nextAttempt
      );
      setAttempt(nextAttempt);
      onChange(clip.id, {
        mediaUrl,
        status: "generated",
        trimStartSec: 0,
        trimEndSec: clip.durationSec,
      });
    } catch {
      onChange(clip.id, { status: "suggested" });
    }
  }

  const kept = keptDurationSec(clip);

  return (
    <article className="rounded-xl border border-border/80 bg-card/90 p-3">
      <div className="mb-2 flex items-start justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Clip {clip.order + 1} · ~{clip.durationSec}s
            {clip.status === "cut" ? " · cut" : ""}
            {clip.status === "accepted" ? " · accepted" : ""}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {cast.length > 0
              ? `Context: ${cast.map((c) => c.name).join(", ")}`
              : "Context: scene description only"}
          </p>
        </div>
      </div>

      <label className="block space-y-1">
        <span className="text-xs font-medium text-muted-foreground">
          Generation prompt
        </span>
        <Textarea
          value={clip.prompt}
          rows={3}
          className="min-h-16 py-1.5 text-sm"
          onChange={(event) =>
            onChange(clip.id, {
              prompt: event.target.value,
              status:
                clip.status === "accepted" || clip.status === "generated"
                  ? "suggested"
                  : clip.status === "cut"
                    ? "suggested"
                    : clip.status,
              mediaUrl:
                clip.status === "accepted" || clip.status === "generated"
                  ? null
                  : clip.mediaUrl,
            })
          }
        />
      </label>

      <div className="mt-2 overflow-hidden rounded-lg border border-border/70 bg-muted/30">
        {clip.mediaUrl && clip.status !== "cut" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={clip.mediaUrl}
            alt={`Clip ${clip.order + 1} preview`}
            className="aspect-video w-full object-cover"
          />
        ) : (
          <div className="flex aspect-video items-center justify-center text-xs text-muted-foreground">
            {clip.status === "generating" ? (
              <span className="inline-flex items-center gap-2">
                <LoaderCircle className="size-4 animate-spin" />
                Generating sample clip…
              </span>
            ) : clip.status === "cut" ? (
              "Cut from timeline"
            ) : (
              "Not generated yet"
            )}
          </div>
        )}
      </div>

      {(clip.status === "generated" || clip.status === "accepted") && (
        <div className="mt-2 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>Trim keep range</span>
            <span>
              {clip.trimStartSec.toFixed(1)}s – {clip.trimEndSec.toFixed(1)}s (
              {kept.toFixed(1)}s kept)
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1 text-[11px] text-muted-foreground">
              Start
              <input
                type="range"
                min={0}
                max={clip.durationSec}
                step={0.1}
                value={clip.trimStartSec}
                className="w-full"
                onChange={(event) => {
                  const trimStartSec = Math.min(
                    Number(event.target.value),
                    clip.trimEndSec - 0.1
                  );
                  onChange(clip.id, { trimStartSec });
                }}
              />
            </label>
            <label className="space-y-1 text-[11px] text-muted-foreground">
              End
              <input
                type="range"
                min={0}
                max={clip.durationSec}
                step={0.1}
                value={clip.trimEndSec}
                className="w-full"
                onChange={(event) => {
                  const trimEndSec = Math.max(
                    Number(event.target.value),
                    clip.trimStartSec + 0.1
                  );
                  onChange(clip.id, { trimEndSec });
                }}
              />
            </label>
          </div>
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        {clip.status === "generating" ? (
          <Button type="button" size="sm" disabled>
            <LoaderCircle className="animate-spin" />
            Generating
          </Button>
        ) : null}
        {(clip.status === "suggested" || clip.status === "cut") && (
          <Button type="button" size="sm" onClick={() => runGenerate(1)}>
            <Sparkles />
            Generate
          </Button>
        )}
        {(clip.status === "generated" || clip.status === "accepted") && (
          <>
            {clip.status !== "accepted" && (
              <Button
                type="button"
                size="sm"
                onClick={() => onChange(clip.id, { status: "accepted" })}
              >
                <Check />
                Accept
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => runGenerate(attempt + 1)}
            >
              <RotateCcw />
              Regenerate
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() =>
                onChange(clip.id, {
                  status: "cut",
                })
              }
            >
              <Scissors />
              Cut from scene
            </Button>
          </>
        )}
      </div>
    </article>
  );
}
