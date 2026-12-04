export type GenerationTake<T> = {
  id: string;
  createdAt: number;
  value: T;
  /** Image model id that produced this take, when it was generated. */
  model?: string;
};

export function createTake<T>(value: T): GenerationTake<T> {
  return {
    id: crypto.randomUUID(),
    createdAt: Date.now(),
    value,
  };
}

export function appendTake<T>(
  takes: GenerationTake<T>[],
  value: T,
  model?: string
): { takes: GenerationTake<T>[]; selectedId: string; value: T } {
  const take = createTake(value);
  if (model) take.model = model;
  return {
    takes: [...takes, take],
    selectedId: take.id,
    value,
  };
}

export function takeIndex<T>(
  takes: GenerationTake<T>[],
  selectedId: string | null | undefined
): number {
  if (!takes.length) return -1;
  const index = takes.findIndex((take) => take.id === selectedId);
  return index >= 0 ? index : takes.length - 1;
}

export function selectedTakeValue<T>(
  takes: GenerationTake<T>[] | undefined,
  selectedId: string | null | undefined,
  fallback: T | null = null
): T | null {
  if (!takes?.length) return fallback;
  const index = takeIndex(takes, selectedId);
  return takes[index]?.value ?? fallback;
}

export function shiftSelectedTakeId<T>(
  takes: GenerationTake<T>[],
  selectedId: string | null | undefined,
  delta: -1 | 1
): string | null {
  if (!takes.length) return null;
  const index = takeIndex(takes, selectedId);
  const next = Math.min(takes.length - 1, Math.max(0, index + delta));
  return takes[next]?.id ?? null;
}
