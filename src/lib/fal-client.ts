/** Browser-side credentials — session only, never committed. */

const FAL_KEY_STORAGE = "shortstage.falKey";

export function getVisitorFalKey(): string {
  if (typeof window === "undefined") return "";
  try {
    return sessionStorage.getItem(FAL_KEY_STORAGE)?.trim() ?? "";
  } catch {
    return "";
  }
}

export function setVisitorFalKey(value: string) {
  if (typeof window === "undefined") return;
  try {
    const trimmed = value.trim();
    if (!trimmed) sessionStorage.removeItem(FAL_KEY_STORAGE);
    else sessionStorage.setItem(FAL_KEY_STORAGE, trimmed);
  } catch {
    // ignore
  }
}

export function falFetchInit(init: RequestInit = {}): RequestInit {
  const headers = new Headers(init.headers);
  const key = getVisitorFalKey();
  if (key) headers.set("x-fal-key", key);
  return { ...init, headers };
}
