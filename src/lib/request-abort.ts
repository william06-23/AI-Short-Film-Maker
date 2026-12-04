import "server-only";

import { AsyncLocalStorage } from "node:async_hooks";

const requestAbort = new AsyncLocalStorage<AbortSignal>();

/** Tie later model calls in this request to the caller's cancel signal. */
export function bindRequestAbort(signal: AbortSignal) {
  requestAbort.enterWith(signal);
}

export function currentAbortSignal(): AbortSignal | undefined {
  return requestAbort.getStore();
}

export function isAbortError(error: unknown): boolean {
  return (
    (error instanceof Error && error.name === "AbortError") ||
    (typeof DOMException !== "undefined" &&
      error instanceof DOMException &&
      error.name === "AbortError")
  );
}
