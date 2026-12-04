import { NextResponse } from "next/server";

import { generateAnythingV5Local } from "@/lib/anything-v5-local";
import { generateNoobaiXlLocal } from "@/lib/noobai-xl-local";
import { NOOBAI_XL } from "@/lib/noobai-xl";
import { requireCallerGate, requireFalAccess } from "@/lib/api-auth";
import {
  assertDataUriOrEmpty,
  clampText,
  clientIp,
  MAX_MEDIA_JSON_BODY_BYTES,
  rateLimit,
  readJsonBody,
} from "@/lib/api-guard";
import {
  ANYTHING_V5,
  FAL_MODELS,
  FLUX_IP_ADAPTER,
  SD15_IP_ADAPTER,
  falSubscribe,
  uploadMediaUrl,
  type FalFile,
} from "@/lib/fal-server";
import {
  IMAGE_MODELS,
  imageLookMaxChars,
  parseImageModel,
} from "@/lib/generation-models";
import { bindRequestAbort, isAbortError } from "@/lib/request-abort";
import { appendAnimeStyle, withAnimeStyle } from "@/lib/style";

type ViewKey = "front" | "side" | "back";
type Mode = "base" | "costume" | "npc";

type Body = {
  name?: string;
  description?: string;
  referenceImage?: string | null;
  mode?: Mode;
  costumeDescription?: string;
  baseFrontUrl?: string | null;
  existingViews?: Partial<Record<ViewKey, string | null>>;
  generateViews?: ViewKey[];
  attempt?: number;
  imageModel?: string;
};

const ALL_VIEWS: ViewKey[] = ["front", "side", "back"];

function viewPrompt(opts: {
  mode: Mode;
  name: string;
  description: string;
  costumeDescription: string;
  view: ViewKey;
}): string {
  const person = opts.name.trim() || "character";
  const look = opts.description.trim() || "an anime character";
  const angle =
    opts.view === "front"
      ? "front view, facing camera"
      : opts.view === "side"
        ? "strict side profile view, facing left"
        : "back view, facing away from camera";

  if (opts.mode === "costume" || opts.mode === "npc") {
    const costume = opts.costumeDescription.trim() || "distinct anime costume";
    return [
      `Full-body anime character reference sheet tile, ${angle}, of ${person}.`,
      `Same anime character identity and body as the reference: ${look}.`,
      `Wearing this outfit: ${costume}.`,
      "Plain white background. Keep the background white. Even lighting, anime production turnaround, high detail, no text, no watermark, no collage.",
    ].join(" ");
  }

  return [
    `Full-body anime character reference sheet tile, ${angle}, of ${person}.`,
    `Look / face / body: ${look}.`,
    "Wearing plain medium-gray clothes only (simple gray shirt and pants), no logos.",
    "Plain white background. Keep the background white. Even lighting, anime production turnaround, high detail, no text, no watermark, no collage.",
  ].join(" ");
}

/** CLIP only keeps ~77 tokens, so the look and outfit lead. Fal uses the longer prompt. */
function localViewPrompt(opts: {
  mode: Mode;
  name: string;
  description: string;
  costumeDescription: string;
  view: ViewKey;
}): string {
  const person = opts.name.trim() || "character";
  const look = opts.description.trim() || "anime character";
  const angle =
    opts.view === "front"
      ? "front view, facing camera"
      : opts.view === "side"
        ? "strict side profile, facing left"
        : "back view, facing away";
  const outfit =
    opts.mode === "costume" || opts.mode === "npc"
      ? opts.costumeDescription.trim() || "distinct anime costume"
      : "plain medium-gray shirt and pants, no logos";
  const identity =
    opts.view === "front"
      ? ""
      : "Match hair, face, and clothes to the reference.";
  return [
    look,
    `${person}, ${angle}, full-body anime turnaround.`,
    `Wearing ${outfit}.`,
    identity,
    "Plain white background. Keep the background white. Even lighting, no text.",
  ]
    .filter(Boolean)
    .join(" ");
}

