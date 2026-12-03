# AI Short Film Maker (Shortstage)

A web app for making **~10-minute short films** through a clear, visible pipeline — not social-media “reels.”

You plan cast and scenes first, generate short clips per scene, write a script for audio/lipsync, then watch and export.

Live app (when published via Cursor): see your Cursor app settings. Local default: [http://localhost:3847](http://localhost:3847).

### Windows: one-click start

1. Copy `Desktop - Start Shortstage.bat` to your Desktop (rename to `Start Shortstage.bat` if you like).
2. Double-click it.
   - Project path: `C:\Users\William\Downloads\AI-Short-Film-Maker`
   - **First time:** clones there if missing.
   - **Later:** runs `git pull` to update that folder, then starts the app.
3. Or double-click `Start Shortstage.bat` inside the project folder — that also pulls before `npm run dev`.

You do **not** need to clone again each time.

---

## Pipeline

| Step | Name | Model | What you do |
|------|------|-------|-------------|
| 1 | **Character design** | **Flux Dev** (+ IP-Adapter via Flux General) | Name each person, short card note, look (no clothes), voice. Defaults to **anime style**. Generate base turnaround in **medium-gray clothes**. Accept, then add **costumes** (base pictures are IP-Adapter references). Click any still to enlarge. **Done** collapses the finished cast card. |
| 2 | **Scene planning** | — | Design each scene: title, description, cast + costume. |
| 3 | **Generate & edit** | **MiniMax H3 Max** reference-to-video | Auto-suggested ~5s silent acting clips with cast/costume reference images. Generate / accept / regenerate / trim / cut. Timeline plays that scene’s clips. |
| 4 | **Audio & lipsync** | **ElevenLabs v4 TTS** + **SadTalker** (local) | Write the script. Generate builds voice audio + lipsync video per line. Original clips stay untouched. |
| 5 | **Export** | — | Watch the finished cut. Download is still a sample manifest until real render is wired. |

**Test mode** (top right): when on, every generate finishes instantly with sample output (no API calls).

---

## Secrets (important)

Never commit API keys.

1. Copy `.env.example` → `.env.local`
2. Set `FAL_KEY=…` (fal.ai key). `.env*` is gitignored; only `.env.example` (empty placeholders) is tracked.
3. Set `SHORTSTAGE_ACCESS_PASSWORD=…` to unlock host `FAL_KEY` from the UI.
4. Optional: `SADTALKER_ROOT=/path/to/SadTalker` for local lipsync ([OpenTalker/SadTalker](https://github.com/OpenTalker/SadTalker)).
5. For the published Cursor app, bind `FAL_KEY` and `SHORTSTAGE_ACCESS_PASSWORD` in Cursor Secrets.

If neither host key nor a visitor fal key is available, generate falls back to sample stand-ins (same as Test mode media).

Generate APIs only accept inline `data:` media (no arbitrary remote URLs forwarded to fal), and are rate-limited.

**Auth / keys:** Access password unlocks host `FAL_KEY` (failed tries + hourly host spend capped), or paste your own fal key (BYOK, session-only). Keep the app **private** while using the shared password.

## Where media is stored

Fal returns temporary CDN links after generation. Shortstage immediately downloads those results and stores them **in this browser’s IndexedDB** (`local-media:` refs), along with cast/scenes/clips/script. Closing the tab keeps your project on that device/browser; clearing site data removes it. There is no cloud project database yet.

---

## Model I/O reference

### 1. Flux Dev — `fal-ai/flux/dev` (+ IP-Adapter via `fal-ai/flux-general`)

Used for multi-view outfit / character reference sheets (front, side, back).

| | |
|--|--|
| **Inputs** | `prompt` (string, required). Optional size (`image_size`), steps, seed, guidance, `num_images`. **No image input on plain Flux Dev.** |
| **IP-Adapter** | When a reference or base front exists, Shortstage calls `fal-ai/flux-general` with `ip_adapters[]` (`image_url`, XLabs Flux IP-Adapter path, scale ~0.75) so costumes stay on-model. |
| **Prompt length** | Practical: keep under a few thousand characters; fal accepts long prompts but quality drops if overloaded. |
| **Accepts images?** | Dev: text only. General + IP-Adapter: yes (reference image URL / data URI uploaded server-side). |
| **Accepts audio?** | No. |
| **Outputs** | Still images (`images[].url`), JPEG/PNG. Fixed to 3 views per generate in this app. Not video. |

### 2. MiniMax H3 Max Reference-to-Video — `minimax/h3-max/reference-to-video`

Used for silent acting clips in Step 3.

| | |
|--|--|
| **Inputs** | `prompt` (required, 1–50 000 chars). `prompt_expansion_mode` (`disabled` / `balanced` / `quality`). Optional `reference_image_urls` (≤9), `reference_video_urls` (≤3, 2–15 s each), `reference_audio_urls` (≤3), total refs ≤12. Optional `image_url` / `end_image_url` / middle frame. `duration` **customizable ~0.92–15 s** (default 5). `resolution` 480P / 768P / 1080P. `aspect_ratio` adaptive or common ratios. |
| **Accepts images?** | Yes — subject refs + optional first/last frames. |
| **Accepts audio?** | Optional reference / target audio (not used for dialogue here; clips stay silent acting). |
| **Outputs** | One video file URL. Length follows `duration` (may run ~0.7 s longer). Shortstage defaults to **5 s** silent clips. |

### 3. ElevenLabs v4 TTS — `elevenlabs/tts/eleven-v4` (`model_id: eleven_v4`)

Used for dialogue voice audio in Step 4.

| | |
|--|--|
| **Inputs** | `text` (required; supports audio tags like `[excited]` and IPA). `voice` (name or ElevenLabs voice id; default Rachel). `stability`, `similarity_boost`, `language_code`, `output_format`, `seed`, `timestamps`, safety / normalization flags. |
| **Prompt / text length** | On the order of thousands of characters per request; Shortstage caps a line at ~5000. Output length follows the spoken text (not a fixed duration). |
| **Accepts images?** | No. |
| **Accepts audio?** | No (text → speech only). |
| **Outputs** | Audio file URL (default `mp3_44100_128`). Optional word/char timestamps. |

> Note: the older path name `fal-ai/elevenlabs/text-to-speech` is not the live v4 endpoint; Shortstage uses fal’s **`elevenlabs/tts/eleven-v4`** route, which is ElevenLabs model `eleven_v4`.

### 4. SadTalker — local lip-sync ([OpenTalker/SadTalker](https://github.com/OpenTalker/SadTalker))

Used after TTS to drive a talking-head (or still) from a face image + audio.

| | |
|--|--|
| **Inputs** | `source_image` (portrait / face still) + `driven_audio` (wav/mp3). Optional preprocess modes (`full`, still, etc.). |
| **Accepts images?** | Yes (required face/source image). |
| **Accepts audio?** | Yes (required driving audio — length of the line). |
| **Accepts text?** | No (text is converted by ElevenLabs first). |
| **Outputs** | MP4 talking video. Duration tracks the **audio length** (not a separately chosen video length). |
| **Hosting** | **Local only** in this project (`SADTALKER_ROOT` + `scripts/sadtalker_infer.py`). Not called on fal. If unset, TTS still runs and the original clip / face is kept as the visual. |

---

## Stack / dependencies

| Piece | Choice |
|-------|--------|
| Framework | **Next.js** 16 (App Router) |
| Language | **TypeScript** |
| UI | **React** 19, **Tailwind CSS** 4, **shadcn/ui** (Base UI) |
| Models | **@fal-ai/client** (server routes only) |
| Package manager | **npm** |

No database and no auth in-app yet.

---

## How to run locally

**Requirements:** Node.js 20+ (22 works), npm. Optional: a SadTalker checkout + checkpoints for lipsync.

```bash
git clone https://github.com/william06-23/AI-Short-Film-Maker.git
cd AI-Short-Film-Maker
cp .env.example .env.local   # then set FAL_KEY
npm install
npm run dev
```

Open [http://localhost:3847](http://localhost:3847).

```bash
npm run build
npm run start
npm run lint
```

---

## Suggested workflow

1. Turn on **Test mode** to click through without spending API credits.
2. Step 1 — cast → base gray → costumes → Done.
3. Step 2 — scenes + costumes.
4. Step 3 — generate silent clips, trim/reorder, play.
5. Step 4 — script → Generate → accept lines (needs `FAL_KEY`; SadTalker optional).
6. Step 5 — play / download manifest.

---

## Repo layout (short)

```
src/
  app/                 # Next.js routes + api/generate/*
  components/          # Pipeline UIs + shadcn ui/
  lib/                 # Types, fal-server, generators, test mode
scripts/
  sadtalker_infer.py   # Local SadTalker wrapper
.env.example           # Placeholder only — no secrets
AGENTS.md
README.md
```

---

## License

See [LICENSE](./LICENSE).
