"use client";

import { Plus } from "lucide-react";

import { CharacterCard } from "@/components/character-card";
import { Button } from "@/components/ui/button";
import { createCharacter } from "@/lib/characters";
import type { Character } from "@/lib/types";

type CharacterDesignerProps = {
  characters: Character[];
  onChange: (characters: Character[]) => void;
};

export function CharacterDesigner({
  characters,
  onChange,
}: CharacterDesignerProps) {
  function updateCharacter(id: string, patch: Partial<Character>) {
    onChange(
      characters.map((character) =>
        character.id === id ? { ...character, ...patch } : character
      )
    );
  }

  function removeCharacter(id: string) {
    if (characters.length <= 1) return;
    onChange(characters.filter((character) => character.id !== id));
  }

  function addCharacter() {
    onChange([...characters, createCharacter()]);
  }

  const doneCount = characters.filter(
    (character) => character.phase === "done"
  ).length;
  const acceptedCount = characters.filter(
    (character) => character.status === "accepted"
  ).length;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <header className="space-y-1.5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-amber-ink">
          Step 1 · Character design
        </p>
        <h1 className="font-heading text-3xl tracking-tight text-foreground sm:text-4xl">
          Build the cast
        </h1>
        <p className="text-sm text-muted-foreground">
          Gray base first, costumes after accept.{" "}
          {characters.length} cast · {acceptedCount} accepted · {doneCount} done
        </p>
      </header>

      <div>
        <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-3">
          {characters.map((character, index) => (
            <CharacterCard
              key={character.id}
              character={character}
              index={index}
              canRemove={characters.length > 1}
              onChange={updateCharacter}
              onRemove={removeCharacter}
            />
          ))}
        </div>
      </div>

      <div className="flex justify-end border-t border-dashed border-border pt-3">
        <Button type="button" size="sm" onClick={addCharacter}>
          <Plus />
          Add character
        </Button>
      </div>
    </div>
  );
}
