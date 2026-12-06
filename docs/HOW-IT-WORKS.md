# How it works

This page explains the moving parts and the lessons behind the defaults. Read it if you want to change the pipeline or
drive the agents yourself instead of using the UI.

## The engine: a video is a program

An episode is `episodes/epXX/episode.js` plus a few `part*.js` files. Each scene is a list of **beats**:

```js
S.beat('先写出点积的定义……', (b) => {
  b.write(formula);
  b.cue('对应位置相乘');   // jump to the moment the narration says these words
  b.indicate(term);
});
```

- The engine can compute the frame at any time *t*, so rendering is deterministic: Playwright steps through the frames with
  several Chromium workers in parallel, reuses frames where nothing changed, and pipes JPEGs to ffmpeg.
- Before voice-over, beat lengths are estimated (≈ 4.2 Chinese characters/s). After TTS, `align-audio.mjs` measures every
  clip and writes `timings.json`; the timeline re-flows so each beat lasts as long as its audio, and animations stay
  synchronised because they are positioned relative to the beat (and to `b.cue` words).
- `check.mjs` builds the episode in headless Chromium, lints every beat's last frame (overlapping text, content outside the
  safe area, browser errors, overly long beats) and exports `script.md`, `subtitles.srt` and `tts_segments.json`.
  `--snap` adds a screenshot per beat and 3×3 contact sheets. Agents are required to look at every sheet.
- Course-level text (series name, the "References" line on the end card, optional module prefixes) comes from
  `course.json`, so the engine never needs per-course edits.

Full API: [`kit/docs/AUTHORING.md`](../kit/docs/AUTHORING.md).

## The pipeline

`pipeline/runner.mjs` runs one project. Its state lives in `projects/<name>/.coursereel/state.json` (written only by the runner;
the UI polls it). Agent briefs, logs and final messages are kept in `.coursereel/briefs`, `.coursereel/logs` and `.coursereel/results`.

| Stage | What runs | Output | Skipped when |
|---|---|---|---|
| transcribe | one agent per top-level item of `sources/` (Markdown/text files are copied) | `docs/notes/*.md` | the notes file exists |
| plan | one agent; retried once if `plan.json` is invalid | `docs/PLAN.md`, `docs/plan.json`, `docs/COURSE.md` | done |
| approve | the run stops in *waiting*; approval or feedback is written to `.coursereel/approval.json` | — | approved, or auto-approve |
| episodes | per episode: author → check → fact-check → fix → voice → render | `out/EPxx-<title>.mp4` | each step is skipped once done |
| finish | — | `README.md` with the episode table | done |

Concurrency: agent jobs share one semaphore (*Agents in parallel*); voice and render share another with a limit of 1,
because Whisper and rendering compete for the same CPU/GPU (running them together made Whisper ~4× slower). With *pilot*
on, the first episode is written, checked and reviewed alone; later briefs point to it as the style reference.

Every author also leaves engine lessons in `work/tips/<id>.md`; later briefs include them, so authors stop repeating each
other's mistakes.

Agents are spawned as child processes in the project folder (`pipeline/agents.mjs` builds the headless command line for
each harness). Stopping sends SIGTERM to the runner, which kills its children and records the interrupted steps as
pending; the next run picks them up.

## Lessons behind the defaults

These come from producing a 24-episode course in two languages (and two later exam-review courses).

- **Fact-check before voice-over, with fresh eyes.** Translating the finished Chinese course into English surfaced 21
  factual errors across 16 episodes, all of which had to be re-voiced and re-rendered. A reviewer that did not see the
  author's reasoning — ideally a different model — catches these cheaply while beats can still be added or split.
- **After voice-over, never add, remove, split or reorder beats.** Audio clip ids are derived from beat positions; text
  edits within a beat are fine (the manifest regenerates exactly the clips whose text changed).
- **One key idea per episode; length is whatever it takes.** Padding is worse than a 12-minute episode.
- **Concrete before abstract.** Work a tiny numeric example on screen before the general formula, every time.
- **Parallelism has a cost ceiling.** Twenty simultaneous agent sessions exhausted a 5-hour subscription quota twice;
  about six is a good maximum.
- **TTS needs QA.** MiMo occasionally appended babble or read very slowly: ~1.5% of English clips, ~1 in 3,000 Chinese
  clips. Whisper-small catches it; for Chinese, its output (traditional characters, homophones, digits) makes "mismatch"
  flags mostly false alarms — "extra speech" flags are the real ones. Transcribing only clips slower than 0.9× the episode
  median finds appended babble at a fraction of the cost.
- **Rate limits are per process.** MiMo allows ~100 requests/min per process; the provider stays at 90 and backs off on
  429/5xx. If you run several TTS processes, keep the total concurrency below the limit.
- **Respell for TTS, not for subtitles.** `tools/pronounce.mjs` rewrites only what is sent to TTS ("KV" → "K V",
  "GRPO" → "G-R-P-O"); each rule was verified by transcribing the TTS output.
- **Sync check:** each beat's speech should start ~0.16 s after the beat starts, and drift must not accumulate over an
  episode.

## Driving it by hand

You can skip the pipeline and work like the original course did: open an agent session inside a project folder and give
it the brief from `prompts/episode.md` with the placeholders filled in (the pipeline writes every rendered brief to
`.coursereel/briefs/`, which is a good starting point). Then:

```bash
node tools/check.mjs ep03 --snap                       # until clean; read out/snapshots/ep03/sheet_*.jpg
node tools/tts.mjs ep03                                 # provider from course.json → "tts", or --provider …
python3 tools/asr_qa.py ep03 --suspect 0.9              # optional; then: node tools/tts.mjs ep03 --redo id1,id2
node tools/align-audio.mjs ep03 && node tools/check.mjs ep03 --timings
node tools/render.mjs ep03 --workers 5
```

Always pass `--timings` to `check.mjs` for a voiced episode, otherwise the exported script and subtitles fall back to
estimated timing.

## English versions

`kit/docs/TRANSLATING.md` describes adapting a finished episode into English as a separate episode `epXX-en`
(`lang: 'en'`): narration rewritten as natural spoken English rather than translated word for word, language-specific
examples replaced, layout re-fitted. `tools/tts.mjs all-en` and `tools/render-all.mjs --lang en` handle the batch.
