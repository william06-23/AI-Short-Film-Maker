"use client";

import {
  DEFAULT_IMAGE_MODEL,
  DEFAULT_VIDEO_MODEL,
  DEFAULT_VIDU_RESOLUTION,
  parseImageModel,
  parseVideoModel,
  parseViduResolution,
  type ImageModelId,
  type VideoModelId,
  type ViduResolution,
} from "@/lib/generation-models";

const IMAGE_KEY = "shortstage.imageModel";
const COSTUME_IMAGE_KEY = "shortstage.costumeImageModel";
const IMAGE_PREF_EVENT = "shortstage-image-model";
const COSTUME_IMAGE_PREF_EVENT = "shortstage-costume-image-model";
const VIDEO_KEY = "shortstage.videoModel";
const RES_KEY = "shortstage.viduResolution";

export function getImageModelPref(): ImageModelId {
  if (typeof window === "undefined") return DEFAULT_IMAGE_MODEL;
  try {
    return parseImageModel(sessionStorage.getItem(IMAGE_KEY));
  } catch {
    return DEFAULT_IMAGE_MODEL;
  }
}

export function setImageModelPref(value: ImageModelId) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(IMAGE_KEY, value);
  } catch {
    // ignore
  }
  window.dispatchEvent(new CustomEvent(IMAGE_PREF_EVENT, { detail: value }));
}

export function subscribeImageModelPref(
  onChange: (value: ImageModelId) => void
): () => void {
  const handler = (event: Event) => {
    onChange(parseImageModel((event as CustomEvent<string>).detail));
  };
  window.addEventListener(IMAGE_PREF_EVENT, handler);
  return () => window.removeEventListener(IMAGE_PREF_EVENT, handler);
}

export function getCostumeImageModelPref(): ImageModelId {
  if (typeof window === "undefined") return DEFAULT_IMAGE_MODEL;
  try {
    const stored = sessionStorage.getItem(COSTUME_IMAGE_KEY);
    if (stored) return parseImageModel(stored);
    return getImageModelPref();
  } catch {
    return DEFAULT_IMAGE_MODEL;
  }
}

export function setCostumeImageModelPref(value: ImageModelId) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(COSTUME_IMAGE_KEY, value);
  } catch {
    // ignore
  }
  window.dispatchEvent(
    new CustomEvent(COSTUME_IMAGE_PREF_EVENT, { detail: value })
  );
}

export function subscribeCostumeImageModelPref(
  onChange: (value: ImageModelId) => void
): () => void {
  const handler = (event: Event) => {
    onChange(parseImageModel((event as CustomEvent<string>).detail));
  };
  window.addEventListener(COSTUME_IMAGE_PREF_EVENT, handler);
  return () => window.removeEventListener(COSTUME_IMAGE_PREF_EVENT, handler);
}

export function getVideoModelPref(): VideoModelId {
  if (typeof window === "undefined") return DEFAULT_VIDEO_MODEL;
  try {
    return parseVideoModel(sessionStorage.getItem(VIDEO_KEY));
  } catch {
    return DEFAULT_VIDEO_MODEL;
  }
}

export function setVideoModelPref(value: VideoModelId) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(VIDEO_KEY, value);
  } catch {
    // ignore
  }
}

export function getViduResolutionPref(): ViduResolution {
  if (typeof window === "undefined") return DEFAULT_VIDU_RESOLUTION;
  try {
    return parseViduResolution(sessionStorage.getItem(RES_KEY));
  } catch {
    return DEFAULT_VIDU_RESOLUTION;
  }
}

export function setViduResolutionPref(value: ViduResolution) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(RES_KEY, value);
  } catch {
    // ignore
  }
}
