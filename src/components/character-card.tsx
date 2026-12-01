"use client";

import { useRef, useState } from "react";
import {
  Check,
  ImagePlus,
  LoaderCircle,
  Pencil,
  RotateCcw,
  Shirt,
  Trash2,
  X,
} from "lucide-react";

import { CharacterViewTile } from "@/components/character-view-tile";
import { useImageLightbox } from "@/components/image-lightbox";
import { VersionPager } from "@/components/version-pager";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  createCostume,
  generateCharacterViews,
  generateCostumeViews,
  VOICE_PRESETS,
} from "@/lib/characters";
import { stashMedia } from "@/lib/local-media";
import type { Character, CharacterCostume } from "@/lib/types";
import {
  appendTake,
  selectedTakeValue,
  shiftSelectedTakeId,
  takeIndex,
} from "@/lib/versions";

type CharacterCardProps = {
  character: Character;
  index: number;
  canRemove: boolean;
  onChange: (id: string, patch: Partial<Character>) => void;
  onRemove: (id: string) => void;
};

export function CharacterCard({
  character,
  index,
  canRemove,
  onChange,
  onRemove,
}: CharacterCardProps) {
  const { openImage } = useImageLightbox();
  const fileRef = useRef<HTMLInputElement>(null);
  const [attempt, setAttempt] = useState(1);
  const [costumeAttempt, setCostumeAttempt] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [draftingCostumeId, setDraftingCostumeId] = useState<string | null>(
    null
  );

  const canGenerate =
    character.name.trim().length > 0 &&
    character.description.trim().length > 0 &&
    character.status !== "generating";

  const showBaseResults =
    character.phase === "designing" &&
    (character.status === "generating" ||
      character.status === "preview" ||
      Boolean(character.views));

  const activeCostume =
    character.costumes.find((costume) => costume.id === draftingCostumeId) ??
    character.costumes.find(
      (costume) =>
        costume.status === "draft" ||
        costume.status === "generating" ||
        costume.status === "preview"
    ) ??
    null;

  async function runGenerateBase(nextAttempt: number) {
    setError(null);
    onChange(character.id, { status: "generating" });
    try {
      const views = await generateCharacterViews(character, nextAttempt);
      setAttempt(nextAttempt);
      const next = appendTake(character.viewTakes ?? [], views);
      onChange(character.id, {
        views: next.value,
        viewTakes: next.takes,
        selectedViewTakeId: next.selectedId,
        status: "preview",
      });
    } catch {
      setError("Could not generate character. Try again.");
      onChange(character.id, {
        status: character.views ? "preview" : "draft",
      });
    }
  }

  async function runGenerateCostume(
    costume: CharacterCostume,
    nextAttempt: number
  ) {
    setError(null);
    patchCostume(costume.id, { status: "generating" });
    try {
      const views = await generateCostumeViews(
        character,
        costume,
        nextAttempt
      );
      setCostumeAttempt(nextAttempt);
      const next = appendTake(costume.viewTakes ?? [], views);
      patchCostume(costume.id, {
        views: next.value,
        viewTakes: next.takes,
        selectedViewTakeId: next.selectedId,
        status: "preview",
      });
    } catch {
      setError("Could not generate costume. Try again.");
      patchCostume(costume.id, {
        status: costume.views ? "preview" : "draft",
      });
    }
  }

  function browseBase(delta: -1 | 1) {
    const takes = character.viewTakes ?? [];
    const selectedId = shiftSelectedTakeId(
      takes,
      character.selectedViewTakeId,
      delta
    );
    onChange(character.id, {
      selectedViewTakeId: selectedId,
      views: selectedTakeValue(takes, selectedId, character.views),
    });
  }

  function browseCostume(costume: CharacterCostume, delta: -1 | 1) {
    const takes = costume.viewTakes ?? [];
    const selectedId = shiftSelectedTakeId(
      takes,
      costume.selectedViewTakeId,
      delta
    );
    patchCostume(costume.id, {
      selectedViewTakeId: selectedId,
      views: selectedTakeValue(takes, selectedId, costume.views),
    });
  }

  function patchCostume(costumeId: string, patch: Partial<CharacterCostume>) {
    onChange(character.id, {
      costumes: character.costumes.map((costume) =>
        costume.id === costumeId ? { ...costume, ...patch } : costume
      ),
    });
  }

  function handleReferenceUpload(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Reference must be an image file.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      void (async () => {
        const raw = typeof reader.result === "string" ? reader.result : null;
        const stored = raw ? await stashMedia(raw) : null;
        onChange(character.id, {
          referenceImage: stored,
          status: character.status === "accepted" ? "draft" : character.status,
          phase: "designing",
        });
      })();
    };
    reader.readAsDataURL(file);
  }

  function startNewCostume() {
    const costume = createCostume();
    onChange(character.id, {
      phase: "costuming",
      costumes: [...character.costumes, costume],
    });
    setDraftingCostumeId(costume.id);
  }

  function acceptBase() {
    onChange(character.id, { status: "accepted", phase: "costuming" });
  }

  function acceptCostume(costumeId: string) {
    patchCostume(costumeId, { status: "accepted" });
    setDraftingCostumeId(null);
  }

  // ---- Done / collapsed final ----
  if (character.phase === "done" && character.views) {
    const costumes = character.costumes.filter(
      (costume) => costume.status === "accepted" && costume.views
    );
    return (
      <article className="rounded-xl border border-border/80 bg-card/90 px-3 py-2.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-ink">
              Done · Character {index + 1}
            </p>
            <h2 className="font-heading truncate text-base tracking-tight">
              {character.name.trim() || "Unnamed cast member"}
            </h2>
            <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
              {character.shortDescription.trim() ||
                "No short description yet."}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={`Edit character ${index + 1}`}
            onClick={() => onChange(character.id, { phase: "costuming" })}
          >
            <Pencil />
          </Button>
        </div>

        <p className="mt-2 text-[11px] font-medium text-muted-foreground">
          Base (medium gray)
        </p>
        <div className="mt-1 grid grid-cols-3 gap-1.5">
          {(["front", "side", "back"] as const).map((view) => (
            <CharacterViewTile
              key={view}
              size="xs"
              src={character.views?.[view] ?? null}
              label={view}
              fileName={`${character.name || "character"}-base-${view}.svg`}
            />
          ))}
        </div>

        {costumes.length > 0 && (
          <>
            <p className="mt-2 text-[11px] font-medium text-muted-foreground">
              Costumes
            </p>
            <div className="mt-1 flex gap-2 overflow-x-auto pb-1">
              {costumes.map((costume) => (
                <div
                  key={costume.id}
                  className="flex shrink-0 items-center gap-1 rounded-lg border border-border/70 px-2 py-1.5"
                >
                  <p className="mr-1 max-w-20 truncate text-[10px] text-muted-foreground">
                    {costume.description || "Costume"}
                  </p>
                  {(["front", "side", "back"] as const).map((view) => (
                    <CharacterViewTile
                      key={view}
                      size="xs"
                      src={costume.views?.[view] ?? null}
                      label={view}
                      fileName={`${character.name || "character"}-costume-${view}.svg`}
                    />
                  ))}
                </div>
              ))}
            </div>
          </>
        )}
      </article>
    );
  }

  // ---- Base accepted / costuming collapsed ----
  if (
    character.status === "accepted" &&
    character.views &&
    character.phase !== "designing" &&
    !activeCostume
  ) {
    const costumes = character.costumes.filter(
      (costume) => costume.status === "accepted" && costume.views
    );

    return (
      <article className="rounded-xl border border-border/80 bg-card/90 px-3 py-2.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Character {index + 1} · base accepted
            </p>
            <h2 className="font-heading truncate text-base tracking-tight">
              {character.name.trim() || "Unnamed cast member"}
            </h2>
            <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
              {character.shortDescription.trim() ||
                "No short description yet."}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={`Edit base for character ${index + 1}`}
              onClick={() =>
                onChange(character.id, {
                  status: "preview",
                  phase: "designing",
                })
              }
            >
              <Pencil />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={`Remove character ${index + 1}`}
              disabled={!canRemove}
              onClick={() => onRemove(character.id)}
              className="text-muted-foreground hover:text-destructive"
            >
              <Trash2 />
            </Button>
          </div>
        </div>

        <div className="mt-2 flex gap-1">
          {(["front", "side", "back"] as const).map((view) => (
            <CharacterViewTile
              key={view}
              size="xs"
              src={character.views?.[view] ?? null}
              label={view}
              fileName={`${character.name || "character"}-base-${view}.svg`}
            />
          ))}
        </div>

        {costumes.length > 0 && (
          <div className="mt-2">
            <p className="mb-1 text-[11px] font-medium text-muted-foreground">
              Costumes
            </p>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {costumes.map((costume) => (
                <div
                  key={costume.id}
                  className="flex shrink-0 items-center gap-1 rounded-lg border border-border/70 px-2 py-1.5"
                >
                  <p className="mr-1 max-w-20 truncate text-[10px] text-muted-foreground">
                    {costume.description || "Costume"}
                  </p>
                  {(["front", "side", "back"] as const).map((view) => (
                    <CharacterViewTile
                      key={view}
                      size="xs"
                      src={costume.views?.[view] ?? null}
                      label={view}
                      fileName={`${character.name || "character"}-costume-${view}.svg`}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mt-2 flex flex-wrap gap-2 border-t border-border/70 pt-2">
          <Button type="button" size="sm" onClick={startNewCostume}>
            <Shirt />
            Generate costume
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onChange(character.id, { phase: "done" })}
          >
            <Check />
            Done
          </Button>
        </div>
      </article>
    );
  }

  // ---- Costume drafting UI ----
  if (activeCostume && character.views) {
    const canGenerateCostume =
      activeCostume.description.trim().length > 0 &&
      activeCostume.status !== "generating";

    return (
      <article className="rounded-xl border border-border/80 bg-card/90 px-3 py-3">
        <header className="mb-2 flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Costume for {character.name.trim() || `Character ${index + 1}`}
            </p>
            <p className="text-xs text-muted-foreground">
              Base gray turnaround is passed in automatically as the reference.
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label="Cancel costume"
            onClick={() => {
              onChange(character.id, {
                costumes: character.costumes.filter(
                  (costume) =>
                    costume.id !== activeCostume.id ||
                    costume.status === "accepted"
                ),
              });
              setDraftingCostumeId(null);
            }}
          >
            <X />
          </Button>
        </header>

        <div className="mb-2 flex gap-1 opacity-80">
          {(["front", "side", "back"] as const).map((view) => (
            <CharacterViewTile
              key={view}
              size="xs"
              src={character.views?.[view] ?? null}
              label={`base ${view}`}
              fileName={`${character.name || "character"}-base-${view}.svg`}
            />
          ))}
        </div>

        <label className="block space-y-1">
          <span className="text-xs font-medium text-muted-foreground">
            Costume description
          </span>
          <Textarea
            value={activeCostume.description}
            placeholder="School blazer, red scarf, scuffed boots"
            className="min-h-16 py-1.5 text-sm"
            rows={3}
            onChange={(event) =>
              patchCostume(activeCostume.id, {
                description: event.target.value,
                status:
                  activeCostume.status === "accepted"
                    ? "draft"
                    : activeCostume.status === "preview"
                      ? "draft"
                      : activeCostume.status,
              })
            }
          />
        </label>

        {(activeCostume.status === "generating" ||
          activeCostume.status === "preview" ||
          activeCostume.views) && (
          <div className="mt-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] text-muted-foreground">
                Costume versions stay until you accept one.
              </p>
              <VersionPager
                index={Math.max(
                  0,
                  takeIndex(
                    activeCostume.viewTakes ?? [],
                    activeCostume.selectedViewTakeId
                  )
                )}
                count={(activeCostume.viewTakes ?? []).length}
                onPrev={() => browseCostume(activeCostume, -1)}
                onNext={() => browseCostume(activeCostume, 1)}
              />
            </div>
            <div className="flex gap-1.5">
              {(["front", "side", "back"] as const).map((view) => (
                <CharacterViewTile
                  key={view}
                  size="sm"
                  src={activeCostume.views?.[view] ?? null}
                  label={view}
                  loading={
                    activeCostume.status === "generating" &&
                    !activeCostume.views
                  }
                  fileName={`${character.name || "character"}-costume-${view}.svg`}
                />
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              {activeCostume.status === "generating" ? (
                <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <LoaderCircle className="size-3.5 animate-spin" />
                  Generating costume…
                </span>
              ) : (
                <>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => acceptCostume(activeCostume.id)}
                  >
                    <Check />
                    Accept
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      runGenerateCostume(activeCostume, costumeAttempt + 1)
                    }
                  >
                    <RotateCcw />
                    Regenerate
                  </Button>
                </>
              )}
            </div>
          </div>
        )}

        {activeCostume.status === "draft" && !activeCostume.views && (
          <Button
            type="button"
            size="sm"
            className="mt-3"
            disabled={!canGenerateCostume}
            onClick={() => runGenerateCostume(activeCostume, 1)}
          >
            <Shirt />
            Generate costume
          </Button>
        )}

        {error && <p className="mt-2 text-sm text-destructive">{error}</p>}
      </article>
    );
  }

  // ---- Base designing ----
  return (
    <article className="rounded-xl border border-border/80 bg-card/90 px-3 py-3">
      <header className="mb-2 flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          Character {index + 1} · base look
        </p>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={`Remove character ${index + 1}`}
          disabled={!canRemove}
          onClick={() => onRemove(character.id)}
          className="text-muted-foreground hover:text-destructive"
        >
          <Trash2 />
        </Button>
      </header>

      <div className="space-y-2">
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted-foreground">
              Name
            </span>
            <Input
              value={character.name}
              placeholder="Maya Chen"
              className="h-7"
              onChange={(event) =>
                onChange(character.id, {
                  name: event.target.value,
                  status:
                    character.status === "accepted" ? "draft" : character.status,
                })
              }
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted-foreground">
              Short description
            </span>
            <Input
              value={character.shortDescription}
              placeholder="Quiet rooftop lookout — shown on the cast card"
              className="h-7"
              onChange={(event) =>
                onChange(character.id, {
                  shortDescription: event.target.value,
                })
              }
            />
          </label>
        </div>

        <div className="grid gap-2 sm:grid-cols-[9rem_minmax(0,1fr)]">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted-foreground">
              Voice preset
            </span>
            <select
              className="flex h-7 w-full rounded-lg border border-input bg-transparent px-2 text-sm"
              value={
                (VOICE_PRESETS as readonly string[]).includes(
                  character.voiceDescription
                )
                  ? character.voiceDescription
                  : ""
              }
              onChange={(event) => {
                if (!event.target.value) return;
                onChange(character.id, {
                  voiceDescription: event.target.value,
                });
              }}
            >
              <option value="">Custom / pick…</option>
              {VOICE_PRESETS.map((preset) => (
                <option key={preset} value={preset}>
                  {preset}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted-foreground">
              Voice description
            </span>
            <Input
              value={character.voiceDescription}
              placeholder="Soft, low, slight city accent"
              className="h-7"
              onChange={(event) =>
                onChange(character.id, {
                  voiceDescription: event.target.value,
                })
              }
            />
          </label>
        </div>

        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_5.5rem]">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted-foreground">
              How they look
            </span>
            <Textarea
              value={character.description}
              placeholder="Anime teen, silver bangs, sharp eyes, quiet posture."
              className="min-h-16 py-1.5 text-sm"
              rows={3}
              onChange={(event) =>
                onChange(character.id, {
                  description: event.target.value,
                  status:
                    character.status === "accepted" ? "draft" : character.status,
                })
              }
            />
            <p className="text-[11px] text-muted-foreground">
              Defaults to anime style. Skip clothes here — base generate uses
              plain medium-gray clothes. Costumes come after you accept the base.
            </p>
          </label>

          <div className="space-y-1">
            <span className="text-xs font-medium text-muted-foreground">
              Reference
            </span>
            {character.referenceImage ? (
              <button
                type="button"
                title="Click to enlarge"
                onClick={() =>
                  openImage(
                    character.referenceImage!,
                    `${character.name || "Character"} reference`
                  )
                }
                className="relative flex aspect-square w-full cursor-zoom-in items-center justify-center overflow-hidden rounded-lg border border-border bg-muted/40"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={character.referenceImage}
                  alt={`${character.name || "Character"} reference`}
                  className="size-full object-cover"
                />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-lg border border-dashed border-border bg-muted/40 text-muted-foreground transition-colors hover:border-primary/40 hover:bg-muted/70"
              >
                <span className="flex flex-col items-center gap-1 px-1 text-center text-[10px] leading-tight">
                  <ImagePlus className="size-4" />
                  Optional
                </span>
              </button>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(event) => {
                handleReferenceUpload(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
            {character.referenceImage ? (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
                  onClick={() => fileRef.current?.click()}
                >
                  <ImagePlus className="size-3" />
                  Replace
                </button>
                <button
                  type="button"
                  className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
                  onClick={() =>
                    onChange(character.id, { referenceImage: null })
                  }
                >
                  <X className="size-3" />
                  Clear
                </button>
              </div>
            ) : null}
          </div>
        </div>

        {!showBaseResults && (
          <Button
            type="button"
            size="sm"
            disabled={!canGenerate}
            onClick={() => runGenerateBase(1)}
          >
            Generate character
          </Button>
        )}

        {error && <p className="text-sm text-destructive">{error}</p>}
      </div>

      {showBaseResults && (
        <div className="mt-3 space-y-2 border-t border-border/70 pt-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] text-muted-foreground">
              Base generate always uses plain medium-gray clothes.
            </p>
            <VersionPager
              index={Math.max(
                0,
                takeIndex(character.viewTakes ?? [], character.selectedViewTakeId)
              )}
              count={(character.viewTakes ?? []).length}
              onPrev={() => browseBase(-1)}
              onNext={() => browseBase(1)}
            />
          </div>
          <div className="flex gap-1.5">
            {(["front", "side", "back"] as const).map((view) => (
              <CharacterViewTile
                key={view}
                size="sm"
                src={character.views?.[view] ?? null}
                label={view}
                loading={character.status === "generating" && !character.views}
                fileName={`${character.name || "character"}-base-${view}.svg`}
              />
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {character.status === "generating" ? (
              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <LoaderCircle className="size-3.5 animate-spin" />
                Generating…
              </span>
            ) : (
              <>
                <Button type="button" size="sm" onClick={acceptBase}>
                  <Check />
                  Accept
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => runGenerateBase(attempt + 1)}
                >
                  <RotateCcw />
                  Regenerate
                </Button>
              </>
            )}
          </div>
        </div>
      )}
    </article>
  );
}
