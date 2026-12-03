"use client";

import { X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { acceptedCostumes } from "@/lib/characters";
import type { Character, SceneCastMember } from "@/lib/types";

type SceneCastPickerProps = {
  characters: Character[];
  cast: SceneCastMember[];
  onChange: (cast: SceneCastMember[]) => void;
};

export function SceneCastPicker({
  characters,
  cast,
  onChange,
}: SceneCastPickerProps) {
  const selectable = characters.filter(
    (character) =>
      (character.status === "accepted" || character.phase === "done") &&
      character.name.trim() &&
      character.views
  );

  function addCharacter(characterId: string) {
    if (!characterId) return;
    if (cast.some((entry) => entry.characterId === characterId)) return;
    onChange([...cast, { characterId, costumeId: null }]);
  }

  function updateCostume(characterId: string, costumeId: string) {
    onChange(
      cast.map((entry) =>
        entry.characterId === characterId
          ? {
              ...entry,
              costumeId: costumeId === "base" ? null : costumeId,
            }
          : entry
      )
    );
  }

  function removeCharacter(characterId: string) {
    onChange(cast.filter((entry) => entry.characterId !== characterId));
  }

  const availableToAdd = selectable.filter(
    (character) => !cast.some((entry) => entry.characterId === character.id)
  );

  return (
    <div className="space-y-1.5">
      {cast.length === 0 ? (
        <p className="text-xs text-muted-foreground">No cast yet.</p>
      ) : (
        cast.map((entry) => {
          const character = selectable.find(
            (item) => item.id === entry.characterId
          );
          if (!character) return null;
          const costumes = acceptedCostumes(character);

          return (
            <div
              key={entry.characterId}
              className="flex items-center gap-1.5"
            >
              <select
                aria-label="Character"
                className="h-8 min-w-0 flex-1 rounded-lg border border-input bg-transparent px-2 text-sm"
                value={entry.characterId}
                onChange={(event) => {
                  const nextId = event.target.value;
                  onChange(
                    cast.map((item) =>
                      item.characterId === entry.characterId
                        ? { characterId: nextId, costumeId: null }
                        : item
                    )
                  );
                }}
              >
                {selectable.map((option) => (
                  <option
                    key={option.id}
                    value={option.id}
                    disabled={
                      option.id !== entry.characterId &&
                      cast.some((item) => item.characterId === option.id)
                    }
                  >
                    {option.name}
                  </option>
                ))}
              </select>

              <select
                aria-label={`Costume for ${character.name}`}
                className="h-8 min-w-0 flex-1 rounded-lg border border-input bg-transparent px-2 text-sm"
                value={entry.costumeId ?? "base"}
                onChange={(event) =>
                  updateCostume(entry.characterId, event.target.value)
                }
              >
                <option value="base">
                  {character.kind === "npc"
                    ? character.outfitDescription.trim() || "NPC outfit"
                    : "Base gray clothes"}
                </option>
                {character.kind !== "npc"
                  ? costumes.map((costume) => (
                      <option key={costume.id} value={costume.id}>
                        {costume.description.trim() || "Costume"}
                      </option>
                    ))
                  : null}
              </select>

              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={`Remove ${character.name}`}
                onClick={() => removeCharacter(entry.characterId)}
              >
                <X />
              </Button>
            </div>
          );
        })
      )}

      <select
        aria-label="Add character"
        className="h-8 w-full rounded-lg border border-dashed border-input bg-transparent px-2 text-sm text-muted-foreground"
        value=""
        disabled={availableToAdd.length === 0}
        onChange={(event) => {
          addCharacter(event.target.value);
          event.target.value = "";
        }}
      >
        <option value="" disabled>
          {selectable.length === 0
            ? "Accept cast in Step 1 first"
            : availableToAdd.length === 0
              ? "All cast already added"
              : "Add character…"}
        </option>
        {availableToAdd.map((character) => (
          <option key={character.id} value={character.id}>
            {character.name}
          </option>
        ))}
      </select>
    </div>
  );
}
