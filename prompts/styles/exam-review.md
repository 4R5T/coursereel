<!-- plan -->
- Exam review: group episodes by exam / topic in the order of the course. If the material contains practice exams or
  problem sets, add walkthrough episodes at the end that work through them grouped by method (not problem by problem),
  and list in `focus` which problems each episode uses as its worked example and self-test.
- The viewer attended the course and needs to rebuild concepts, proofs and problem types: accuracy first, problem types second, polish third.
<!-- rules -->
Exam-review style — every episode has this fixed structure, in this order, none may be missing:

| # | Part | Requirement |
|---|---|---|
| 1 | **A concrete problem** | Open with a specific question the viewer wants answered (ideally the kind the exam asks); don't answer yet |
| 2 | **A small example** | Actually walk through a tiny instance on screen |
| 3 | **Derivation** | Definitions → theorems → proofs/constructions, built step by step; core proofs complete (docs/COURSE.md), `morph` for each step |
| 4 | **Pitfalls** | 2–4 mistakes students make most often, each with a counterexample or a contrast picture |
| 5 | **Worked example** | One problem of the same type as the homework / practice exams (the brief names it), solved completely, the way an exam answer is written |
| 6 | **Recap** | 3–5 lines that could go straight onto a cheat sheet; links to other episodes |
| 7 | **Self-test** | 2–3 questions. Each: show the question → visible countdown, pause ~5 s (`S.pause(5)` or `{ hold: 5 }`) → reveal the short answer and key step |

Also: every displayed theorem carries its full hypotheses on screen; a displayed conclusion keeps its premises visible;
when a problem uses a different convention from the lectures, say so on screen; algorithms show their stopping condition.
Student submissions in sources/ (if any) may contain errors: never treat them as the answer key.
