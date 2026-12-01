import { execFile } from "node:child_process";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

import { NextResponse } from "next/server";

const execFileAsync = promisify(execFile);

type Body = {
  sourceImageUrl?: string | null;
  audioUrl?: string | null;
  /** Optional original clip — kept when SadTalker is unavailable. */
  fallbackMediaUrl?: string | null;
};

async function fetchToFile(url: string, dest: string): Promise<void> {
  if (url.startsWith("data:")) {
    const comma = url.indexOf(",");
    const meta = url.slice(5, comma);
    const payload = url.slice(comma + 1);
    const buf = meta.includes("base64")
      ? Buffer.from(payload, "base64")
      : Buffer.from(decodeURIComponent(payload), "utf8");
    await writeFile(dest, buf);
    return;
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("Invalid media URL");
  }
  if (parsed.protocol !== "https:") {
    throw new Error("Only https media URLs are allowed");
  }
  const host = parsed.hostname.toLowerCase();
  const allowed =
    host === "fal.media" ||
    host.endsWith(".fal.media") ||
    host.endsWith(".fal.ai") ||
    host === "v3.fal.media";
  if (!allowed) {
    throw new Error("Media host is not allowed");
  }

  const res = await fetch(parsed.toString(), {
    redirect: "error",
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) {
    throw new Error(`Failed to download media (${res.status})`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.byteLength > 40 * 1024 * 1024) {
    throw new Error("Media file too large");
  }
  await writeFile(dest, buf);
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Body;
    const sourceImageUrl = body.sourceImageUrl?.trim() || null;
    const audioUrl = body.audioUrl?.trim() || null;

    if (!audioUrl) {
      return NextResponse.json({ error: "audioUrl is required" }, { status: 400 });
    }
    if (!sourceImageUrl) {
      return NextResponse.json(
        {
          error: "sourceImageUrl is required for SadTalker",
          fallbackMediaUrl: body.fallbackMediaUrl ?? null,
        },
        { status: 400 }
      );
    }

    const root = process.env.SADTALKER_ROOT?.trim();
    if (!root) {
      return NextResponse.json(
        {
          error: "sadtalker_not_configured",
          message:
            "SadTalker is a local tool. Set SADTALKER_ROOT to a checkout of https://github.com/OpenTalker/SadTalker (with checkpoints). Returning audio only; original clip kept.",
          lipsyncedMediaUrl: body.fallbackMediaUrl ?? sourceImageUrl,
          provider: "sadtalker-local",
          configured: false,
        },
        { status: 200 }
      );
    }

    const work = await mkdtemp(join(tmpdir(), "sadtalker-"));
    const sourcePath = join(work, "source.png");
    const audioPath = join(work, "driven.mp3");
    const resultDir = join(work, "out");

    await fetchToFile(sourceImageUrl, sourcePath);
    await fetchToFile(audioUrl, audioPath);

    const script = join(process.cwd(), "scripts", "sadtalker_infer.py");
    const { stdout } = await execFileAsync(
      process.env.SADTALKER_PYTHON?.trim() || "python3",
      [
        script,
        "--source_image",
        sourcePath,
        "--driven_audio",
        audioPath,
        "--result_dir",
        resultDir,
      ],
      {
        env: { ...process.env, SADTALKER_ROOT: root },
        maxBuffer: 20 * 1024 * 1024,
        timeout: 280_000,
      }
    );

    const parsed = JSON.parse(stdout.trim()) as { video_path?: string };
    if (!parsed.video_path) {
      throw new Error("SadTalker wrapper returned no video_path");
    }

    const bytes = await readFile(parsed.video_path);
    const lipsyncedMediaUrl = `data:video/mp4;base64,${bytes.toString("base64")}`;

    return NextResponse.json({
      provider: "sadtalker-local",
      configured: true,
      lipsyncedMediaUrl,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Lipsync failed";
    console.error("[generate/lipsync]", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
