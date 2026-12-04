"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  ImagePlus,
  Pencil,
  RotateCcw,
  Shirt,
  Square,
  Trash2,
  X,
} from "lucide-react";

import { CharacterViewSlot } from "@/components/character-view-slot";
import { CharacterViewTile } from "@/components/character-view-tile";
import { useImageLightbox } from "@/components/image-lightbox";
import { VersionPager } from "@/components/version-pager";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  characterLookInputs,
  createCostume,
  generateCharacterViews,
  generateCostumeViews,
  lookInputsChanged,
  VOICE_PRESETS,
} from "@/lib/characters";
import {
  ensureViews,
  hasAllViews,
  missingViewKeys,
  mergeViews,
} from "@/lib/character-views";
import {
  ANYTHING_V5_LOOK_WARN_CHARS,
  IMAGE_LOOK_HARD_MAX,
  IMAGE_MODEL_OPTIONS,
  anythingLookWarn,
  imageModelLabel,
  type ImageModelId,
} from "@/lib/generation-models";
import { hasGenerateAccess, subscribeGenerateAccess } from "@/lib/fal-client";
import { stashMedia } from "@/lib/local-media";
import {
  getCostumeImageModelPref,
  getImageModelPref,
  setCostumeImageModelPref,
  setImageModelPref,
  subscribeCostumeImageModelPref,
  subscribeImageModelPref,
} from "@/lib/model-prefs";
import type {
  Character,
  CharacterCostume,
  CharacterKind,
  CharacterViewKey,
} from "@/lib/types";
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

const VIEW_LABEL: Record<CharacterViewKey, string> = {
  front: "Front",
  side: "Side",
  back: "Back",
};

function takeModel(
  takes: { model?: string }[] | undefined,
  selectedId: string | null | undefined
): string | undefined {
  if (!takes?.length) return undefined;
  const index = takeIndex(takes, selectedId);
  return index >= 0 ? takes[index]?.model : undefined;
}

function GeneratedWith({ model }: { model?: string }) {
  const label = imageModelLabel(model);
  if (!label) return null;
  return (
    <p className="mt-1 text-[11px] text-muted-foreground">
      Generated with {label}
    </p>
  );
}

function stopped(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === "AbortError" || error.message === "aborted")
  );
}