function noobaiViewPrompt(opts: {
  mode: Mode;
  name: string;
  description: string;
  costumeDescription: string;
  view: ViewKey;
}): string {
  const look = opts.description.trim();
  const person = opts.name.trim() || "one character";
  const angle =
    opts.view === "front"
      ? "front view, facing camera"
      : opts.view === "side"
        ? "side view, profile"
        : "back view, facing away";
  const outfit =
    opts.mode === "costume" || opts.mode === "npc"
      ? opts.costumeDescription.trim() || "distinct costume"
      : "plain medium-gray shirt and pants, no logos";
  return [
    NOOBAI_XL.promptPrefix,
    look,
    `${person}, ${angle}, full body, solo`,
    `wearing ${outfit}`,
    "plain white background. Keep the background white. Even lighting, no text",
  ].join(", ");
}

function anglePhrase(view: ViewKey): string {
  if (view === "front") return "front view, facing the camera";
  if (view === "side") return "strict side profile, facing left";
  return "back view, facing away from the camera";
}

function flux2TextPrompt(opts: {
  mode: Mode;
  name: string;
  description: string;
  costumeDescription: string;
  view: ViewKey;
}): string {
  const person = opts.name.trim() || "the character";
  const look = opts.description.trim();
  const outfit =
    opts.mode === "npc"
      ? opts.costumeDescription.trim() || "a distinct outfit"
      : "a plain medium-gray shirt and pants, no logos";
  return [
    `Anime character reference, full body, ${anglePhrase(opts.view)}, of ${person}.`,
    look,
    `Wearing ${outfit}.`,
    "Plain white background. Keep the background white. Even lighting, no text, no watermark.",
  ]
    .filter(Boolean)
    .join(" ");
}

function flux2EditPrompt(opts: {
  mode: Mode;
  costumeDescription: string;
  view: ViewKey;
}): string {
  const angle = anglePhrase(opts.view);
  if (opts.mode === "costume") {
    const costume = opts.costumeDescription.trim() || "a distinct outfit";
    if (opts.view === "front") {
      return `Change only the clothes to ${costume}. Keep the same person, face, hair, and body. Full body, front view, plain white background. Keep the background white. No text.`;
    }
    return `Show this same character in a ${angle}. Keep the same person and the same outfit. Full body, plain white background. Keep the background white. No text.`;
  }
  if (opts.view === "front") {
    const outfit =
      opts.mode === "npc"
        ? opts.costumeDescription.trim() || "a distinct outfit"
        : "a plain medium-gray shirt and pants, no logos";
    return `Make a full-body front-view anime character sheet of this person. Keep their face and hair. Wearing ${outfit}. Plain white background. Keep the background white. No text.`;
  }
  return `Show this same character in a ${angle}. Keep the same face, hair, clothes, and proportions. Full body, plain white background. Keep the background white. No text.`;
}

function kontextCostumePrompt(opts: {
  costumeDescription: string;
  view: ViewKey;
}): string {
  const costume = opts.costumeDescription.trim() || "a distinct outfit";
  if (opts.view === "front") {
    return `Change only the clothes to ${costume}. Keep the same person, face, hair, and body. Full body, front view, plain white background. Keep the background white. No text.`;
  }
  return `Show this same character in a ${anglePhrase(opts.view)}. Keep the same person and the same outfit. Full body, plain white background. Keep the background white. No text.`;
}

function parseMode(value: unknown): Mode {
  if (value === "costume" || value === "npc") return value;
  return "base";
}

function parseGenerateViews(value: unknown): ViewKey[] {
  if (!Array.isArray(value) || value.length === 0) return [...ALL_VIEWS];
  const next = value.filter(
    (item): item is ViewKey =>
      item === "front" || item === "side" || item === "back"
  );
  return next.length ? [...new Set(next)] : [...ALL_VIEWS];
}

