# Agent guide — AI Short Film Maker

This file is for **coding agents** (and humans) working in this repository. Keep it accurate when you change structure or pipeline behavior. Also update **README.md** when user-facing features or setup change.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

---

## Product intent

- App name in UI: **Shortstage**
- Goal: maker for **~10-minute short films**, not social reels
- Language: avoid vague terms like “beat”; prefer clear copy (“Design each scene”, “Clip”, “Line”)
- Generation: sample stand-ins until real models are wired; **Test mode** skips delays (`src/lib/test-mode.ts`)

---

## Pipeline (source of truth)

Defined in `src/lib/steps.ts` and rendered by `src/components/pipeline-sidebar.tsx`.

1. `characters` — Character design  
2. `planning` — Scene planning  
3. `produce` — Generate & edit  
4. `audio` — Audio & lipsync  
5. `export` — Export as a video  

Shell: `src/components/film-studio.tsx` holds shared state and switches steps. Test mode toggle lives in the top-right bar there.

---

## Project structure

```
src/
  app/
    page.tsx              # Renders <FilmStudio />
    layout.tsx            # Fonts + metadata
    globals.css           # Tailwind v4 + theme tokens
  components/
    film-studio.tsx       # App shell, shared state, step routing
    pipeline-sidebar.tsx  # Always-visible left steps
    test-mode-toggle.tsx
    character-*.tsx       # Step 1
    scene-*.tsx           # Step 2
    produce-studio.tsx    # Step 3
    clip-card.tsx
    scene-timeline.tsx    # Crop / reorder / play for one scene
    audio-studio.tsx      # Step 4 script + review
    export-studio.tsx     # Step 5 playback + download
    step-placeholder.tsx
    ui/                   # shadcn / Base UI primitives
  lib/
    types.ts              # Domain types (Character, Scene, SceneClip, FilmScript, …)
    steps.ts
    characters.ts         # Base gray + costume sample generators, VOICE_PRESETS
    scenes.ts
    clips.ts              # Storyboard split, sample clip posters, reorder helpers
    audio.ts              # Script helpers, sample lipsync + WAV
    test-mode.ts          # generationDelay() — 0ms when test mode on
    utils.ts
```

Do **not** invent a second app shell. Extend `FilmStudio` state and the matching step component.

---

## Important domain rules

### Characters (`Character`)

- Base generate always uses **medium-gray clothes**; look description should not focus on clothes.
- After base accept → `phase: "costuming"`; costumes use base views as reference input.
- `phase: "done"` is the collapsed finished card (testing + handoff).
- `voiceDescription` (+ presets) feeds later audio generation.

### Scenes (`Scene`)

- Cast is `cast: { characterId, costumeId | null }[]` — `costumeId: null` means base gray.
- UI: character dropdown, then costume dropdown to its right (`scene-cast-picker.tsx`).

### Produce (`SceneClip`)

- Storyboard built in `buildStoryboardForScene` — prompts include cast/costume context and a note that dialogue comes later.
- Timeline only includes generated/accepted (non-cut) clips for the **focused scene**, in `order`.
- Timeline is NLE-style: fixed px/sec width, horizontal scroll, crop handles on full source blocks, side preview opens on Play or clip click.
- Clips can be added/deleted; scene length (`sceneLengthSec`) shows on the scene list and header.
- Keep original media on the clip; later lipsync writes separate URLs on dialogue lines.

### Audio (`FilmScript`)

- One shared script for the whole short (`lines[]`), not a convoluted per-scene sidebar editor.
- Write all lines (scene + clip + speaker + text) → **Generate script** → review with accept/regenerate; each line has `lipsyncedMediaUrl` + `audioUrl`.
- Original clip `mediaUrl` must remain untouched.

### Export

- Playback of finished items; no bottom edit timeline.
- Download is currently a sample text manifest.

---

## UI / tech conventions

- Next.js App Router + TypeScript + Tailwind v4 + shadcn (Base UI). Dev server port **3847**.
- Controlled Base UI `Input` must go through `onValueChange` (bridged in `components/ui/input.tsx`).
- Prefer compact interactive rows over huge cards where the user asked for density (scenes, script lines).
- `allowedDevOrigins: ["127.0.0.1"]` in `next.config.ts` so `127.0.0.1` hydrates in Cloud Agent browsers.

---

## Docs maintenance (required)

When you change features or structure:

1. Update **README.md** (features, pipeline table, deps, how to run).
2. Update **this AGENTS.md** (structure map, domain rules, step IDs).
3. Prefer one commit that includes code + doc updates when practical.

---

## Git remotes

- Primary user GitHub remote for this clone: `https://github.com/william06-23/AI-Short-Film-Maker.git`
- Commit and push here for the user’s GitHub repo. Do not assume Origin/Cursor remotes unless explicitly configured on this clone.
