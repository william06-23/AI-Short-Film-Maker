"use client";

import { useEffect, useState } from "react";

import {
  DEFAULT_IMAGE_MODEL,
  IMAGE_MODEL_OPTIONS,
  VIDEO_MODEL_OPTIONS,
  VIDU_RESOLUTIONS,
  type ImageModelId,
  type VideoModelId,
  type ViduResolution,
} from "@/lib/generation-models";
import {
  getCostumeImageModelPref,
  getImageModelPref,
  getVideoModelPref,
  getViduResolutionPref,
  setCostumeImageModelPref,
  setImageModelPref,
  setVideoModelPref,
  setViduResolutionPref,
  subscribeCostumeImageModelPref,
  subscribeImageModelPref,
} from "@/lib/model-prefs";

export function ModelSettings() {
  const [open, setOpen] = useState(false);
  const [imageModel, setImageModel] = useState<ImageModelId>(DEFAULT_IMAGE_MODEL);
  const [costumeImageModel, setCostumeImageModel] =
    useState<ImageModelId>(DEFAULT_IMAGE_MODEL);
  const [videoModel, setVideoModel] = useState<VideoModelId>("vidu-q2");
  const [resolution, setResolution] = useState<ViduResolution>("520p");

  useEffect(() => {
    setImageModel(getImageModelPref());
    setCostumeImageModel(getCostumeImageModelPref());
    setVideoModel(getVideoModelPref());
    setResolution(getViduResolutionPref());
    const unsubImage = subscribeImageModelPref(setImageModel);
    const unsubCostume = subscribeCostumeImageModelPref(setCostumeImageModel);
    return () => {
      unsubImage();
      unsubCostume();
    };
  }, []);

  return (
    <div className="relative">
      <button
        type="button"
        className="rounded-full border border-border bg-background/80 px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
        onClick={() => setOpen((value) => !value)}
      >
        Models
      </button>
      {open && (
        <div className="absolute top-full right-0 z-40 mt-2 w-72 space-y-2 rounded-xl border border-border/80 bg-card p-3 shadow-lg">
          <label className="block space-y-1 text-[11px] text-muted-foreground">
            Character image
            <select
              className="flex h-8 w-full rounded-lg border border-input bg-transparent px-2 text-sm text-foreground"
              value={imageModel}
              onChange={(event) => {
                const next = event.target.value as ImageModelId;
                setImageModel(next);
                setImageModelPref(next);
              }}
            >
              {IMAGE_MODEL_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1 text-[11px] text-muted-foreground">
            Costume image
            <select
              className="flex h-8 w-full rounded-lg border border-input bg-transparent px-2 text-sm text-foreground"
              value={costumeImageModel}
              onChange={(event) => {
                const next = event.target.value as ImageModelId;
                setCostumeImageModel(next);
                setCostumeImageModelPref(next);
              }}
            >
              {IMAGE_MODEL_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
            <span className="block text-[10px]">
              Kontext is only recommended for costumes.
            </span>
          </label>

          <label className="block space-y-1 text-[11px] text-muted-foreground">
            Video
            <select
              className="flex h-8 w-full rounded-lg border border-input bg-transparent px-2 text-sm text-foreground"
              value={videoModel}
              onChange={(event) => {
                const next = event.target.value as VideoModelId;
                setVideoModel(next);
                setVideoModelPref(next);
              }}
            >
              {VIDEO_MODEL_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          {videoModel === "vidu-q2" ? (
            <label className="block space-y-1 text-[11px] text-muted-foreground">
              Vidu resolution
              <select
                className="flex h-8 w-full rounded-lg border border-input bg-transparent px-2 text-sm text-foreground"
                value={resolution}
                onChange={(event) => {
                  const next = event.target.value as ViduResolution;
                  setResolution(next);
                  setViduResolutionPref(next);
                }}
              >
                {VIDU_RESOLUTIONS.map((value) => (
                  <option key={value} value={value}>
                    {value === "520p" ? "520p (~480p default)" : value}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <p className="text-[10px] text-muted-foreground">
            Audio: ElevenLabs v4 · Lipsync: SadTalker
          </p>
        </div>
      )}
    </div>
  );
}
