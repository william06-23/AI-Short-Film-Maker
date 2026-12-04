import "server-only";

import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { execFileAbortable, throwIfAborted } from "@/lib/exec-abort";
import { enqueueLocalGpu } from "@/lib/local-gpu-queue";
import type { LocalViewId } from "@/lib/anything-v5-local";
import { NOOBAI_XL } from "@/lib/noobai-xl";
import { currentAbortSignal, isAbortError } from "@/lib/request-abort";

export type NoobaiViewRequest = {
  id: LocalViewId;
  prompt: string;
  seed: number;
};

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
  throw new Error("NoobAI XL returned no result");
}

async function runJob(
  views: NoobaiViewRequest[]
): Promise<Partial<Record<LocalViewId, string>>> {
  const python =
    process.env.NOOBAI_XL_PYTHON?.trim() ||
    process.env.ANYTHING_V5_PYTHON?.trim();
  const checkpoint = process.env.NOOBAI_XL_CHECKPOINT?.trim();
  if (!python || !checkpoint) {
    throw new Error(
      "Local NoobAI XL is not configured. Set NOOBAI_XL_CHECKPOINT and ANYTHING_V5_PYTHON (or NOOBAI_XL_PYTHON)."
    );
  }

  const work = await mkdtemp(join(tmpdir(), "noobai-xl-"));
  try {
    const jobPath = join(work, "job.json");
    const outDir = join(work, "out");
    await writeFile(
      jobPath,
      JSON.stringify({
        predictionType: NOOBAI_XL.predictionType,
        rescaleBetasZeroSnr: NOOBAI_XL.rescaleBetasZeroSnr,
        scheduler: NOOBAI_XL.scheduler,
        width: NOOBAI_XL.width,
        height: NOOBAI_XL.height,
        steps: NOOBAI_XL.steps,
        guidance: NOOBAI_XL.guidanceScale,
        negative: NOOBAI_XL.negativePrompt,
        views: views.map((view) => ({
          id: view.id,
          prompt: view.prompt,
          seed: view.seed,
        })),
      })
    );

    const script = join(process.cwd(), "scripts", "noobai_xl_infer.py");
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
      NOOBAI_XL_CHECKPOINT: checkpoint,
      PYTHONUNBUFFERED: "1",
      HF_HUB_DISABLE_SYMLINKS_WARNING: "1",
      PYTORCH_CUDA_ALLOC_CONF: "expandable_segments:True",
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
          timeout: 1_500_000,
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
        failed.stderr?.trim().split(/\r?\n/).slice(-6).join(" ") ||
        failed.message;
      throw new Error(detail || "NoobAI XL failed");
    }

    const parsed = parseResult(stdout);
    if (!parsed.ok) {
      throw new Error(parsed.error || "NoobAI XL failed");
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

export function generateNoobaiXlLocal(
  views: NoobaiViewRequest[]
): Promise<Partial<Record<LocalViewId, string>>> {
  return enqueueLocalGpu(() => {
    throwIfAborted(currentAbortSignal());
    return runJob(views);
  });
}
