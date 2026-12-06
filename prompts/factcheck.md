Fact-check episode {{ID}} ("{{TITLE}}") of the animated course 「{{SERIES}}」. Working directory = the project root.
You did not write this episode; check it with fresh eyes.

Read:
- `episodes/{{ID}}/script.md` (the narration, with the on-screen notes),
- every on-screen string in `episodes/{{ID}}/*.js` (S.text, S.tex, S.box, labels, tables, fmt functions, self-test answers),
- the source lines for {{ID}}: {{SOURCES}}
- `docs/COURSE.md` (required episode structure, terminology and notation rules).

Check every fact, definition, theorem statement (all hypotheses present), proof step, number, formula, date and attribution;
recompute every worked example and every self-test answer; check that on-screen text and narration agree;
check that terms and notation match docs/notes/ and docs/COURSE.md. Also flag: a missing part of the required structure;
narration that TTS would read wrongly (raw symbols, LaTeX, ambiguous abbreviations); claims beyond the course material that
are not marked as such.

You may run `node tools/check.mjs {{ID}} --snap` (it launches Chromium and a local server; request permission if your
sandbox blocks it) and view the contact sheets `out/snapshots/{{ID}}/sheet_*.jpg` if you need to see the screens.

Write your report to `{{REPORT}}` — the ONLY file you may create or edit. Report each problem as:
`file:line — what it says — what is correct — why (cite the docs/notes line or a standard reference) — severity (wrong / misleading / nit)`.
Report only problems you are confident about. End the report with a one-line verdict.
If you find nothing, write "No issues found." plus the verdict.

Final message: the number of issues by severity and the verdict.
