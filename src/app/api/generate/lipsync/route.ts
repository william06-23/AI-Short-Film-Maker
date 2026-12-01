import { execFile } from "node:child_process";
import { mkdtemp, readFile, realpath, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";

import { NextResponse } from "next/server";

import { requireCallerGate } from "@/lib/api-auth";
import {
  assertDataUriOrEmpty,
  MAX_MEDIA_JSON_BODY_BYTES,
  rateLimit,
  readJsonBody,
} from "@/lib/api-guard";

const execFileAsync = promisify(execFile);

type Body = {
  sourceImageUrl?: string | null;
  audioUrl?: string | null;
  fallbackMediaUrl?: string | null;
};

async function dataUriToFile(url: string, dest: string): Promise<void> {
  const comma = url.indexOf(",");
  if (comma < 0) throw new Error("Invalid data URI");
  const meta = url.slice(5, comma);
  const payload = url.slice(comma + 1);
  const buf = meta.includes("base64")
    ? Buffer.from(payload, "base64")
    : Buffer.from(decodeURIComponent(payload), "utf8");
  if (buf.byteLength > 40 * 1024 * 1024) {
    throw new Error("Media file too large");
  }
  await writeFile(dest, buf);
}

async function readVideoUnderDir(
  videoPath: string,
  resultDir: string
): Promise<Buffer> {
  const root = await realpath(resultDir);
  const resolved = await realpath(resolve(videoPath));
  if (resolved !== root && !resolved.startsWith(`${root}/`)) {
    throw new Error("SadTalker output path rejected");
  }
  if (!resolved.toLowerCase().endsWith(".mp4")) {
    throw new Error("SadTalker output must be mp4");
  }
  return readFile(resolved);
}

export async function POST(request: Request) {
  try {
    const gate = await requireCallerGate(request);
    if (!gate.ok) return gate.response;

    // SadTalker can run ~280s — keep per-caller and global caps tight.
    const limited = rateLimit(gate.rateKey, "lipsync", 2);
    if (limited) return limited;
    const globalLimited = rateLimit(
      "all",
      "lipsync-global",
      4,
      60_000,
      "Lipsync is busy. Wait a minute and try again."
    );
    if (globalLimited) return globalLimited;

    const json = await readJsonBody<Body>(
      request,
      MAX_MEDIA_JSON_BODY_BYTES
    );
    if (!json.ok) return json.response;
    const body = json.body;
    const sourceImageUrl = assertDataUriOrEmpty(
      body.sourceImageUrl,
      "sourceImageUrl"
    );
    const audioUrl = assertDataUriOrEmpty(body.audioUrl, "audioUrl");
    const fallbackMediaUrl = assertDataUriOrEmpty(
      body.fallbackMediaUrl,
      "fallbackMediaUrl"
    );

    if (!audioUrl) {
      return NextResponse.json({ error: "audioUrl is required" }, { status: 400 });
    }
    if (!sourceImageUrl) {
      return NextResponse.json(
        {
          error: "sourceImageUrl is required for SadTalker",
          fallbackMediaUrl: fallbackMediaUrl ?? null,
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
          lipsyncedMediaUrl: fallbackMediaUrl ?? sourceImageUrl,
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

    await dataUriToFile(sourceImageUrl, sourcePath);
    await dataUriToFile(audioUrl, audioPath);

    const script = join(process.cwd(), "scripts", "sadtalker_infer.py");
    const python = process.env.SADTALKER_PYTHON?.trim() || "python3";
    // Minimal env only — never inherit host secrets into the child process.
    const childEnv: Record<string, string | undefined> = {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      LANG: process.env.LANG,
      LC_ALL: process.env.LC_ALL,
      PYTHONPATH: process.env.PYTHONPATH,
      VIRTUAL_ENV: process.env.VIRTUAL_ENV,
      SADTALKER_ROOT: root,
    };
    const { stdout } = await execFileAsync(
      python,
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
        env: childEnv as NodeJS.ProcessEnv,
        maxBuffer: 20 * 1024 * 1024,
        timeout: 280_000,
      }
    );

    const parsed = JSON.parse(stdout.trim()) as { video_path?: string };
    if (!parsed.video_path) {
      throw new Error("SadTalker wrapper returned no video_path");
    }

    const bytes = await readVideoUnderDir(parsed.video_path, resultDir);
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
