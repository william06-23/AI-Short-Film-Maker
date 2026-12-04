import "server-only";

let queue: Promise<unknown> = Promise.resolve();

/** One local GPU image job at a time so the two checkpoints do not load together. */
export function enqueueLocalGpu<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}
