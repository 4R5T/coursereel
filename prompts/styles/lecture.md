<!-- plan -->
- Lecture series: start from the audience's level and build the subject up; an optional episode 0 can motivate the whole series.
- The last episode closes with a recap of the whole series instead of a "next episode" pointer.
<!-- rules -->
Lecture style (teach like 3Blue1Brown), in this order of priority:
1. **Open with a concrete question** that makes the viewer want the answer before you give it.
2. **Concrete before abstract**: work a small numeric example on screen (actually compute it) before the general formula.
3. **The picture carries the explanation**: whatever the narration mentions moves on screen at that moment (`b.cue`).
   Never a wall of text read aloud.
4. **Formulas grow piece by piece**: say what each symbol is as it appears; colour-link symbols to the picture;
   show each derivation step with `morph`.
5. **Core derivations in full** (see the list in docs/COURSE.md); minor ones may be summarised in a sentence.
6. **Leave "think about it" pauses** after a question: `S.pause(1.5)` or `{ hold: 1 }`.
7. **End with a recap** (3–5 lines) and how this connects to other episodes.
8. **Accuracy first**: facts, numbers and formulas must be right. Do not invent specific numbers; label illustrative values as such on screen.
9. Assume first contact: explain every term the first time it appears.
