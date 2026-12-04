import "server-only";

import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileAbortable, throwIfAborted } from "@/lib/exec-abort";
import { enqueueLocalGpu } from "@/lib/local-gpu-queue";
import { currentAbortSignal, isAbortError } from "@/lib/request-abort";

export type LocalViewId = "front" | "side" | "back";

export type LocalViewRequest = {
  id: LocalViewId;
  prompt: string;
  seed: number;
  /** Inline data URI, or the id of an earlier view in this same job. */
  reference?: string | LocalViewId | null;
  scale?: number;
};

type JobReference = { view: LocalViewId } | { file: string } | null;

type JobView = {
  id: LocalViewId;
  prompt: string;
  seed: number;
  reference: JobReference;
  scale: number;
};

function extensionFor(dataUri: string): string {
  const mime = /^data:([^;,]+)/.exec(dataUri)?.[1] ?? "";
  if (mime.includes("jpeg") || mime.includes("jpg")) return "jpg";
  if (mime.includes("webp")) return "webp";
  return "png";
}

async function writeDataUri(dataUri: string, dest: string): Promise<void> {
  const comma = dataUri.indexOf(",");
  if (comma < 0 || !dataUri.startsWith("data:")) {
    throw new Error("Reference image must be an inline data URI");
  }
  const meta = dataUri.slice(5, comma);
  const payload = dataUri.slice(comma + 1);
  const bytes = meta.includes("base64")
    ? Buffer.from(payload, "base64")
    : Buffer.from(decodeURIComponent(payload), "utf8");
  if (bytes.byteLength > 12 * 1024 * 1024) {
    throw new Error("Reference image is too large");
  }
  await writeFile(dest, bytes);
}

function isViewId(value: string): value is LocalViewId {
  return value === "front" || value === "side" || value === "back";
}

function parseResult(stdout: string): { ok?: boolean; error?: string } {
  const lines = stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i];
    if (!line?.startsWith("{")) continue;
    return JSON.parse(line) as { ok?: boolean; error?: string };
  }
  throw new Error("Local Anything V5 returned no result");
}

async function runJob(
  views: LocalViewRequest[]
): Promise<Partial<Record<LocalViewId, string>>> {
  const python = process.env.ANYTHING_V5_PYTHON?.trim();
  const checkpoint = process.env.ANYTHING_V5_CHECKPOINT?.trim();
  const ipAdapter = process.env.ANYTHING_V5_IP_ADAPTER?.trim() ?? "";
  if (!python || !checkpoint) {
    throw new Error(
      "Local Anything V5 is not configured. Set ANYTHING_V5_PYTHON and ANYTHING_V5_CHECKPOINT in .env.local."
    );
  }

  const work = await mkdtemp(join(tmpdir(), "anything-v5-"));
  try {
    const files = new Map<string, string>();
    const jobViews: JobView[] = [];

    for (const view of views) {
      let reference: JobReference = null;
      const raw = view.reference;
      if (typeof raw === "string" && raw.startsWith("data:")) {
        let file = files.get(raw);
        if (!file) {
          file = join(work, `ref-${files.size}.${extensionFor(raw)}`);
          await writeDataUri(raw, file);
          files.set(raw, file);
        }
        reference = { file };
      } else if (typeof raw === "string" && isViewId(raw)) {
        reference = { view: raw };
      }

      jobViews.push({
        id: view.id,
        prompt: view.prompt,
        seed: view.seed,
        reference,
        scale: view.scale ?? 0.75,
      });
    }

    const jobPath = join(work, "job.json");
    const outDir = join(work, "out");
    await writeFile(
      jobPath,
      JSON.stringify({
        width: 512,
        height: 768,
        steps: 28,
        guidance: 7,
        clipSkip: 2,
        views: jobViews,
      })
    );

    const script = join(process.cwd(), "scripts", "anything_v5_infer.py");
    const childEnv = {
      PATH: process.env.PATH,
      SYSTEMROOT: process.env.SYSTEMROOT,
      WINDIR: process.env.WINDIR,
      TEMP: process.env.TEMP,
      TMP: process.env.TMP,
      HOME: process.env.HOME || process.env.USERPROFILE,
      USERPROFILE: process.env.USERPROFILE,
      LOCALAPPDATA: process.env.LOCALAPPDATA,
      APPDATA: process.env.APPDATA,
      PROGRAMDATA: process.env.PROGRAMDATA,
      ANYTHING_V5_CHECKPOINT: checkpoint,
      ANYTHING_V5_IP_ADAPTER: ipAdapter,
      PYTHONUNBUFFERED: "1",
      HF_HUB_DISABLE_SYMLINKS_WARNING: "1",
    };

    const signal = currentAbortSignal();
    throwIfAborted(signal);
    let stdout = "";
    try {
      const result = await execFileAbortable(
        python,
        [script, "--job", jobPath, "--out-dir", outDir],
        {
          env: childEnv as unknown as NodeJS.ProcessEnv,
          maxBuffer: 20 * 1024 * 1024,
          timeout: 240_000,
        },
        signal
      );
      stdout = result.stdout;
    } catch (error) {
      if (isAbortError(error)) throw error;
      const failed = error as Error & { stdout?: string; stderr?: string };
      stdout = failed.stdout ?? "";
      const parsed = stdout.trim() ? parseResult(stdout) : null;
      const detail =
        parsed?.error ||
        failed.stderr?.trim().split(/\r?\n/).slice(-4).join(" ") ||
        failed.message;
      throw new Error(detail || "Local Anything V5 failed");
    }

    const parsed = parseResult(stdout);
    if (!parsed.ok) {
      throw new Error(parsed.error || "Local Anything V5 failed");
    }

    const images: Partial<Record<LocalViewId, string>> = {};
    for (const view of views) {
      const bytes = await readFile(join(outDir, `${view.id}.png`));
      images[view.id] = `data:image/png;base64,${bytes.toString("base64")}`;
    }
    return images;
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

/** One GPU job at a time. Loads the checkpoint once per request. */
export function generateAnythingV5Local(
  views: LocalViewRequest[]
): Promise<Partial<Record<LocalViewId, string>>> {
  return enqueueLocalGpu(() => {
    throwIfAborted(currentAbortSignal());
    return runJob(views);
  });
}
