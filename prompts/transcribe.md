You are transcribing course material for an animated video course 「{{SERIES}}」. Working directory = the project root.

Source to transcribe: `sources/{{SOURCE}}` ({{SOURCE_KIND}}).
Write the transcription to: `{{OUTPUT}}`.

Purpose: these notes are the single source of truth that later authors will use to make the videos.
Later documents will cite them by LINE NUMBER, so accuracy and stable, short lines matter more than prose.

## Transcription rules

1. Faithful, complete transcription. Transcribe everything that carries content: definitions, theorems, lemmas,
   proofs (every step), examples, worked computations, code, remarks, problem statements, solutions, key figures.
   Skip only navigation chrome (menus, "Back to contents", page furniture, point values).
2. Keep the source's exact wording for every term, theorem name and piece of notation. Do not translate.
   Do not "modernise" notation. If the source uses a symbol, keep that symbol.
3. Math in LaTeX: inline `$...$`, display `$$...$$` on their own lines. Text extraction mangles math
   (lost subscripts, missing ⊆/≤, broken arrows), so for typed PDFs render pages to images
   (`pdftoppm -r 110 -png <pdf> work/tmp/<name>/p`) and look at them to get symbols right.
   For handwritten or scanned pages, look at every page image; never guess from context alone.
   For HTML pages read the HTML; for slides read every slide; for video lessons use the transcript/captions if present.
4. Source markers: before the content of each page/slide/section put a line `<!-- src: <file name> p.<N> -->`.
   Use `##` headings for each lecture / chapter / problem set / exam, `###` for sub-parts, so the file is navigable.
5. One idea per line. Keep lines ≤ ~160 characters; put each definition, theorem statement, proof step,
   list item and equation on its own line. No hard-wrapping mid-sentence.
6. Uncertainty: unreadable → `[illegible]`; a best guess → `[?guess]`. Figures/diagrams → a line
   `[figure: ...]` describing what is drawn with all labels, arrows and numbers, precisely enough to redraw it.
7. Do NOT correct the source silently. If something looks wrong (typo, wrong sign, missing hypothesis),
   transcribe it as written and add the next line `> [transcriber note: ...]` explaining the suspected issue.
   Add no other commentary, background, or solutions of your own.
8. If the source is large, you may split the output into several files named `{{OUTPUT_STEM}}-1.md`, `{{OUTPUT_STEM}}-2.md`, …
   (each ≤ ~1500 lines) instead of one file.
9. End each file with `## Transcription log`: pages covered, count of `[illegible]`/`[?]` spots, transcriber notes.

## Hard limits
- Create/edit ONLY your output file(s) under `docs/notes/`, plus scratch files inside `work/tmp/`.
- Do not touch `sources/`, `engine/`, `tools/`, `episodes/`, or other notes files. Do not install anything.

## Final message
Each file written + its line count; every `[illegible]`, `[?]` and transcriber note (file:line); anything you could not do.
