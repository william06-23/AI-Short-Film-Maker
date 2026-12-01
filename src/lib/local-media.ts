/** Browser-only IndexedDB media + project persistence for Shortstage. */

const DB_NAME = "shortstage-local";
const DB_VERSION = 1;
const MEDIA_STORE = "media";
const PROJECT_STORE = "project";
const PROJECT_KEY = "current";

export const LOCAL_MEDIA_PREFIX = "local-media:";

export type StoredMedia = {
  id: string;
  blob: Blob;
  mimeType: string;
  createdAt: number;
};

export type PersistedProject = {
  activeStep: string;
  testMode: boolean;
  characters: unknown;
  scenes: unknown;
  clipsByScene: unknown;
  script: unknown;
  updatedAt: number;
};

const objectUrlCache = new Map<string, string>();

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(MEDIA_STORE)) {
        db.createObjectStore(MEDIA_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(PROJECT_STORE)) {
        db.createObjectStore(PROJECT_STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB open failed"));
  });
}

function idbReq<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("IndexedDB request failed"));
  });
}

export function isLocalMediaRef(value: string | null | undefined): boolean {
  return Boolean(value?.startsWith(LOCAL_MEDIA_PREFIX));
}

export function localMediaId(ref: string): string {
  return ref.slice(LOCAL_MEDIA_PREFIX.length);
}

async function putMedia(record: StoredMedia): Promise<string> {
  const db = await openDb();
  await idbReq(
    db
      .transaction(MEDIA_STORE, "readwrite")
      .objectStore(MEDIA_STORE)
      .put(record)
  );
  db.close();
  return `${LOCAL_MEDIA_PREFIX}${record.id}`;
}

export async function getStoredMedia(
  ref: string
): Promise<StoredMedia | null> {
  if (!isLocalMediaRef(ref)) return null;
  const db = await openDb();
  const row = await idbReq<StoredMedia | undefined>(
    db
      .transaction(MEDIA_STORE, "readonly")
      .objectStore(MEDIA_STORE)
      .get(localMediaId(ref))
  );
  db.close();
  return row ?? null;
}

/** Turn a remote/data URL into a durable local-media: ref in IndexedDB. */
export async function stashMedia(source: string): Promise<string> {
  if (!source) return source;
  if (isLocalMediaRef(source)) return source;

  let blob: Blob;
  if (source.startsWith("data:")) {
    const res = await fetch(source);
    blob = await res.blob();
  } else if (source.startsWith("blob:")) {
    const res = await fetch(source);
    blob = await res.blob();
  } else if (source.startsWith("https://") || source.startsWith("http://")) {
    // Prefer same-origin proxy so CORS and allowlisting stay server-side.
    const { falFetchInit } = await import("@/lib/fal-client");
    const proxied = await fetch(
      "/api/media/localize",
      falFetchInit({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: source }),
      })
    );
    if (!proxied.ok) {
      // Fall back to direct fetch when proxy rejects non-fal hosts unused in-app.
      const direct = await fetch(source);
      if (!direct.ok) {
        throw new Error("Could not download media for local storage");
      }
      blob = await direct.blob();
    } else {
      const data = (await proxied.json()) as { dataUrl?: string };
      if (!data.dataUrl) throw new Error("Localize returned no data");
      const res = await fetch(data.dataUrl);
      blob = await res.blob();
    }
  } else {
    return source;
  }

  const id = crypto.randomUUID();
  const ref = await putMedia({
    id,
    blob,
    mimeType: blob.type || "application/octet-stream",
    createdAt: Date.now(),
  });
  return ref;
}

export async function stashMaybe(
  source: string | null | undefined
): Promise<string | null> {
  if (!source) return null;
  return stashMedia(source);
}

/** Resolve a local-media: (or passthrough) ref to a displayable URL. */
export async function resolveMediaUrl(
  ref: string | null | undefined
): Promise<string | null> {
  if (!ref) return null;
  if (!isLocalMediaRef(ref)) return ref;

  const cached = objectUrlCache.get(ref);
  if (cached) return cached;

  const stored = await getStoredMedia(ref);
  if (!stored) return null;
  const url = URL.createObjectURL(stored.blob);
  objectUrlCache.set(ref, url);
  return url;
}

/** Convert local-media:/data:/https into a data URI for generate APIs. */
export async function mediaToDataUri(ref: string): Promise<string> {
  if (ref.startsWith("data:")) return ref;

  let blob: Blob;
  if (isLocalMediaRef(ref)) {
    const stored = await getStoredMedia(ref);
    if (!stored) throw new Error("Local media missing");
    blob = stored.blob;
  } else if (ref.startsWith("blob:")) {
    blob = await (await fetch(ref)).blob();
  } else if (ref.startsWith("https://") || ref.startsWith("http://")) {
    const localized = await stashMedia(ref);
    return mediaToDataUri(localized);
  } else {
    throw new Error("Unsupported media for upload");
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Failed to read media"));
    };
    reader.onerror = () => reject(reader.error ?? new Error("FileReader failed"));
    reader.readAsDataURL(blob);
  });
}

export async function mediaToDataUriOrNull(
  ref: string | null | undefined
): Promise<string | null> {
  if (!ref) return null;
  return mediaToDataUri(ref);
}

export async function saveProject(project: PersistedProject): Promise<void> {
  const db = await openDb();
  await idbReq(
    db.transaction(PROJECT_STORE, "readwrite").objectStore(PROJECT_STORE).put({
      id: PROJECT_KEY,
      ...project,
    })
  );
  db.close();
}

export async function loadProject(): Promise<PersistedProject | null> {
  const db = await openDb();
  const row = await idbReq<
    (PersistedProject & { id: string }) | undefined
  >(
    db
      .transaction(PROJECT_STORE, "readonly")
      .objectStore(PROJECT_STORE)
      .get(PROJECT_KEY)
  );
  db.close();
  if (!row) return null;
  const { id: _id, ...project } = row;
  return project;
}

export async function clearProject(): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([PROJECT_STORE, MEDIA_STORE], "readwrite");
  tx.objectStore(PROJECT_STORE).clear();
  tx.objectStore(MEDIA_STORE).clear();
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("clear failed"));
  });
  db.close();
  for (const url of objectUrlCache.values()) URL.revokeObjectURL(url);
  objectUrlCache.clear();
}
