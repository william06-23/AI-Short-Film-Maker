# AI Short Film Maker (Shortstage)

A web app for making **~10-minute short films** through a clear, visible pipeline — not social-media “reels.”

You plan cast and scenes first, generate short clips per scene, write a script for audio/lipsync, then watch and export.

Live app (when published via Cursor): see your Cursor app settings. Local default: [http://127.0.0.1:3848](http://127.0.0.1:3848). Do not use port 3847 — Cursor often keeps an old preview there.

### Windows: one-click start

Double-click `Start Shortstage.bat` in the project folder. It uses relative paths (`%~dp0`), runs `git pull` when this folder is a git checkout, installs deps if needed, then starts the app.

---

## Pipeline

| Step | Name | Model | What you do |
|------|------|-------|-------------|
| 1 | **Character design** | **Anything V5 local (free)** (default), **NoobAI XL V-Pred (local)**, **Anything V5 online (cheap)**, **Flux (mid price)**, **Flux 2 Pro (expensive)**, or **Flux 2 Pro + Kontext (expensive)** | Full-width cast cards. Upload and/or generate front/side/back. **Lead** = gray base + costumes; **NPC** = one outfit. Text required. Generated sheets ask for a plain white background. Anything V5 and Flux can use a reference photo (IP-Adapter). NoobAI XL V-Pred is text-only and uses v-prediction. Character and costume each have their own model menu. Flux 2 Pro draws the base character. Flux 2 Pro + Kontext is for costume swaps (Kontext is only recommended for costumes). **Stop** cancels a character or costume generation. Each take shows the model that made it. Saving the access password or fal key clears a leftover unlock warning. |
| 2 | **Scene planning** | — | Design each scene: title, description, cast + costume. |
| 3 | **Generate & edit** | **Vidu Q2** (default) or **MiniMax H3 Max** | Silent acting clips from cast refs. Duration is per-clip; Vidu resolution defaults to **520p** (~480). Switch models in **Models**. |
| 4 | **Audio & lipsync** | **ElevenLabs v4 TTS** + **SadTalker** (local) | Write the script. Generate builds voice audio + lipsync video per line. |
| 5 | **Export** | — | Watch the finished cut. Download is still a sample manifest until real render is wired. |

**Test mode** (top right): when on, every generate finishes instantly with sample output (no API calls).

---

## Secrets (important)

Never commit API keys.

1. Copy `.env.example` → `.env.local`
2. Set `FAL_KEY=…` (fal.ai key). `.env*` is gitignored; only `.env.example` (empty placeholders) is tracked.
3. Set `SHORTSTAGE_ACCESS_PASSWORD=…` to unlock host `FAL_KEY` from the UI.
4. Optional: `SADTALKER_ROOT=/path/to/SadTalker` for local lipsync ([OpenTalker/SadTalker](https://github.com/OpenTalker/SadTalker)).
5. Local Anything V5 (the default character model): `ANYTHING_V5_PYTHON` (CUDA env), `ANYTHING_V5_CHECKPOINT` (`anything-v5.safetensors`), and `ANYTHING_V5_IP_ADAPTER` (folder with `models/ip-adapter_sd15.safetensors` and `models/image_encoder/`). It does not use `FAL_KEY`. When `SHORTSTAGE_ACCESS_PASSWORD` is set, Generate still asks for that password. Fal Anything V5 and Flux still need `FAL_KEY`.
6. Local NoobAI XL V-Pred: `NOOBAI_XL_CHECKPOINT` (`NoobAI-XL-Vpred-v1.0.safetensors`). Python uses `NOOBAI_XL_PYTHON` or, if that is empty, `ANYTHING_V5_PYTHON`. The scheduler is Euler with `prediction_type=v_prediction`.
7. For the published Cursor app, bind `FAL_KEY` and `SHORTSTAGE_ACCESS_PASSWORD` in Cursor Secrets.

If neither host key nor a visitor fal key is available, generate falls back to sample stand-ins (same as Test mode media).

Generate APIs only accept inline `data:` media (no arbitrary remote URLs forwarded to fal), and are rate-limited.

**Auth / keys:** Access password unlocks host `FAL_KEY` (10 failed tries per hour, plus hourly host spend caps), or paste your own fal key (BYOK, session-only). If `SHORTSTAGE_ACCESS_PASSWORD` is empty, the host key is used without a password. If `FAL_KEY` is also empty, the unlock button stays locked and the card asks for your own fal key. Keep the app **private** while using the shared password.

## Where media is stored

Fal returns temporary CDN links after generation. Shortstage immediately downloads those results and stores them **in this browser’s IndexedDB** (`local-media:` refs), along with cast/scenes/clips/script. Closing the tab keeps your project on that device/browser; clearing site data removes it. There is no cloud project database yet.

---

## Model I/O reference

### 1. Anything V5 local — `anything-v5.safetensors` (default)

SD 1.5 checkpoint on the machine’s CUDA GPU. Same weights Shortstage otherwise sends to fal (`genai-archive/anything-v5`).

| | |
|--|--|
| **Inputs** | Prompt, 512×768, 28 steps, guidance 7, Euler A, CLIP skip 2. Optional reference image (IP-Adapter scale 0.75 on the seeded view, 0.85 on side/back). |
| **Prompt length** | CLIP keeps about 77 tokens. The local prompt leads with the look and outfit; longer text is cut off. |
| **Accepts images?** | Yes, optional. Without a reference it is text-only. Side and back lock to the front from the same generate. |
| **Accepts audio?** | No. |
| **Outputs** | PNG stills, one per requested view, returned as data URIs and stored in this browser. |
| **Hosting** | `scripts/anything_v5_infer.py` via `ANYTHING_V5_PYTHON`. One GPU job at a time. The same checkpoint can still be sent to fal from the Models menu (**Anything V5 online (cheap)**). |

### 2. NoobAI XL V-Pred 1.0 — `NoobAI-XL-Vpred-v1.0.safetensors`

SDXL v-prediction checkpoint ([Laxhar/noobai-XL-Vpred-1.0](https://huggingface.co/Laxhar/noobai-XL-Vpred-1.0)) on the same CUDA GPU. The sampler is Euler with `prediction_type=v_prediction` and `rescale_betas_zero_snr`.

| | |
|--|--|
| **Inputs** | Prompt, 832×1216, 28 steps, guidance 5, Euler, v-prediction. Negative prompt and quality-tag prefix follow the model card. |
| **Accepts images?** | Text only. A reference photo is not sent to this checkpoint. |
| **Accepts audio?** | No. |
| **Outputs** | PNG stills, one per requested view. |
| **Hosting** | `scripts/noobai_xl_infer.py`. Shares the local GPU queue with Anything V5. |

### 3. Flux Dev — `fal-ai/flux/dev` (+ IP-Adapter via `fal-ai/flux-general`)

Used for multi-view outfit / character reference sheets (front, side, back).

| | |
|--|--|
| **Inputs** | `prompt` (string, required). Optional size (`image_size`), steps, seed, guidance, `num_images`. **No image input on plain Flux Dev.** The server appends the anime style line after the prompt. It is not shown in the text box. |
| **IP-Adapter** | When a reference or base front exists, Shortstage calls `fal-ai/flux-general` with `ip_adapters[]` (`image_url`, XLabs Flux IP-Adapter path, scale ~0.75) so costumes stay on-model. |
| **Prompt length** | Practical: keep under a few thousand characters; fal accepts long prompts but quality drops if overloaded. |
| **Accepts images?** | Dev: text only. General + IP-Adapter: yes (reference image URL / data URI uploaded server-side). |
| **Accepts audio?** | No. |
| **Outputs** | Still images (`images[].url`), JPEG/PNG. Fixed to 3 views per generate in this app. Not video. |

### 4. Flux 2 Pro — `fal-ai/flux-2-pro` (+ Kontext costume edits)

Two menu choices. Both draw the base character (and an NPC’s single outfit) with Flux 2 Pro. Side and back use `fal-ai/flux-2-pro/edit` on the front so the turnaround stays the same person.

| | |
|--|--|
| **Flux 2 Pro (expensive)** | Base, NPC, and costumes stay on Flux 2 Pro. A costume edits the accepted base (`fal-ai/flux-2-pro/edit`). |
| **Flux 2 Pro + Kontext (expensive)** | Base and NPC still use Flux 2 Pro. A lead costume is an edit of the accepted base through `fal-ai/flux-kontext/dev` (28 steps, guidance 2.5, `resolution_mode: match_input`). |
| **Size** | `portrait_4_3` for Flux 2 Pro. Kontext matches the source image. |
| **Style** | The server appends the anime style line after the prompt. It is not shown in the text box. |
| **Accepts images?** | Front can start from a reference photo via the edit endpoint. Costumes need the accepted base front. |
| **Outputs** | JPEG stills, one per requested view. |

### 5. MiniMax H3 Max Reference-to-Video — `minimax/h3-max/reference-to-video`

Used for silent acting clips in Step 3.

| | |
|--|--|
| **Inputs** | `prompt` (required, 1–50 000 chars). `prompt_expansion_mode` (`disabled` / `balanced` / `quality`). Optional `reference_image_urls` (≤9), `reference_video_urls` (≤3, 2–15 s each), `reference_audio_urls` (≤3), total refs ≤12. Optional `image_url` / `end_image_url` / middle frame. `duration` **customizable ~0.92–15 s** (default 5). `resolution` 480P / 768P / 1080P. `aspect_ratio` adaptive or common ratios. |
| **Accepts images?** | Yes — subject refs + optional first/last frames. |
| **Accepts audio?** | Optional reference / target audio (not used for dialogue here; clips stay silent acting). |
| **Outputs** | One video file URL. Length follows `duration` (may run ~0.7 s longer). Shortstage defaults to **5 s** silent clips. |

### 6. ElevenLabs v4 TTS — `elevenlabs/tts/eleven-v4` (`model_id: eleven_v4`)

Used for dialogue voice audio in Step 4.

| | |
|--|--|
| **Inputs** | `text` (required; supports audio tags like `[excited]` and IPA). `voice` (name or ElevenLabs voice id; default Rachel). `stability`, `similarity_boost`, `language_code`, `output_format`, `seed`, `timestamps`, safety / normalization flags. |
| **Prompt / text length** | On the order of thousands of characters per request; Shortstage caps a line at ~5000. Output length follows the spoken text (not a fixed duration). |
| **Accepts images?** | No. |
| **Accepts audio?** | No (text → speech only). |
| **Outputs** | Audio file URL (default `mp3_44100_128`). Optional word/char timestamps. |

> Note: the older path name `fal-ai/elevenlabs/text-to-speech` is not the live v4 endpoint; Shortstage uses fal’s **`elevenlabs/tts/eleven-v4`** route, which is ElevenLabs model `eleven_v4`.

### 7. SadTalker — local lip-sync ([OpenTalker/SadTalker](https://github.com/OpenTalker/SadTalker))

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

**Requirements:** Node.js 20+ (22 works), npm. Default character images need the local Anything V5 checkpoint and a CUDA PyTorch env (`ANYTHING_V5_*` in `.env.local`). Optional: a SadTalker checkout + checkpoints for lipsync. Fal models still need `FAL_KEY`.

```bash
git clone https://github.com/william06-23/AI-Short-Film-Maker.git
cd AI-Short-Film-Maker
cp .env.example .env.local   # then set FAL_KEY
npm install
npm run dev
```

Open [http://127.0.0.1:3848](http://127.0.0.1:3848).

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
  anything_v5_infer.py # Local Anything V5 character sheets
.env.example           # Placeholder only — no secrets
AGENTS.md
README.md
```

---

## License

See [LICENSE](./LICENSE).
