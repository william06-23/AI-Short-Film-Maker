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
- Generation: real fal models via **server routes**; **Test mode** skips API calls (`src/lib/test-mode.ts`). Missing `FAL_KEY` also falls back to samples.

---

## Secrets

- **Never** commit `FAL_KEY` or other credentials.
- `.gitignore` ignores `.env*` and allows only `.env.example`.
- Runtime reads `process.env.FAL_KEY` in `src/lib/fal-server.ts` only (server-side).
- Optional `SADTALKER_ROOT` for local lipsync.
- Local Anything V5: `ANYTHING_V5_PYTHON`, `ANYTHING_V5_CHECKPOINT`, `ANYTHING_V5_IP_ADAPTER`.
- Do not log or echo secret values. Do not put keys in client bundles (`NEXT_PUBLIC_*`).
- `uploadMediaUrl` accepts **only** `data:` URIs (uploads to fal storage). Never forward client remote URLs into model inputs.
- Auth: `src/lib/api-auth.ts`. Password unlocks host `FAL_KEY` (10 failed tries per hour, plus spend caps) or BYOK `x-fal-key` verified against fal.ai (never logged; format-only keys rejected). Prefer private visibility while using the shared password. Local Anything V5 does not spend fal credit; it still requires that password when one is set, and runs without it only when `SHORTSTAGE_ACCESS_PASSWORD` is empty. Fal models do the same: an empty access password uses the host key directly, and a missing host key tells the user to paste their own fal key. The unlock button says unlocked only after `/api/auth/check` accepts the password or fal key. SadTalker child gets a minimal env (no secrets). Bodies are size-capped even without Content-Length.
- Generate routes use per-caller rate limits + text/payload caps.
- Client persistence: `src/lib/local-media.ts` (IndexedDB). Fal CDN outputs are localized via `/api/media/localize` (fal hosts only) then stashed as `local-media:` blobs.

---

## Models (wired)

- Image default: **Anything V5 local (free)** (CUDA checkpoint via `scripts/anything_v5_infer.py`). Dropdown also keeps **NoobAI XL V-Pred (local)** (`scripts/noobai_xl_infer.py`, Euler + `v_prediction`), **Anything V5 online (cheap)** (`fal-ai/lora`), **Flux (mid price)**, **Flux 2 Pro (expensive)** (`fal-ai/flux-2-pro`), and **Flux 2 Pro + Kontext (expensive)**. Anything V5 and Flux take optional reference images (IP-Adapter). NoobAI XL V-Pred is text-only. Flux 2 Pro draws the base character; side and back edit that front. **Flux 2 Pro + Kontext** uses the same base, then `fal-ai/flux-kontext/dev` for costume swaps. Flux (mid price), Flux 2 Pro, and Flux 2 Pro + Kontext append the anime style line on the server after the prompt.
- Video default: **Vidu Q2** (`fal-ai/vidu/q2/reference-to-video`, default res `520p`); alt **MiniMax H3 Max**.
- TTS: ElevenLabs v4 · Lipsync: local SadTalker (CUDA on the user’s machine via `SADTALKER_ROOT`).
- Character images default to the **local** Anything V5 checkpoint (Williams CUDA env). NoobAI XL V-Pred is the other local image checkpoint (`NOOBAI_XL_CHECKPOINT`, same Python env). Fal Anything V5, Flux, and video still run on **fal cloud GPUs**. Local CUDA is also used for lipsync.
- UI prefs: `src/components/model-settings.tsx` + `src/lib/model-prefs.ts`. Character image and costume image are separate (`shortstage.imageModel` and `shortstage.costumeImageModel`). Kontext is only recommended for costumes.
- Leads vs NPCs + per-view upload/generate: `src/components/character-card.tsx`. Stop aborts the in-flight character or costume request. Each take stores the model id and the card shows “Generated with …”. Saving the session password or fal key clears a leftover “Unlock generate” error on the card.

| Step | Endpoint | Code |
|------|----------|------|
| Characters / costumes | Anything V5 local (free), NoobAI XL V-Pred (local), Anything V5 online (cheap) via `fal-ai/lora`, Flux (mid price), Flux 2 Pro (expensive), or Flux 2 Pro + Kontext (expensive) | `api/generate/character` |
| Silent clips | Vidu Q2 (default) or MiniMax H3 Max | `api/generate/clip` |
| Voice | `elevenlabs/tts/eleven-v4` | `api/generate/tts` |
| Lipsync | Local SadTalker | `api/generate/lipsync` + `scripts/sadtalker_infer.py` |

Client helpers: `src/lib/characters.ts`, `clips.ts`, `audio.ts` call these APIs unless Test mode is on.

Full I/O tables live in **README.md**.

---

## Pipeline (source of truth)

Defined in `src/lib/steps.ts` and rendered by `src/components/pipeline-sidebar.tsx`.

1. `characters` — Character design  
2. `planning` — Scene planning  
3. `produce` — Generate & edit  
4. `audio` — Audio & lipsync  
5. `export` — Export as a video  

Shell: `src/components/film-studio.tsx` holds shared state and switches steps.

---

## Project structure

```
src/
  app/
    page.tsx
    layout.tsx
    globals.css
    api/generate/
      character/route.ts
      clip/route.ts
      tts/route.ts
      lipsync/route.ts
      status/route.ts
  components/
    film-studio.tsx
    media-frame.tsx          # img or video
    …
  lib/
    fal-server.ts            # server-only fal client + upload
    characters.ts / clips.ts / audio.ts
    media.ts / test-mode.ts / types.ts
    noobai-xl.ts
scripts/sadtalker_infer.py
scripts/anything_v5_infer.py
scripts/noobai_xl_infer.py
```

Do **not** invent a second app shell. Extend `FilmStudio` state and the matching step component.

---

## Important domain rules

### Characters

- Base generate: medium-gray clothes on a plain white background; Flux Dev (IP-Adapter if `referenceImage`). Character prompts tell every image model to keep the background white.
- Costumes: Flux General + IP-Adapter from base front.
- `voiceDescription` feeds ElevenLabs voice picking.
- Regenerations append `viewTakes` / `mediaTakes` / dialogue `takes`; left/right pager chooses which version is selected. Old takes stay until Accept (and remain browsable).
- If the look text, NPC outfit text, or reference photo changed since the shown views, regenerate does not lock to the previous front. It uses the current text and the current reference photo. Unchanged inputs still lock side/back to the current front.
- Character and costume model menus are independent. Stop aborts that request. The selected take records `model` and the card shows it. A saved password or fal key clears a stale unlock error.

### Produce

- MiniMax refs = cast costume/base front sheets.
- Clips are silent; dialogue is Step 4.
- `MediaFrame` must render both still posters and mp4 URLs.

### Audio

- TTS then SadTalker. Original `SceneClip.mediaUrl` untouched.
- Without `SADTALKER_ROOT`, keep TTS audio + original/face visual.

---

## UI / tech conventions

- Dev server port **3848** on `127.0.0.1`. Port 3847 is often held by a Cursor preview that still serves an older bundle.
- Base UI `Input` → `onValueChange`.
- `allowedDevOrigins: ["127.0.0.1"]` in `next.config.ts`.

---

## Docs maintenance (required)

1. Update **README.md** (features, pipeline, model I/O, secrets).
2. Update **this AGENTS.md**.
3. Prefer one commit that includes code + docs.

---

## Git remotes

- GitHub: `https://github.com/william06-23/AI-Short-Film-Maker.git`
- Commit and push here for the user’s GitHub repo. Never push `.env.local`.
