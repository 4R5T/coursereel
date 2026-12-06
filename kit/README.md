# Project kit

This folder is copied into `projects/<name>/` for every new course. The pipeline then fills it in:

```
course.json        series name, references line, narration language, style, TTS choice
sources/           your materials (as uploaded)
docs/notes/        transcribed sources, line-numbered
docs/PLAN.md       episode plan · docs/plan.json (machine-readable) · docs/COURSE.md (course guide)
docs/AUTHORING.md  engine API and craft — every agent reads it
episodes/epXX/     episode code + exported script.md, subtitles.srt, tts_segments.json, audio/
work/reviews/      fact-check reports · work/tips/ lessons authors leave for each other
out/               MP4s, snapshots (contact sheets), auditions
.coursereel/       pipeline state, briefs, logs, agent results
engine/ tools/ vendor/ tests/   the engine and tools (a frozen copy, so this course always renders the same way)
```

When a run finishes, this README is replaced by the project's episode table.

Commands (run inside the project folder):

```bash
node tools/check.mjs ep01 --snap          # build + lint + screenshots → out/snapshots/ep01/
node tools/tts.mjs ep01                    # voice-over (provider from course.json, or --provider edge|say|openai|mimo)
node tools/align-audio.mjs ep01            # real clip lengths → timings.json + narration.wav
node tools/check.mjs ep01 --timings        # re-export script/subtitles with real timing
node tools/render.mjs ep01 --workers 4     # → out/EP01-<title>.mp4
node --test tests/*.test.mjs               # engine tests
```
