"use client";

import { Plus } from "lucide-react";

import { SceneCard } from "@/components/scene-card";
import { Button } from "@/components/ui/button";
import { createScene } from "@/lib/scenes";
import type { Character, Scene } from "@/lib/types";

type ScenePlannerProps = {
  scenes: Scene[];
  characters: Character[];
  onChange: (scenes: Scene[]) => void;
};

export function ScenePlanner({
  scenes,
  characters,
  onChange,
}: ScenePlannerProps) {
  function updateScene(id: string, patch: Partial<Scene>) {
    onChange(
      scenes.map((scene) => (scene.id === id ? { ...scene, ...patch } : scene))
    );
  }

  function removeScene(id: string) {
    if (scenes.length <= 1) return;
    onChange(scenes.filter((scene) => scene.id !== id));
  }

  function addScene() {
    onChange([...scenes, createScene()]);
  }

  const readyCast = characters.filter(
    (character) =>
      (character.status === "accepted" || character.phase === "done") &&
      character.views
  ).length;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <header className="space-y-1.5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-amber-ink">
          Step 2 · Scene planning
        </p>
        <h1 className="font-heading text-3xl tracking-tight text-foreground sm:text-4xl">
          Design each scene
        </h1>
        <p className="text-sm text-muted-foreground">
          {scenes.length} scene{scenes.length === 1 ? "" : "s"} · {readyCast}{" "}
          cast ready
        </p>
      </header>

      <div className="flex flex-col gap-2">
        {scenes.map((scene, index) => (
          <SceneCard
            key={scene.id}
            scene={scene}
            index={index}
            characters={characters}
            canRemove={scenes.length > 1}
            onChange={updateScene}
            onRemove={removeScene}
          />
        ))}
      </div>

      <div className="flex justify-end border-t border-dashed border-border pt-3">
        <Button type="button" size="sm" onClick={addScene}>
          <Plus />
          Add scene
        </Button>
      </div>
    </div>
  );
}
