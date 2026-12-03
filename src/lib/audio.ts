import type { DialogueLine, FilmScript, SceneClip } from "@/lib/types";
import { falFetchInit } from "@/lib/fal-client";
import { readResponseJson } from "@/lib/fetch-json";
import {
  mediaToDataUri,
  mediaToDataUriOrNull,
  stashMedia,
  stashMaybe,
} from "@/lib/local-media";
import { isTestModeEnabled, generationDelay } from "@/lib/test-mode";

export function createEmptyScript(): FilmScript {
  return {
    lines: [],
    backgroundMusicName: null,
    backgroundMusicDataUrl: null,
    backgroundMusicVolume: 0.4,
    hasGenerated: false,
  };
}

export function createDialogueLine(
  sceneId = "",
  clipId: string | null = null
): DialogueLine {
  return {
    id: crypto.randomUUID(),
    sceneId,
    clipId,
    text: "",
    speakerCharacterId: null,
    lipsyncedMediaUrl: null,
    audioUrl: null,
    takes: [],
    selectedTakeId: null,
    status: "draft",
    pitch: 1,
    volume: 1,
  };
}

/** Tiny silent-ish WAV so the review UI can play something. */
export function createSampleAudioDataUrl(seed: string): string {
  const sampleRate = 8000;
  const durationSec = 0.45;
  const numSamples = Math.floor(sampleRate * durationSec);
  const freq = 220 + (seed.length % 12) * 20;
  const dataSize = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  function writeString(offset: number, value: string) {
    for (let i = 0; i < value.length; i += 1) {
      view.setUint8(offset + i, value.charCodeAt(i));
    }
  }

  writeString(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, "data");
  view.setUint32(40, dataSize, true);

  for (let i = 0; i < numSamples; i += 1) {
    const t = i / sampleRate;
    const sample = Math.sin(2 * Math.PI * freq * t) * Math.exp(-t * 4) * 0.25;
    view.setInt16(44 + i * 2, sample * 0x7fff, true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `data:audio/wav;base64,${btoa(binary)}`;
}

export type LipsyncResult = {
  lipsyncedMediaUrl: string;
  audioUrl: string;
};

async function sampleLipsync(
  line: DialogueLine,
  originalMediaUrl: string,
  voiceDescription: string
): Promise<LipsyncResult> {
  await generationDelay(800);
  let lipsyncedMediaUrl = originalMediaUrl;
  if (originalMediaUrl.startsWith("data:image/svg+xml")) {
    const decoded = decodeURIComponent(
      originalMediaUrl.replace("data:image/svg+xml;charset=utf-8,", "")
    );
    const voice = (voiceDescription || "default voice").slice(0, 28);
    const stamped = decoded.replace(
      "</svg>",
      `<rect x="24" y="292" width="260" height="40" rx="8" fill="hsl(210 70% 40%)"/><text x="36" y="318" font-family="ui-sans-serif,system-ui,sans-serif" font-size="13" fill="white">Lipsync · ${voice.replaceAll("<", "")}</text></svg>`
    );
    lipsyncedMediaUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(stamped)}`;
  }

  return {
    lipsyncedMediaUrl,
    audioUrl: createSampleAudioDataUrl(
      `${line.id}:${line.text}:${voiceDescription}`
    ),
  };
}

/**
 * ElevenLabs v4 TTS + local SadTalker lipsync.
 * Original clip media stays untouched; lipsync writes a separate URL.
 */
export async function runLipsyncAndAudio(
  line: DialogueLine,
  originalMediaUrl: string | null,
  voiceDescription: string,
  sourceImageUrl: string | null = null
): Promise<LipsyncResult> {
  if (!originalMediaUrl && !sourceImageUrl) {
    throw new Error("No original clip or face image to lipsync");
  }

  if (isTestModeEnabled()) {
    return sampleLipsync(
      line,
      originalMediaUrl ?? sourceImageUrl!,
      voiceDescription
    );
  }

  let audioUrl: string;
  try {
    const ttsRes = await fetch(
      "/api/generate/tts",
      falFetchInit({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: line.text,
          voiceDescription,
        }),
      })
    );
    const ttsData = await readResponseJson<{
      audioUrl?: string;
      error?: string;
      message?: string;
    }>(ttsRes);
    if (!ttsRes.ok || !ttsData.audioUrl) {
      throw new Error(
        ttsData.error === "unauthorized"
          ? "Unlock generate (top right): access password or your own fal key."
          : ttsData.error === "invalid_byok"
            ? "That fal API key does not look valid."
            : ttsData.error === "missing_fal_key"
              ? "No fal key available. Unlock with the password or paste your own key."
              : ttsData.message || ttsData.error || "TTS failed"
      );
    }
    audioUrl = await stashMedia(ttsData.audioUrl);
  } catch (error) {
    throw error;
  }

  const face = sourceImageUrl ?? originalMediaUrl;
  const lipsyncRes = await fetch(
    "/api/generate/lipsync",
    falFetchInit({
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sourceImageUrl: face ? await mediaToDataUri(face) : null,
        audioUrl: await mediaToDataUri(audioUrl),
        fallbackMediaUrl: await mediaToDataUriOrNull(originalMediaUrl),
      }),
    })
  );
  const lipsyncData = await readResponseJson<{
    lipsyncedMediaUrl?: string;
    error?: string;
    message?: string;
  }>(lipsyncRes);

  if (!lipsyncRes.ok) {
    return {
      audioUrl,
      lipsyncedMediaUrl: originalMediaUrl ?? face!,
    };
  }

  return {
    audioUrl,
    lipsyncedMediaUrl:
      (await stashMaybe(lipsyncData.lipsyncedMediaUrl)) ??
      originalMediaUrl ??
      face!,
  };
}

export function clipsForExport(clips: SceneClip[]): SceneClip[] {
  return clips
    .filter(
      (clip) =>
        clip.mediaUrl &&
        (clip.status === "generated" || clip.status === "accepted")
    )
    .sort((a, b) => a.order - b.order);
}
