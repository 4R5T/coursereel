Episode {{ID}} ("{{TITLE}}") of the animated course 「{{SERIES}}」 does not pass the automatic check yet.
Working directory = the project root.

Output of `node tools/check.mjs {{ID}}`:
```
{{CHECK_OUTPUT}}
```

Fix every browser error and layout warning in `episodes/{{ID}}/` (read `docs/AUTHORING.md` §4.1 and §7 for the safe area and
common pitfalls). Do not change the content or narration unless a warning requires it (e.g. a beat that is too long must be split).
Only edit files in `episodes/{{ID}}/`. Re-run `node tools/check.mjs {{ID}} --snap` (request permission if your sandbox blocks it)
until it is clean, then look at the contact sheets `out/snapshots/{{ID}}/sheet_*.jpg` of the scenes you changed.

Final message: what you changed, and the final check result.
