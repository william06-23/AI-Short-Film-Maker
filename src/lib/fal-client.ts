/** Browser-side credentials — session only, never committed. */

const FAL_KEY_STORAGE = "shortstage.falKey";
const PASSWORD_STORAGE = "shortstage.accessPassword";
const AUTH_EVENT = "shortstage-auth";

function notifyAuthChange() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(AUTH_EVENT));
}

export function hasGenerateAccess(): boolean {
  return Boolean(getAccessPassword() || getVisitorFalKey());
}

export function subscribeGenerateAccess(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  window.addEventListener(AUTH_EVENT, onChange);
  return () => window.removeEventListener(AUTH_EVENT, onChange);
}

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
  notifyAuthChange();
}

export function getAccessPassword(): string {
  if (typeof window === "undefined") return "";
  try {
    return sessionStorage.getItem(PASSWORD_STORAGE)?.trim() ?? "";
  } catch {
    return "";
  }
}

export function setAccessPassword(value: string) {
  if (typeof window === "undefined") return;
  try {
    const trimmed = value.trim();
    if (!trimmed) sessionStorage.removeItem(PASSWORD_STORAGE);
    else sessionStorage.setItem(PASSWORD_STORAGE, trimmed);
  } catch {
    // ignore
  }
  notifyAuthChange();
}

export function falFetchInit(init: RequestInit = {}): RequestInit {
  const headers = new Headers(init.headers);
  const key = getVisitorFalKey();
  const password = getAccessPassword();
  if (key) headers.set("x-fal-key", key);
  if (password) headers.set("x-shortstage-password", password);
  return { ...init, headers };
}