function ModelSelect({
  label,
  value,
  onPick,
}: {
  label: string;
  value: ImageModelId;
  onPick: (value: ImageModelId) => void;
}) {
  return (
    <label className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
      {label}
      <select
        className="h-8 min-w-[12rem] rounded-lg border border-input bg-transparent px-2 text-sm text-foreground"
        value={value}
        onChange={(event) => onPick(event.target.value as ImageModelId)}
      >
        {IMAGE_MODEL_OPTIONS.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function CharacterCard({
  character,
  index,
  canRemove,
  onChange,
  onRemove,
}: CharacterCardProps) {
  const { openImage } = useImageLightbox();
  const referenceFileRef = useRef<HTMLInputElement>(null);
  const [attempt, setAttempt] = useState(1);
  const [costumeAttempt, setCostumeAttempt] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [draftingCostumeId, setDraftingCostumeId] = useState<string | null>(
    null
  );
  const [busyViews, setBusyViews] = useState<CharacterViewKey[]>([]);
  const [imageModel, setImageModel] = useState<ImageModelId>(() =>
    getImageModelPref()
  );
  const [costumeImageModel, setCostumeImageModel] = useState<ImageModelId>(
    () => getCostumeImageModelPref()
  );
  const characterAbort = useRef<AbortController | null>(null);
  const costumeAbort = useRef<AbortController | null>(null);

  useEffect(() => {
    const unsubImage = subscribeImageModelPref(setImageModel);
    const unsubCostume = subscribeCostumeImageModelPref(setCostumeImageModel);
    const unsubAuth = subscribeGenerateAccess((detail) => {
      if (detail && detail.ok === false && detail.message) {
        setError(detail.message);
        return;
      }
      if (!hasGenerateAccess()) return;
      setError((current) =>
        current?.includes("Unlock generate") ||
        current?.includes("access password") ||
        current?.includes("host fal key")
          ? null
          : current
      );
    });
    return () => {
      unsubImage();
      unsubCostume();
      unsubAuth();
    };
  }, []);

  const kind: CharacterKind = character.kind === "npc" ? "npc" : "lead";
  const views = ensureViews(character.views);
  const missing = missingViewKeys(views);
  const complete = hasAllViews(views);
  const lookMax = IMAGE_LOOK_HARD_MAX;
  const lookWarn = anythingLookWarn(imageModel, character.description.length);
  const outfitWarn = anythingLookWarn(
    imageModel,
    character.outfitDescription.length
  );

  const canGenerate =
    character.name.trim().length > 0 &&
    character.description.trim().length > 0 &&
    (kind === "lead" || character.outfitDescription.trim().length > 0) &&
    character.status !== "generating" &&
    busyViews.length === 0;

  const activeCostume =
    character.costumes.find((costume) => costume.id === draftingCostumeId) ??
    character.costumes.find(
      (costume) =>
        costume.status === "draft" ||
        costume.status === "generating" ||
        costume.status === "preview"
    ) ??
    null;

  async function runGenerate(
    nextAttempt: number,
    keys: CharacterViewKey[]
  ) {
    if (!keys.length) return;
    characterAbort.current?.abort();
    const controller = new AbortController();
    characterAbort.current = controller;
    setError(null);
    setBusyViews(keys);
    const inputs = characterLookInputs(character);
    const changed = lookInputsChanged(character);
    onChange(character.id, { status: "generating" });
    try {
      const nextViews = await generateCharacterViews(
        character,
        nextAttempt,
        keys,
        imageModel,
        controller.signal
      );
      setAttempt(nextAttempt);
      const next = appendTake(
        character.viewTakes ?? [],
        nextViews,
        imageModel
      );
      const staleLeft =
        changed &&
        (["front", "side", "back"] as const).some(
          (key) => character.views?.[key] && !keys.includes(key)
        );
      onChange(character.id, {
        views: next.value,
        viewTakes: next.takes,
        selectedViewTakeId: next.selectedId,
        status: "preview",
        ...(staleLeft ? {} : { viewInputs: inputs }),
      });
    } catch (error) {
      if (characterAbort.current !== controller) return;
      onChange(character.id, {
        status: complete ? "preview" : "draft",
      });
      if (stopped(error)) return;
      setError(
        error instanceof Error ? error.message : "Could not generate. Try again."
      );
    } finally {
      if (characterAbort.current === controller) characterAbort.current = null;
      setBusyViews([]);
    }
  }

  function stopCharacterGenerate() {
    characterAbort.current?.abort();
  }

  async function runGenerateCostume(
    costume: CharacterCostume,
    nextAttempt: number
  ) {
    costumeAbort.current?.abort();
    const controller = new AbortController();
    costumeAbort.current = controller;
    setError(null);
    patchCostume(costume.id, { status: "generating" });
    try {
      const nextViews = await generateCostumeViews(
        character,
        costume,
        nextAttempt,
        costumeImageModel,
        controller.signal
      );
      setCostumeAttempt(nextAttempt);
      const next = appendTake(
        costume.viewTakes ?? [],
        nextViews,
        costumeImageModel
      );
      patchCostume(costume.id, {
        views: next.value,
        viewTakes: next.takes,
        selectedViewTakeId: next.selectedId,
        status: "preview",
      });
    } catch (error) {
      if (costumeAbort.current !== controller) return;
      patchCostume(costume.id, {
        status: costume.views ? "preview" : "draft",
      });
      if (stopped(error)) return;
      setError(
        error instanceof Error
          ? error.message
          : "Could not generate costume. Try again."
      );
    } finally {
      if (costumeAbort.current === controller) costumeAbort.current = null;
    }
  }

  function stopCostumeGenerate() {
    costumeAbort.current?.abort();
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

  function handleViewUpload(view: CharacterViewKey, file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Views must be image files.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      void (async () => {
        const raw = typeof reader.result === "string" ? reader.result : null;
        const stored = raw ? await stashMedia(raw) : null;
        if (!stored) return;
        const nextViews = mergeViews(character.views, { [view]: stored });
        onChange(character.id, {
          views: nextViews,
          status:
            character.status === "accepted" ||
            character.status === "generating"
              ? "draft"
              : character.status === "preview" || hasAllViews(nextViews)
                ? "preview"
                : "draft",
          phase: "designing",
        });
      })();
    };
    reader.readAsDataURL(file);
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
          status:
            character.status === "accepted" ? "draft" : character.status,
          phase: "designing",
        });
      })();
    };
    reader.readAsDataURL(file);
  }

  function clearView(view: CharacterViewKey) {
    const nextViews = mergeViews(character.views, { [view]: null });
    onChange(character.id, {
      views: nextViews,
      status: hasAllViews(nextViews) ? "preview" : "draft",
    });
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
    if (!hasAllViews(character.views)) {
      setError("Need front, side, and back before accepting.");
      return;
    }
    if (kind === "npc") {
      onChange(character.id, { status: "accepted", phase: "done" });
      return;
    }
    onChange(character.id, { status: "accepted", phase: "costuming" });
  }

  function acceptCostume(costumeId: string) {
    patchCostume(costumeId, { status: "accepted" });
    setDraftingCostumeId(null);
  }

  function setKind(next: CharacterKind) {
    onChange(character.id, {
      kind: next,
      status: character.status === "accepted" ? "draft" : character.status,
      phase: "designing",
      costumes: next === "npc" ? [] : character.costumes,
    });
  }

  // ---- Done / collapsed final ----
  if (character.phase === "done" && complete) {
    const costumes = character.costumes.filter(
      (costume) => costume.status === "accepted" && hasAllViews(costume.views)
    );
    return (
      <article className="w-full rounded-xl border border-border/80 bg-card/90 px-4 py-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-ink">
              Done · {kind === "npc" ? "NPC" : "Lead"} {index + 1}
            </p>
            <h2 className="font-heading truncate text-lg tracking-tight">
              {character.name.trim() || "Unnamed cast member"}
            </h2>
            <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">
              {character.shortDescription.trim() ||
                (kind === "npc"
                  ? character.outfitDescription.trim() || "NPC"
                  : "No short description yet.")}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={`Edit character ${index + 1}`}
            onClick={() =>
              onChange(character.id, {
                phase: kind === "npc" ? "designing" : "costuming",
                status: kind === "npc" ? "preview" : "accepted",
              })
            }
          >
            <Pencil />
          </Button>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2 sm:max-w-md">
          {(["front", "side", "back"] as const).map((view) => (
            <CharacterViewTile
              key={view}
              size="sm"
              src={views[view]}
              label={view}
              fileName={`${character.name || "character"}-${view}.svg`}
            />
          ))}
        </div>
        <GeneratedWith
          model={takeModel(character.viewTakes, character.selectedViewTakeId)}
        />

        {costumes.length > 0 && (
          <>
            <p className="mt-3 text-[11px] font-medium text-muted-foreground">
              Costumes
            </p>
            <div className="mt-1 flex gap-2 overflow-x-auto pb-1">
              {costumes.map((costume) => (
                <div
                  key={costume.id}
                  className="flex shrink-0 items-center gap-1 rounded-lg border border-border/70 px-2 py-1.5"
                >
                  <p className="mr-1 max-w-24 truncate text-[10px] text-muted-foreground">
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
    complete &&
    character.phase !== "designing" &&
    !activeCostume &&
    kind === "lead"
  ) {
    const costumes = character.costumes.filter(
      (costume) => costume.status === "accepted" && hasAllViews(costume.views)
    );

    return (
      <article className="w-full rounded-xl border border-border/80 bg-card/90 px-4 py-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Lead {index + 1} · base accepted
            </p>
            <h2 className="font-heading truncate text-lg tracking-tight">
              {character.name.trim() || "Unnamed cast member"}
            </h2>
            <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">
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

        <div className="mt-3 grid grid-cols-3 gap-2 sm:max-w-md">
          {(["front", "side", "back"] as const).map((view) => (
            <CharacterViewTile
              key={view}
              size="sm"
              src={views[view]}
              label={view}
              fileName={`${character.name || "character"}-base-${view}.svg`}
            />
          ))}
        </div>
        <GeneratedWith
          model={takeModel(character.viewTakes, character.selectedViewTakeId)}
        />

        {costumes.length > 0 && (
          <div className="mt-3">
            <p className="mb-1 text-[11px] font-medium text-muted-foreground">
              Costumes
            </p>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {costumes.map((costume) => (
                <div
                  key={costume.id}
                  className="flex shrink-0 items-center gap-1 rounded-lg border border-border/70 px-2 py-1.5"
                >
                  <p className="mr-1 max-w-24 truncate text-[10px] text-muted-foreground">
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

        <div className="mt-3 flex flex-wrap gap-2 border-t border-border/70 pt-3">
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
  if (activeCostume && complete && kind === "lead") {
    const canGenerateCostume =
      activeCostume.description.trim().length > 0 &&
      activeCostume.status !== "generating";

    return (
      <article className="w-full rounded-xl border border-border/80 bg-card/90 px-4 py-3">
        <header className="mb-2 flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Costume for {character.name.trim() || `Character ${index + 1}`}
            </p>
            <p className="text-xs text-muted-foreground">Uses base as reference.</p>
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

        <div className="mb-3 flex gap-1.5 opacity-80">
          {(["front", "side", "back"] as const).map((view) => (
            <CharacterViewTile
              key={view}
              size="xs"
              src={views[view]}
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
            maxLength={lookMax}
            className="min-h-16 py-1.5 text-sm"
            rows={3}
            onChange={(event) =>
              patchCostume(activeCostume.id, {
                description: event.target.value.slice(0, lookMax),
                status:
                  activeCostume.status === "accepted" ||
                  activeCostume.status === "preview"
                    ? "draft"
                    : activeCostume.status,
              })
            }
          />
          <p className="flex justify-between gap-2 text-[11px] text-muted-foreground">
            <span>
              {anythingLookWarn(
              costumeImageModel,
              activeCostume.description.length
            )
                ? `Anything V5 works best under ~${ANYTHING_V5_LOOK_WARN_CHARS} chars.`
                : ""}
            </span>
            <span className="shrink-0 tabular-nums">
              {activeCostume.description.length}/{lookMax}
            </span>
          </p>
        </label>

        {(activeCostume.status === "generating" ||
          activeCostume.status === "preview" ||
          activeCostume.views) && (
          <div className="mt-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] text-muted-foreground">Versions</p>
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
            <div className="flex gap-2">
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
            <GeneratedWith
              model={takeModel(
                activeCostume.viewTakes,
                activeCostume.selectedViewTakeId
              )}
            />
            <div className="flex flex-wrap gap-2">
              {activeCostume.status === "generating" ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={stopCostumeGenerate}
                >
                  <Square />
                  Stop
                </Button>
              ) : (
                <>
                  <Button
                    type="button"
                    size="sm"
                    disabled={!hasAllViews(activeCostume.views)}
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

        {activeCostume.status === "generating" && !activeCostume.views ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="mt-3"
            onClick={stopCostumeGenerate}
          >
            <Square />
            Stop
          </Button>
        ) : null}

        <div className="mt-3 space-y-1">
          <ModelSelect
            label="Costume model"
            value={costumeImageModel}
            onPick={(next) => {
              setCostumeImageModel(next);
              setCostumeImageModelPref(next);
            }}
          />
          <p className="text-[11px] text-muted-foreground">
            Kontext is only recommended for costumes.
          </p>
        </div>

        {error && <p className="mt-2 text-sm text-destructive">{error}</p>}
      </article>
    );
  }

  // ---- Designing (full-width) ----
  return (
    <article className="w-full rounded-xl border border-border/80 bg-card/90 px-4 py-4">
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Character {index + 1}
          </p>
          <div className="inline-flex rounded-lg border border-border p-0.5 text-xs">
            <button
              type="button"
              className={`rounded-md px-2.5 py-1 ${
                kind === "lead"
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              onClick={() => setKind("lead")}
            >
              Lead
            </button>
            <button
              type="button"
              className={`rounded-md px-2.5 py-1 ${
                kind === "npc"
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              onClick={() => setKind("npc")}
            >
              NPC
            </button>
          </div>
          {kind === "npc" ? (
            <span className="text-[11px] text-muted-foreground">
              One outfit · no costume step
            </span>
          ) : (
            <span className="text-[11px] text-muted-foreground">
              Gray base first · costumes after accept
            </span>
          )}
        </div>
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

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="space-y-2.5">
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted-foreground">
                Name
              </span>
              <Input
                value={character.name}
                className="h-8"
                onChange={(event) =>
                  onChange(character.id, {
                    name: event.target.value,
                    status:
                      character.status === "accepted"
                        ? "draft"
                        : character.status,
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
                className="h-8"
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
                className="flex h-8 w-full rounded-lg border border-input bg-transparent px-2 text-sm"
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
                className="h-8"
                onChange={(event) =>
                  onChange(character.id, {
                    voiceDescription: event.target.value,
                  })
                }
              />
            </label>
          </div>

          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_6rem]">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted-foreground">
                How they look
              </span>
              <Textarea
                value={character.description}
                maxLength={lookMax}
                className="min-h-20 py-1.5 text-sm"
                rows={3}
                onChange={(event) =>
                  onChange(character.id, {
                    description: event.target.value.slice(0, lookMax),
                    status:
                      character.status === "accepted"
                        ? "draft"
                        : character.status,
                  })
                }
              />
              <p className="flex justify-between gap-2 text-[11px] text-muted-foreground">
                <span>
                  {lookWarn
                    ? `Anything V5 works best under ~${ANYTHING_V5_LOOK_WARN_CHARS} chars — longer may blur details.`
                    : kind === "npc"
                      ? "Face / body / hair. Clothes go below."
                      : "Face / body / hair. Skip clothes — gray base is generated."}
                </span>
                <span className="shrink-0 tabular-nums">
                  {character.description.length}/{lookMax}
                </span>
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
                  onClick={() => referenceFileRef.current?.click()}
                  className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-lg border border-dashed border-border bg-muted/40 text-muted-foreground transition-colors hover:border-primary/40 hover:bg-muted/70"
                >
                  <span className="flex flex-col items-center gap-1 px-1 text-center text-[10px] leading-tight">
                    <ImagePlus className="size-4" />
                    Optional
                  </span>
                </button>
              )}
              <input
                ref={referenceFileRef}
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
                    onClick={() => referenceFileRef.current?.click()}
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
              ) : (
                <p className="text-[10px] leading-tight text-muted-foreground">
                  Seed for generate
                </p>
              )}
            </div>
          </div>

          {kind === "npc" ? (
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted-foreground">
                Outfit
              </span>
              <Textarea
                value={character.outfitDescription}
                maxLength={lookMax}
                className="min-h-16 py-1.5 text-sm"
                rows={2}
                onChange={(event) =>
                  onChange(character.id, {
                    outfitDescription: event.target.value.slice(0, lookMax),
                    status:
                      character.status === "accepted"
                        ? "draft"
                        : character.status,
                  })
                }
              />
              <p className="flex justify-between gap-2 text-[11px] text-muted-foreground">
                <span>
                  {outfitWarn
                    ? `Anything V5 works best under ~${ANYTHING_V5_LOOK_WARN_CHARS} chars.`
                    : "Their only clothes — generated with the turnaround."}
                </span>
                <span className="shrink-0 tabular-nums">
                  {character.outfitDescription.length}/{lookMax}
                </span>
              </p>
            </label>
          ) : null}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-muted-foreground">
              Turnaround
            </p>
            {(character.viewTakes ?? []).length > 1 ? (
              <VersionPager
                index={Math.max(
                  0,
                  takeIndex(
                    character.viewTakes ?? [],
                    character.selectedViewTakeId
                  )
                )}
                count={(character.viewTakes ?? []).length}
                onPrev={() => browseBase(-1)}
                onNext={() => browseBase(1)}
              />
            ) : null}
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            {(["front", "side", "back"] as const).map((view) => (
              <CharacterViewSlot
                key={view}
                src={views[view]}
                label={VIEW_LABEL[view]}
                fileName={`${character.name || "character"}-${view}.png`}
                loading={busyViews.includes(view)}
                disabled={character.status === "generating"}
                onUpload={(file) => handleViewUpload(view, file)}
                onClear={() => clearView(view)}
                onGenerate={
                  canGenerate
                    ? () => runGenerate(Math.max(1, attempt), [view])
                    : undefined
                }
              />
            ))}
          </div>
          <GeneratedWith
            model={takeModel(character.viewTakes, character.selectedViewTakeId)}
          />
        </div>
      </div>

      <div className="mt-4 space-y-2 border-t border-border/70 pt-3">
        <div className="flex flex-wrap items-center gap-2">
          {character.status === "generating" || busyViews.length > 0 ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={stopCharacterGenerate}
            >
              <Square />
              Stop
            </Button>
          ) : (
            <>
              {missing.length > 0 ? (
                <Button
                  type="button"
                  size="sm"
                  disabled={!canGenerate}
                  onClick={() => runGenerate(1, missing)}
                >
                  Generate missing ({missing.length})
                </Button>
              ) : null}
              <Button
                type="button"
                size="sm"
                variant={missing.length > 0 ? "outline" : "default"}
                disabled={!canGenerate}
                onClick={() =>
                  runGenerate(missing.length === 0 ? attempt + 1 : 1, [
                    "front",
                    "side",
                    "back",
                  ])
                }
              >
                <RotateCcw />
                {complete ? "Regenerate all" : "Generate all"}
              </Button>
              {complete ? (
                <Button type="button" size="sm" onClick={acceptBase}>
                  <Check />
                  Accept
                </Button>
              ) : null}
            </>
          )}
        </div>

        <div className="space-y-1">
          <ModelSelect
            label="Character model"
            value={imageModel}
            onPick={(next) => {
              setImageModel(next);
              setImageModelPref(next);
            }}
          />
          <ModelSelect
            label="Costume model"
            value={costumeImageModel}
            onPick={(next) => {
              setCostumeImageModel(next);
              setCostumeImageModelPref(next);
            }}
          />
          <p className="text-[11px] text-muted-foreground">
            Kontext is only recommended for costumes.
          </p>
        </div>

        {error ? <p className="text-sm text-destructive">{error}</p> : null}
      </div>
    </article>
  );
}
