# Making the English version of an episode

The Chinese series (`episodes/epXX/`) is finished and voiced. Each English episode is a **separate copy**
(`episodes/epXX-en/`) with every user-facing string in natural English. The engine switches fonts, subtitle
chunking and the title/end cards automatically when the episode definition says `lang: 'en'`.

The finished reference is **`episodes/ref00-en/`** — diff it against `episodes/ref00/` to see the expected
depth of adaptation (narration rewritten as natural spoken English, Chinese-language examples replaced
with English ones, layout re-fitted, cues updated). Both come from a previous series (an LLM course): read
them for the depth of adaptation, not for content.

Read `docs/AUTHORING.md` for the engine API if you need to change layout code.

## 1. Set up

```bash
rsync -a --exclude audio --exclude script.md --exclude subtitles.srt --exclude tts_segments.json \
  --exclude tts_script.txt --exclude OUTLINE.md episodes/ep07/ episodes/ep07-en/
```

In `episode.js`: `id: 'ep07-en'`, add `lang: 'en'`, set `title` and `next` to the English titles (see below),
set `intro` to a speakable line (`'Episode seven: attention.'`), and **delete the `en:` field**.
If `next` contains symbols TTS can't say (μ, parentheses), also set `outro: 'Next time: scaling laws and mu P.'`.

## 2. What to translate

Everything a viewer sees or hears:

- every `S.beat('…')` narration string, scene `title`, and the `show:` notes;
- every on-screen string: `S.text`, `S.box`, `S.tokens`, table cells, bar/axis labels, `S.tex` `\text{…}`,
  braces, legends, `setText` targets, `fmt` functions (e.g. `'第 1 轮'` → `` `Round ${k}` ``), helper
  functions in `helpers.js`, comments *inside on-screen code listings*;
- Chinese number words: 万 = 10 thousand, 亿 = 100 million (`70 亿` → `7 billion`, `1.5 万亿` → `1.5 trillion`);
- Chinese punctuation inside strings (`：，（）“”`) → English punctuation;
- cross references: `第三集` → `episode 3` on screen / `episode three` in narration.

Keep: the beat structure (same scenes, same beats in the same order), the animation logic, scene ids,
and every computed number. Source-code comments may stay in Chinese.

**Adapt rather than transliterate.** When an example is about the Chinese language itself
(character-level prediction, Chinese tokenization, Chinese sentences), replace it with an equivalent
English example — and make sure anything computed from it (bar values, token counts, BPE merges, widths)
is still consistent. If the point is specifically about Chinese (e.g. "Chinese text needs more tokens"),
keep the Chinese example, give it an English gloss, and pass `{ cjkOk: true }` to those `text/box/tokens`
calls so the checker knows it is deliberate.

## 3. Narration style

- Natural spoken English for the series' audience (`docs/COURSE.md`), like a friendly science YouTuber: warm, clear,
  short sentences, active voice, "we" and "you". Rewrite sentences so they sound good *out loud*; do not
  translate word for word. Keep every technical point, number, caveat and correction from the Chinese.
- It will be read by TTS (an English voice). So:
  - math in words: "x squared", "the square root of d", "one over the square root of d", "e to the x",
    "theta", "W times x plus b"; never raw symbols like `√`, `Σ`, `^`, `≈`, `→`, `×` in narration;
  - no "e.g.", "i.e.", "vs.", "etc."; no parentheses or slashes; no markdown;
  - numbers as digits are fine ("50,257", "175 billion", "1.5 times"); say units in words ("gigabytes");
  - abbreviations that are said as letters are fine (GPU, MLP, KV cache, BF16, FP8). Write technical
    names normally (KV, GPT-2, tanh, SwiGLU, GELU, μP → "mu P"): `tools/pronounce.mjs` respells them for
    TTS only, so subtitles stay clean. Tell the lead about any other name you think TTS will mangle.
- `b.cue('…')` / `b.cue('…', { offset })` must be an **exact substring of the new narration**. Pick the
  English word where the visual should land. A missing cue throws at build time, so `check` will tell you.
- English runs a bit longer than Chinese. Beats longer than ~22 s are flagged; split them into two beats
  if needed (you may add a beat; keep the visuals of the original beat across the pair).

## 4. Layout

English strings are wider than Chinese ones. After translating, fix every overflow/overlap:
smaller `size`, `maxWidth` wrapping, `\n` line breaks, moving labels, widening boxes, or shorter wording.
Don't change the visual design otherwise. Fonts: `sans` = Avenir Next, `serif` = Charter (set
automatically by `lang: 'en'`).

## 5. Verify (must all pass before you report)

```bash
node tools/check.mjs ep07-en --snap
node -e "for (const f of require('fs').readdirSync('episodes/ep07-en').filter((x) => x.endsWith('.js'))) require('fs').readFileSync('episodes/ep07-en/' + f, 'utf8').split('\\n').forEach((l, i) => { if (/[\\u3400-\\u9fff\\u3000-\\u303f\\uff01-\\uff5e]/.test(l) && !/^\\s*\\/\\//.test(l) && !l.includes('cjkOk')) console.log(f + ':' + (i + 1) + ': ' + l.trim()); })"
```

- `check` prints `✓ no layout warnings` and no browser errors. It also warns about any Chinese left in
  narration or on screen.
- The grep prints nothing except source comments.
- Open **every** `out/snapshots/ep07-en/sheet_XX.jpg` and look: no clipped, overlapping or overflowing text,
  nothing covering the subtitle strip, labels next to the things they label.
- Don't edit `engine/`, `tools/`, `docs/` or any other episode, and never run `check.mjs` on a Chinese
  episode (it would overwrite its voiced exports with estimated timings). Don't run TTS or render MP4s.

## Titles and glossary

- English titles: take `title` from the Chinese episode's `en` field (the same as `en` in `docs/plan.json`), and `next`
  from the `en` of the following episode; the last episode has no `next`.
- Terms: use the standard English terms from the course material (`docs/notes/`), not a literal translation of the Chinese.
- A running glossary, if the series needs one, lives in `docs/COURSE.md`: follow it, and list any new terms you chose in
  your report so the lead can add them (you don't edit `docs/`).