export async function POST(request: Request) {
  bindRequestAbort(request.signal);
  try {
    // Gate before reading large media bodies. Fal spend is checked only for fal models.
    // With no access password set, local Anything V5 still runs (it does not spend fal credit).
    const passwordConfigured = Boolean(
      process.env.SHORTSTAGE_ACCESS_PASSWORD?.trim()
    );
    let rateKey = `open:${clientIp(request)}`;
    let authSource: "host" | "byok" | "local" = "local";
    if (passwordConfigured) {
      const gate = await requireCallerGate(request);
      if (!gate.ok) return gate.response;
      rateKey = gate.rateKey;
      authSource = gate.source;
    }

    const parsed = await readJsonBody<Body>(request, MAX_MEDIA_JSON_BODY_BYTES);
    if (!parsed.ok) return parsed.response;
    const body = parsed.body;

    const generateViews = parseGenerateViews(body.generateViews);
    const imageModel = parseImageModel(body.imageModel);
    const lookMax = imageLookMaxChars(imageModel);
    const name = clampText(body.name, 120, "name");
    // Hard cap 1800 for all models; Anything V5 warns in UI past ~320.
    const description = clampText(body.description, lookMax, "description");
    const mode = parseMode(body.mode);
    const costumeDescription = clampText(
      body.costumeDescription,
      lookMax,
      "costumeDescription"
    );
    const attempt = Math.min(50, Math.max(1, Number(body.attempt ?? 1) || 1));

    if (!name || !description) {
      return NextResponse.json(
        { error: "name and description are required" },
        { status: 400 }
      );
    }
    if (
      (mode === "costume" || mode === "npc") &&
      !costumeDescription
    ) {
      return NextResponse.json(
        { error: "costumeDescription is required for costume/npc mode" },
        { status: 400 }
      );
    }

    const referenceImage = assertDataUriOrEmpty(
      body.referenceImage,
      "referenceImage"
    );
    const baseFrontUrl = assertDataUriOrEmpty(
      body.baseFrontUrl,
      "baseFrontUrl"
    );

    const existingLocal: Partial<Record<ViewKey, string>> = {};
    for (const key of ALL_VIEWS) {
      const raw = body.existingViews?.[key];
      if (!raw) continue;
      const checked = assertDataUriOrEmpty(raw, `existingViews.${key}`);
      if (checked) existingLocal[key] = checked;
    }

    if (imageModel === IMAGE_MODELS.anythingV5Local) {
      const limited = rateLimit(
        rateKey,
        "character-local",
        8,
        undefined,
        undefined,
        generateViews.length
      );
      if (limited) return limited;

      const seedRef =
        mode === "costume"
          ? baseFrontUrl || referenceImage
          : existingLocal.front || referenceImage;
      const keptRef = existingLocal.front || seedRef || null;
      const needFront = generateViews.includes("front");
      const support = needFront ? ("front" as const) : keptRef;
      const promptFor = (view: ViewKey) =>
        localViewPrompt({
          mode,
          name,
          description,
          costumeDescription,
          view,
        });
      const planned = [];
      if (needFront) {
        planned.push({
          id: "front" as const,
          prompt: promptFor("front"),
          seed: attempt * 1000,
          reference: seedRef || null,
          scale: 0.75,
        });
      }
      if (generateViews.includes("side")) {
        planned.push({
          id: "side" as const,
          prompt: promptFor("side"),
          seed: attempt * 1000 + 17,
          reference: support,
          scale: 0.85,
        });
      }
      if (generateViews.includes("back")) {
        planned.push({
          id: "back" as const,
          prompt: promptFor("back"),
          seed: attempt * 1000 + 34,
          reference: support,
          scale: 0.85,
        });
      }

      const views = await generateAnythingV5Local(planned);
      return NextResponse.json({
        provider: "anything-v5-local",
        imageModel,
        mode,
        authSource,
        views,
      });
    }

    if (imageModel === IMAGE_MODELS.noobaiXlVpred) {
      const limited = rateLimit(
        rateKey,
        "character-noobai",
        8,
        undefined,
        undefined,
        generateViews.length
      );
      if (limited) return limited;

      const promptFor = (view: ViewKey) =>
        noobaiViewPrompt({
          mode,
          name,
          description,
          costumeDescription,
          view,
        });
      const planned = generateViews.map((view, index) => ({
        id: view,
        prompt: promptFor(view),
        seed: attempt * 1000 + index * 17,
      }));
      const views = await generateNoobaiXlLocal(planned);
      return NextResponse.json({
        provider: "noobai-xl-vpred",
        imageModel,
        mode,
        authSource,
        views,
      });
    }

    const auth = await requireFalAccess(request, generateViews.length);
    if (!auth.ok) return auth.response;
    const client = auth.client;
    rateKey = auth.rateKey;
    authSource = auth.source;
    const limited = rateLimit(
      rateKey,
      "character",
      4,
      undefined,
      undefined,
      generateViews.length
    );
    if (limited) return limited;

    async function toFalUrl(
      dataUri: string | null | undefined,
      fileName: string
    ): Promise<string | null> {
      if (!dataUri) return null;
      return uploadMediaUrl(client, dataUri, fileName);
    }

    let seedReferenceUrl =
      (await toFalUrl(
        mode === "costume"
          ? baseFrontUrl || referenceImage
          : existingLocal.front || referenceImage,
        mode === "costume" ? "base-front" : "character-ref"
      )) ?? null;

    // Prefer an already-kept front view as identity lock for side/back.
    const keptFrontUrl =
      (await toFalUrl(existingLocal.front, "kept-front")) ?? seedReferenceUrl;

    async function generateView(
      view: ViewKey,
      index: number,
      supportImageUrl: string | null
    ): Promise<string> {
      const prompt = viewPrompt({
        mode,
        name,
        description,
        costumeDescription,
        view,
      });
      const seed = attempt * 1000 + index * 17;
      const lockedPrompt =
        view === "front"
          ? prompt
          : `${prompt} Match identity, proportions, hair, and outfit to the provided front-view reference.`;
      const fluxPrompt = appendAnimeStyle(prompt);
      const fluxLockedPrompt = appendAnimeStyle(lockedPrompt);
      const anythingPrompt = withAnimeStyle(lockedPrompt);

      if (
        imageModel === IMAGE_MODELS.flux2Pro ||
        imageModel === IMAGE_MODELS.flux2ProKontext
      ) {
        const costumeSwap =
          mode === "costume" && imageModel === IMAGE_MODELS.flux2ProKontext;
        if (costumeSwap && !supportImageUrl) {
          throw new Error(
            "Accept the base character before swapping a costume with Kontext."
          );
        }
        if (costumeSwap && supportImageUrl) {
          const data = await falSubscribe<
            Record<string, unknown>,
            { images: FalFile[] }
          >(client, FAL_MODELS.fluxKontextDev, {
            prompt: appendAnimeStyle(
              kontextCostumePrompt({ costumeDescription, view })
            ),
            image_url: supportImageUrl,
            num_inference_steps: 28,
            guidance_scale: 2.5,
            resolution_mode: "match_input",
            num_images: 1,
            output_format: "jpeg",
            seed,
            enable_safety_checker: true,
          });
          const url = data.images?.[0]?.url;
          if (!url) throw new Error("Flux Kontext returned no image");
          return url;
        }
        if (supportImageUrl) {
          const data = await falSubscribe<
            Record<string, unknown>,
            { images: FalFile[] }
          >(client, FAL_MODELS.flux2ProEdit, {
            prompt: appendAnimeStyle(
              flux2EditPrompt({ mode, costumeDescription, view })
            ),
            image_urls: [supportImageUrl],
            image_size: "portrait_4_3",
            output_format: "jpeg",
            seed,
            safety_tolerance: "2",
            enable_safety_checker: true,
          });
          const url = data.images?.[0]?.url;
          if (!url) throw new Error("Flux 2 Pro edit returned no image");
          return url;
        }
        const data = await falSubscribe<
          Record<string, unknown>,
          { images: FalFile[] }
        >(client, FAL_MODELS.flux2Pro, {
          prompt: appendAnimeStyle(
            flux2TextPrompt({
              mode,
              name,
              description,
              costumeDescription,
              view,
            })
          ),
          image_size: "portrait_4_3",
          output_format: "jpeg",
          seed,
          safety_tolerance: "2",
          enable_safety_checker: true,
        });
        const url = data.images?.[0]?.url;
        if (!url) throw new Error("Flux 2 Pro returned no image");
        return url;
      }

      if (imageModel === IMAGE_MODELS.flux) {
        if (supportImageUrl) {
          const data = await falSubscribe<
            Record<string, unknown>,
            { images: FalFile[] }
          >(client, FAL_MODELS.fluxGeneral, {
            prompt: fluxLockedPrompt,
            image_size: "portrait_4_3",
            num_images: 1,
            num_inference_steps: 28,
            guidance_scale: 3.5,
            output_format: "jpeg",
            seed,
            ip_adapters: [
              {
                ...FLUX_IP_ADAPTER,
                image_url: supportImageUrl,
                scale: view === "front" ? FLUX_IP_ADAPTER.scale : 0.85,
              },
            ],
            use_real_cfg: true,
          });
          const url = data.images?.[0]?.url;
          if (!url) throw new Error("Flux General returned no image");
          return url;
        }

        const data = await falSubscribe<
          Record<string, unknown>,
          { images: FalFile[] }
        >(client, FAL_MODELS.fluxDev, {
          prompt: fluxPrompt,
          image_size: "portrait_4_3",
          num_images: 1,
          num_inference_steps: 28,
          guidance_scale: 3.5,
          output_format: "jpeg",
          seed,
        });
        const url = data.images?.[0]?.url;
        if (!url) throw new Error("Flux Dev returned no image");
        return url;
      }

      const anythingInput: Record<string, unknown> = {
        model_name: ANYTHING_V5.modelName,
        prompt: anythingPrompt,
        negative_prompt:
          "photorealistic, 3d render, low quality, blurry, deformed, extra limbs, watermark, text, collage",
        // Soften CLIP’s ~77-token hard cut when look text + template run long.
        prompt_weighting: true,
        image_size: ANYTHING_V5.imageSize,
        num_images: 1,
        num_inference_steps: ANYTHING_V5.steps,
        guidance_scale: ANYTHING_V5.guidanceScale,
        clip_skip: ANYTHING_V5.clipSkip,
        scheduler: "Euler A",
        image_format: "jpeg",
        seed,
        enable_safety_checker: true,
      };

      if (supportImageUrl) {
        anythingInput.image_encoder_path = SD15_IP_ADAPTER.image_encoder_path;
        anythingInput.image_encoder_subfolder =
          SD15_IP_ADAPTER.image_encoder_subfolder;
        anythingInput.ip_adapter = [
          {
            path: SD15_IP_ADAPTER.path,
            model_subfolder: SD15_IP_ADAPTER.model_subfolder,
            weight_name: SD15_IP_ADAPTER.weight_name,
            ip_adapter_image_url: supportImageUrl,
            scale: view === "front" ? SD15_IP_ADAPTER.scale : 0.85,
          },
        ];
      }

      const data = await falSubscribe<
        Record<string, unknown>,
        { images: FalFile[] }
      >(client, FAL_MODELS.sdLora, anythingInput);
      const url = data.images?.[0]?.url;
      if (!url) throw new Error("Anything V5 returned no image");
      return url;
    }

    const generated: Partial<Record<ViewKey, string>> = {};
    const needFront = generateViews.includes("front");
    const needSide = generateViews.includes("side");
    const needBack = generateViews.includes("back");

    if (needFront) {
      generated.front = await generateView("front", 0, seedReferenceUrl);
      seedReferenceUrl = generated.front;
    }

    const supportForOthers = generated.front || keptFrontUrl;
    const sideBackJobs: Promise<void>[] = [];
    if (needSide) {
      sideBackJobs.push(
        generateView("side", 1, supportForOthers).then((url) => {
          generated.side = url;
        })
      );
    }
    if (needBack) {
      sideBackJobs.push(
        generateView("back", 2, supportForOthers).then((url) => {
          generated.back = url;
        })
      );
    }
    await Promise.all(sideBackJobs);

    const flux2 =
      imageModel === IMAGE_MODELS.flux2Pro ||
      imageModel === IMAGE_MODELS.flux2ProKontext;
    return NextResponse.json({
      provider: flux2
        ? mode === "costume" && imageModel === IMAGE_MODELS.flux2ProKontext
          ? FAL_MODELS.fluxKontextDev
          : supportForOthers
            ? FAL_MODELS.flux2ProEdit
            : FAL_MODELS.flux2Pro
        : imageModel === IMAGE_MODELS.flux
          ? supportForOthers
            ? FAL_MODELS.fluxGeneral
            : FAL_MODELS.fluxDev
          : ANYTHING_V5.modelName,
      imageModel,
      mode,
      authSource,
      views: generated,
    });
  } catch (error) {
    if (isAbortError(error)) {
      return NextResponse.json({ error: "aborted" }, { status: 499 });
    }
    const message = error instanceof Error ? error.message : "Generation failed";
    console.error("[generate/character]", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
