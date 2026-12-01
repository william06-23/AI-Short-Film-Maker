import type { Scene } from "@/lib/types";

export function createScene(id?: string): Scene {
  return {
    id: id ?? crypto.randomUUID(),
    title: "",
    cast: [],
    description: "",
  };
}

export function createInitialScenes(): Scene[] {
  return [
    createScene("scene-1"),
    createScene("scene-2"),
    createScene("scene-3"),
  ];
}
