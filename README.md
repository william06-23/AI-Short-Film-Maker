# AI Short Film Maker (Shortstage)

A web app for making **~10-minute short films** through a clear, visible pipeline — not social-media “reels.”

You plan cast and scenes first, generate short clips per scene, write a script for audio/lipsync, then watch and export. Media generation is currently **sample / stand-in** until real image, video, and voice models are wired.

Live app (when published via Cursor): see your Cursor app settings. Local default: [http://localhost:3847](http://localhost:3847).

---

## Pipeline

| Step | Name | What you do |
|------|------|-------------|
| 1 | **Character design** | Name each person, short card note, look (no clothes), voice preset/description. Generate base turnaround in **medium-gray clothes**. Accept, then add **costumes** (base pictures are passed in). **Done** collapses the finished cast card. |
| 2 | **Scene planning** | Design each scene: title, description, cast. After picking a character, pick their **costume** (or base gray) in the dropdown beside them. |
| 3 | **Generate & edit** | Pick a scene on the left. Auto-suggested ~4–5s clips with cast/costume context. Spoken dialogue is **not** here — it comes in Step 4. Generate / accept / regenerate / trim / cut. Bottom timeline plays **that scene’s generated clips in order**; drag edges to crop, ◀ ▶ to reorder. |
| 4 | **Audio & lipsync** | Write the whole script in one place (scene + clip + character + line). **Generate script** builds lipsync video + audio for every complete line. Review below: accept or regenerate per line. Original clips are kept. Import background music; tune pitch/volume. |
| 5 | **Export** | Watch the finished cut (no edit timeline). **Download** (sample export list until real render is wired). |

**Test mode** (top right): when on, every generate finishes instantly with sample output so you can click through the workflow.

---

## Features (current)

- Fixed left taskbar for all pipeline steps
- Character base → costume flow with optional reference upload
- Compact cast grid (~3 cards visible) with small base/costume strips and a Cast header
- Compact scene rows with character + costume pickers
- Scene storyboard → compact clip cards (add/delete) with scene length in seconds
- NLE-style timeline (horizontal scroll, crop handles, side preview on play/click)
- Script-style audio step with batch generate + per-line review
- Export playback + download
- Test mode for instant fake generation

---

## Stack / dependencies

| Piece | Choice |
|-------|--------|
| Framework | **Next.js** 16 (App Router) |
| Language | **TypeScript** |
| UI | **React** 19, **Tailwind CSS** 4, **shadcn/ui** (Base UI primitives) |
| Icons | **lucide-react** |
| Package manager | **npm** |

Main runtime deps (see `package.json`): `next`, `react`, `react-dom`, `@base-ui/react`, `class-variance-authority`, `cn` / `clsx` / `tailwind-merge`, `lucide-react`, `shadcn`, `tw-animate-css`.

Dev: `typescript`, `eslint`, `eslint-config-next`, `tailwindcss`, `@tailwindcss/turbopack`, React type packages.

No database and no auth in-app yet. No paid model APIs are required for local sample mode.

---

## How to run locally

**Requirements:** Node.js 20+ (22 works), npm.

```bash
git clone https://github.com/william06-23/AI-Short-Film-Maker.git
cd AI-Short-Film-Maker
npm install
npm run dev
```

Open [http://localhost:3847](http://localhost:3847).

Other scripts:

```bash
npm run build   # production build
npm run start   # serve production build on 3847
npm run lint    # ESLint
```

---

## Suggested workflow for users

1. Turn on **Test mode** if you only want to exercise the UI.
2. Step 1 — create cast, generate base (gray clothes), accept, add costumes, mark **Done**.
3. Step 2 — design scenes; assign characters and costumes.
4. Step 3 — open a scene, generate clips, trim/reorder on the timeline, play the scene cut.
5. Step 4 — write the script, **Generate script**, accept/regenerate lines, optional music.
6. Step 5 — play the finished short and download.

---

## Repo layout (short)

```
src/
  app/                 # Next.js routes, layout, global CSS
  components/          # Pipeline UIs + shadcn ui/
  lib/                 # Types, steps, sample generators, test mode
AGENTS.md              # Guidance for coding agents working in this repo
README.md              # This file — keep updated as features land
```

For a deeper map of files and conventions, see **[AGENTS.md](./AGENTS.md)**.

---

## Status / roadmap notes

- Image / video / lipsync / TTS outputs are **placeholders** until real models are connected.
- Export download is a sample text manifest, not a rendered MP4 yet.
- Keep this README and `AGENTS.md` current whenever the pipeline or structure changes.

---

## License

See [LICENSE](./LICENSE).
