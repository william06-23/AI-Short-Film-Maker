/** Browser-side credentials — session only, never committed. */

const FAL_KEY_STORAGE = "shortstage.falKey";
const PASSWORD_STORAGE = "shortstage.accessPassword";
const AUTH_EVENT = "shortstage-auth";

export type AccessNotice = { ok: boolean; message?: string };

function notifyAuthChange(detail?: AccessNotice) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(AUTH_EVENT, { detail }));
}

export function publishAccessNotice(detail: AccessNotice) {
  notifyAuthChange(detail);
}

export function accessErrorMessage(code: string | undefined, fallback: string): string {
  if (code === "unauthorized") {
    return hasGenerateAccess()
      ? "That access password was not accepted."
      : "Unlock generate (top right): access password or your own fal key.";
  }
  if (code === "invalid_byok") return "That fal API key does not look valid.";
  if (code === "missing_fal_key") {
    return "No host fal key is set on this computer. Paste your own fal key.";
  }
  return fallback;
}

export function hasGenerateAccess(): boolean {
  return Boolean(getAccessPassword() || getVisitorFalKey());
}

export function subscribeGenerateAccess(
  onChange: (detail?: AccessNotice) => void
): () => void {
  if (typeof window === "undefined") return () => undefined;
  const handler = (event: Event) => {
    onChange((event as CustomEvent<AccessNotice | undefined>).detail);
  };
  window.addEventListener(AUTH_EVENT, handler);
  return () => window.removeEventListener(AUTH_EVENT, handler);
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

export async function confirmGenerateAccess(
  password: string,
  falKey: string
): Promise<{ ok: true } | { ok: false; message: string }> {
  const headers = new Headers();
  if (falKey.trim()) headers.set("x-fal-key", falKey.trim());
  if (password.trim()) headers.set("x-shortstage-password", password.trim());
  try {
    const res = await fetch("/api/auth/check", { method: "POST", headers });
    const data = (await res.json()) as { ok?: boolean; message?: string };
    if (res.ok && data.ok) return { ok: true };
    return {
      ok: false,
      message: data.message || "Could not confirm access.",
    };
  } catch {
    return { ok: false, message: "Could not confirm access." };
  }
}

export function falFetchInit(init: RequestInit = {}): RequestInit {
  const headers = new Headers(init.headers);
  const key = getVisitorFalKey();
  const password = getAccessPassword();
  if (key) headers.set("x-fal-key", key);
  if (password) headers.set("x-shortstage-password", password);
  return { ...init, headers };
}
