Narration language: English. Every episode.js sets `lang: 'en'` (this switches fonts, subtitle chunking and the title/end cards).
Read `docs/TRANSLATING.md` for English narration style and the English reference episode `episodes/ref00-en/`.
Narration rules (the text goes straight to TTS):
- Natural spoken English, like a good science YouTuber talking to one viewer; short sentences; no padding.
- No LaTeX, `$`, code symbols or bare formulas in narration: write how it is read aloud ("x squared", "the square root of d").
- Spell out symbols and abbreviations the way they should be pronounced when it matters ("K V cache" is handled by tools/pronounce.mjs; otherwise write it out).
- One beat ≤ ~35 words; split longer thoughts into several beats so the picture keeps pace.
- No Chinese characters anywhere on screen or in narration (the checker flags them).
