# Coursereel

**Turn course materials into 3Blue1Brown-style animated explainer videos, using the coding agent you already have.**

Drop in slides, PDFs, lecture notes, homework or past exams. Pick an agent (Claude Code, Codex, Gemini CLI or OpenCode), a model and a voice, then press **Start**. You get a series of narrated, subtitled 1080p MP4s, one per topic, plus a timed script for every episode.

[中文说明 · 课映](README.zh-CN.md)

**Demo:** [LLMs from Scratch](https://fenghaili.com/misc/resources/llm-learning/) is a 24-episode course made with this workflow, in Chinese (8 h 17 min) and English (11 h 27 min).

| Chinese narration | English narration |
|---|---|
| ![A frame from a Chinese episode: vectors and the dot product](docs/images/frame-zh.jpg) | ![A frame from an English episode: next-word probabilities](docs/images/frame-en.jpg) |

![The web UI](docs/images/ui-en.png)

---

## How it works

Each video is **code**. Every episode is a small JavaScript module for a deterministic SVG animation engine: narration beats plus the animation that goes with each beat. A coding agent writes that module, checks its own work against screenshots, and a renderer turns it into frames.

```mermaid
flowchart LR
  S[sources/<br>PDF · slides · notes] --> T[Transcribe<br><i>agent</i>]
  T --> P[Plan the series<br><i>agent</i>]
  P --> A{You approve<br>the plan}
  A --> W[Write episode<br><i>agent</i>]
  W --> C[Check<br>lint + screenshots]
  C --> F[Fact-check<br><i>second agent</i>]
  F --> X[Fix<br><i>agent</i>]
  X --> V[Voice-over<br>TTS + Whisper QA]
  V --> R[Render<br>Chromium → ffmpeg]
  R --> M[(MP4 + script<br>+ subtitles)]
```

1. **Transcribe.** One agent job per file or folder in `sources/` turns it into line-numbered Markdown in `docs/notes/`. Math goes to LaTeX and figures are described in text.
2. **Plan.** An agent writes `docs/PLAN.md` (one key idea per episode, with source line references) and `docs/COURSE.md`, a course-specific guide covering notation, colour meanings, the core derivations and how symbols are read aloud. **The run pauses here** until you approve the plan or ask for changes.
3. **Episodes.** The first episode is made alone and sets the visual style. The rest run in parallel, each going through these steps:
   - **write:** an agent writes `episodes/epXX/*.js`, runs the checker, and looks at every contact sheet of screenshots;
   - **check:** layout lint (overlaps, text outside the safe area, browser errors). If the check fails, an agent gets one chance to fix it;
   - **fact-check:** a second agent (optionally a different model) recomputes every example and checks every claim against the notes;
   - **fix:** the author applies the review. This happens before any audio is recorded, while beats can still change;
   - **voice:** one TTS clip per beat. Optionally Whisper transcribes every clip and bad clips are regenerated. The timeline then re-flows to the real audio lengths;
   - **render:** several headless Chromium workers step through the frames deterministically (unchanged frames are reused) and ffmpeg encodes the MP4 with burned-in subtitles.

Everything resumes. Stop at any point, press **Continue**, and finished steps are skipped.

## Quick start

You need **Node.js 20+**, **ffmpeg**, at least one **agent CLI** (signed in) and at least one **TTS**. Edge TTS is free.

```bash
git clone <this repo> coursereel
cd coursereel
npm run setup      # npm install + Playwright's Chromium
npm run doctor     # shows what is installed, with install commands for what is missing
npm start          # → http://localhost:4173  (players and videos are served on :4174)
```

In the browser: **New project** → drop your materials → choose agent, model and voice → **Start** → approve the plan → watch the episodes appear under **Videos**.

> Run each agent CLI once in a terminal and sign in before using it here: the pipeline runs them headless and cannot answer login prompts.

## Agents

| Agent | Install | Notes |
|---|---|---|
| [Claude Code](https://docs.claude.com/en/docs/claude-code/overview) | `npm i -g @anthropic-ai/claude-code` | Logs are the most readable (tool calls are shown live) and cost is reported per job. Models: `opus`, `sonnet`, `fable`, `haiku` or a full model id. |
| [Codex CLI](https://github.com/openai/codex) | `npm i -g @openai/codex` | Runs in its `workspace-write` sandbox in standard mode. Reasoning effort `low`…`xhigh`. |
| [Gemini CLI](https://github.com/google-gemini/gemini-cli) | `npm i -g @google/gemini-cli` | The model list comes from `gemini models list`. |
| [OpenCode](https://opencode.ai/docs/) | `curl -fsSL https://opencode.ai/install \| bash` | Many providers. The model list comes from `opencode models`, which includes free models. |

You can use a different agent or model for the fact-check than for writing. That catches more mistakes, because the reviewer did not share the author's reasoning.

**Agent permissions.** *Standard*: edits plus an allow-list of commands (Claude Code), the workspace sandbox (Codex), auto-edit (Gemini). *Full access*: no prompts at all; only use it inside a VM or container. Agents always work inside the project folder.

## Voices (TTS)

| Provider | Cost | Setup | Notes |
|---|---|---|---|
| **Edge TTS** | free | `pip install edge-tts` ([repo](https://github.com/rany2/edge-tts)) | Online, no key. Good Chinese and English neural voices. **Recommended to start.** |
| **macOS say** | free | built in | Offline. Robotic, but good for testing the pipeline. |
| **OpenAI-compatible** | paid, or free locally | `OPENAI_API_KEY`, or `OPENAI_TTS_BASE_URL` | OpenAI `gpt-4o-mini-tts` (supports a speaking-style prompt), or any `/v1/audio/speech` server, e.g. **[Kokoro-FastAPI](https://github.com/remsky/Kokoro-FastAPI)** (free, local: `OPENAI_TTS_BASE_URL=http://localhost:8880/v1`, model `kokoro`). |
| **Xiaomi MiMo** | paid | `MIMO_API_KEY` ([platform](https://platform.xiaomimimo.com/)) | Used for the demo course (voices 冰糖 / Mia). Supports a speaking-style prompt. |

Use **▶ Preview** in the UI to hear a voice before you start. Keys can be pasted under **API keys**. They are stored in `.env`, which is never committed and never sent back to the browser.

**Whisper QA (optional).** TTS sometimes adds babble at the end of a sentence or skips words. With `torch` and `transformers` installed (set `COURSEREEL_PYTHON` to the Python that has them), every clip is transcribed and compared with the script, and flagged clips are regenerated once. "Only suspicious clips" is much faster: it transcribes only clips spoken unusually slowly, which is how appended babble shows up.

## What to expect

Numbers from the demo course (24 episodes, MiMo voice, Claude Code / Codex):

- Episodes ran **10–25 minutes** in Chinese. English narration runs about 35% longer.
- An episode is one long agent session: it writes roughly 700–1,600 lines of animation code and inspects the screenshots. With Codex this took 15–20 minutes per episode, plus the fact-check and fix sessions.
- **Keep about 6 or fewer agents running in parallel.** Twenty at once used up a 5-hour subscription quota, twice.
- Rendering a 28-minute episode takes about 7 minutes with 5 workers on an idle laptop.
- The independent fact-check is worth it. Before it existed, 21 factual errors across 16 episodes were found only after voice-over, and every one meant re-recording audio.

Start with a small course (2–3 episodes) to calibrate time and cost with your agent and model.

## Command line

The UI drives the same pipeline as the CLI:

```bash
node pipeline/cli.mjs new linear-algebra --title "线性代数" --en "Linear Algebra" --style lecture --sources ~/Documents/la-course
node pipeline/cli.mjs run linear-algebra --agent claude --model sonnet --review-agent codex --tts edge --parallel 3
node pipeline/cli.mjs status linear-algebra
node pipeline/cli.mjs approve linear-algebra                     # or: --feedback "merge ep03 and ep04"
node pipeline/cli.mjs run linear-algebra                         # continue after approval
node pipeline/cli.mjs reset linear-algebra ep05 --from voice     # redo one episode from a step
```

Inside a project folder, the kit tools work on their own:

```bash
cd projects/linear-algebra
node tools/check.mjs ep03 --snap      # lint + a screenshot at the end of every beat → out/snapshots/ep03/
node tools/tts.mjs ep03 --provider edge --voice zh-CN-YunxiNeural
node tools/align-audio.mjs ep03 && node tools/check.mjs ep03 --timings
node tools/render.mjs ep03 --workers 4
node tools/tts.mjs --audition --provider edge   # every preset voice reads a few lines → out/audition/
```

Interactive preview: click **Open** next to an episode in the UI, or go to `http://localhost:4174/p/<project>/engine/player.html?ep=ep03` (space plays and pauses, ← and → seek).

## Repository layout

```
kit/            copied into every project: the engine, tools, reference episodes, authoring docs
  engine/       deterministic SVG animation engine (timeline, shapes, widgets, KaTeX, subtitles, player)
  tools/        check, render, tts (+ providers), align-audio, asr_qa.py (Whisper), pronounce
  docs/         AUTHORING.md (engine API + craft, read by agents), TRANSLATING.md
  episodes/     ref00 / ref00-en / ref07 reference episodes, smoke test
pipeline/       orchestration: agent adapters, runner, per-episode steps, doctor, CLI
prompts/        the briefs each agent receives (transcribe, plan, episode, fact-check, fix) + style and language rules
web/            local web UI (no build step) and its API server
projects/       your courses (git-ignored): sources, notes, episodes, audio, videos
```

Each project is a **copy** of `kit/`, so a finished course re-renders the same way even after the engine changes.

## Customizing

- **Briefs**: edit `prompts/*.md`. `prompts/styles/` holds the episode structure for *lecture* and *exam-review* (adding a style = adding a file and an entry in `pipeline/project.mjs`). `prompts/lang/` holds the narration rules per language.
- **Another agent harness**: add an adapter in `pipeline/agents.mjs` (binary, models, `build()` returning the headless command line).
- **Another TTS**: add a provider in `kit/tools/tts/providers.mjs` (`synth({ text, voice, style, model }) → audio bytes`).
- **Pronunciation fixes**: `kit/tools/pronounce.mjs` rewrites only the text sent to TTS, so subtitles keep the normal spelling.
- **Writing episodes by hand**: read `kit/docs/AUTHORING.md`, start from `kit/episodes/ref00/`.

More details, including lessons from making the demo course: [docs/HOW-IT-WORKS.md](docs/HOW-IT-WORKS.md).

## Security notes

- The server listens on `127.0.0.1` only. It rejects requests with a foreign `Host` header, and every API request must carry a custom header (CSRF guard).
- Episode code written by agents runs in the browser only on a **separate preview origin** (port 4174). That origin has no API, so a prompt injection hidden in course materials cannot drive the control API through the player. The preview server only serves `engine/`, `episodes/`, `out/` and `vendor/`; it never serves `.env`, `.coursereel/` or `sources/`.
- Agents run with file-system access in the project folder and can run commands. Use *standard* permissions on your own machine, and *full access* only inside a VM or container.
- API keys live in `.env` (mode 600). The UI can set them but never reads them back.
- Your course materials, generated episodes and videos stay in `projects/`, which is git-ignored. Check the license of the materials before you publish videos made from them.

## Troubleshooting

| Problem | Fix |
|---|---|
| A job fails right away, and its log asks you to log in | Run the agent CLI once in a terminal and sign in. |
| `Playwright Chromium` missing | `npx playwright install chromium` |
| Edge TTS "not installed" | `python3 -m pip install edge-tts`, or set `COURSEREEL_PYTHON` (under **API keys**) to the Python that has it |
| The check fails only under Codex | Its sandbox may block headless Chromium. Use *full access* inside a VM, or another agent for writing. |
| A step failed | Fix the cause (see the log in the UI) and press **Continue**: only unfinished steps run. Use *Redo from…* to repeat a finished step. |
| Windows | Untested; use WSL2. macOS and Linux are supported. |

```bash
npm test     # pipeline + web + engine tests (the end-to-end test needs macOS `say`)
```

## Credits

The animation engine, tools and workflow come from making *LLMs from Scratch*. Formula rendering by [KaTeX](https://katex.org/) (MIT). The visual style is inspired by 3Blue1Brown; this project is not affiliated with it.

## License

[MIT](LICENSE)
