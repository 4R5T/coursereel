A fact-checker (who did not see the author's reasoning) reviewed episode {{ID}} ("{{TITLE}}") of the animated course
「{{SERIES}}」. Working directory = the project root. Its report is in `{{REPORT}}`.

You are the episode's editor. Read `docs/AUTHORING.md` §3 (timing model) if you need it, then `episodes/{{ID}}/`.
For each issue in the report: verify it yourself against docs/notes/ and docs/COURSE.md. If it is right, fix the narration
and/or the on-screen text (keep them consistent; keep b.cue() strings matching the narration). If you are sure it is wrong,
leave it and say why in your final message. The audio has NOT been recorded yet, so you may still add, remove, split or
reorder beats.

Only edit files in `episodes/{{ID}}/`. Re-run `node tools/check.mjs {{ID}} --snap` (request permission if your sandbox
blocks it) until zero browser errors and zero layout warnings, and look at every contact sheet you changed.

Final message: one line per issue (fixed / rejected + reason), the new duration, anything still uncertain.
