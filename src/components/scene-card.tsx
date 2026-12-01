"use client";

import { Trash2 } from "lucide-react";

import { SceneCastPicker } from "@/components/scene-cast-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { Character, Scene } from "@/lib/types";

type SceneCardProps = {
  scene: Scene;
  index: number;
  characters: Character[];
  canRemove: boolean;
  onChange: (id: string, patch: Partial<Scene>) => void;
  onRemove: (id: string) => void;
};

export function SceneCard({
  scene,
  index,
  characters,
  canRemove,
  onChange,
  onRemove,
}: SceneCardProps) {
  return (
    <article className="rounded-xl border border-border/80 bg-card/90 px-3 py-2.5">
      <div className="flex items-center gap-2">
        <span className="w-16 shrink-0 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          Scene {index + 1}
        </span>
        <Input
          value={scene.title}
          placeholder="Scene title"
          className="h-7 flex-1"
          onChange={(event) =>
            onChange(scene.id, { title: event.target.value })
          }
        />
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={`Remove scene ${index + 1}`}
          disabled={!canRemove}
          onClick={() => onRemove(scene.id)}
          className="shrink-0 text-muted-foreground hover:text-destructive"
        >
          <Trash2 />
        </Button>
      </div>

      <div className="mt-2 grid gap-2 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]">
        <SceneCastPicker
          characters={characters}
          cast={scene.cast}
          onChange={(cast) => onChange(scene.id, { cast })}
        />
        <Textarea
          value={scene.description}
          placeholder="What happens in this scene"
          className="min-h-12 py-1.5 text-sm"
          rows={3}
          onChange={(event) =>
            onChange(scene.id, { description: event.target.value })
          }
        />
      </div>
    </article>
  );
}
