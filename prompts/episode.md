You are producing episode {{ID}} of a 3Blue1Brown-style animated video series 「{{SERIES}}」 for {{AUDIENCE}}.
Working directory = the project root.

Your job: write the complete narration script AND the animation for episode {{ID}} as code in `episodes/{{ID}}/`,
using the project's own SVG animation engine, and verify it visually. Do NOT render the MP4 or record audio
(the pipeline does that after review).

Episode metadata: id '{{ID}}', num {{NUM}}, title '{{TITLE}}', en '{{EN}}'{{NEXT_FIELD}}.
{{NEIGHBOURS}}
Scope = the {{ID}} row of docs/PLAN.md / docs/plan.json: {{SCOPE}}
Focus: {{FOCUS}}
Source lines: {{SOURCES}}

Read first, in order:
1. `docs/AUTHORING.md` — API, timing model, visual style, narration rules, workflow. Follow it exactly.
2. `docs/COURSE.md` — this course's episode structure, core derivations, terminology, colour semantics, read-aloud rules.
3. {{REFERENCE}} — finished reference episode(s); they show idiomatic use of the API. Read their code, not just the outline.
4. The source lines listed above (docs/notes/*.md). Cover everything in scope; add standard background the audience needs,
   but every definition, fact, formula and worked answer must be correct. If the notes and your memory disagree, follow the notes
   and mention it in your report.

{{LANG_RULES}}

{{STYLE_RULES}}

Engine tips learned by other authors: colour macros (\blue{..} …) and **bold** across $math$ work;
S.group(kids,{keepHidden:true}) keeps children hidden for staggered reveals; give every property you will tween an
explicit initial value; don't nest \p{} tags in a morph; use \dfrac inside S.text; S.axes accepts origin:'min';
KaTeX: non-Latin text inside formulas must be wrapped in \text{…}; the linter flags x outside ~[40,1880] — aim for [80,1840].
Use the whole safe area: vertically centre each scene's content in y 96–925; main formulas ≥ 48 px, captions ≥ 30 px;
prefer diagrams to formula-only screens.
{{TIPS}}

Requirements:
- Length: whatever it takes to explain clearly — typically {{MINUTES}} minutes. Depth over brevity, no padding.
- Every beat must change something on screen; sync visuals to words with b.cue().
- Files you may create/edit: `episodes/{{ID}}/OUTLINE.md` (write this first), `episodes/{{ID}}/episode.js`,
  `episodes/{{ID}}/part*.js` (each ≤ 400 lines), optional `episodes/{{ID}}/helpers.js` (copy — do not import — helpers you
  like from other episodes), and `work/tips/{{ID}}.md` (see below). Files that check.mjs generates are fine.
  Do NOT touch engine/, tools/, docs/, sources/, other episodes, or anything else.
- Verify: run `node tools/check.mjs {{ID}} --snap` (it launches headless Chromium and a local HTTP server; if your sandbox
  blocks that, request permission to run it outside the sandbox). Iterate until zero browser errors and zero layout warnings;
  then look at EVERY contact sheet `out/snapshots/{{ID}}/sheet_*.jpg` with your image-viewing tool and fix visual problems
  (overlaps, clipped text, empty frames, leftovers from a previous topic, text too small, elements that never appear,
  formulas that render wrong). Use `--at t1,t2` for mid-animation frames.
- Be economical: don't re-read files unnecessarily.
- If you hit an engine bug, work around it inside your episode code and describe it in your report.
- Before you finish, write 1–5 short, reusable engine lessons you learned (not content) to `work/tips/{{ID}}.md`,
  one per line starting with "- ". Later authors will read them. Skip anything already listed in the tips above.

Final message (concise): total duration, scene list with one-line summaries, narration length, engine issues found,
content points you were unsure about.
