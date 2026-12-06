# Authoring guide (everything you need to write an episode)

Each episode is a JS module played by the project's own SVG animation engine and rendered frame by frame to MP4.
**Reference implementation**: named in the author's brief (once the series' first episode is done, it becomes the reference). Until then use `episodes/ref00/` (Chinese), `episodes/ref00-en/` (English adaptation of the same episode) and `episodes/ref07/` (formula-heavy: `morph`, `helpers.js`, matrices). They come from a previous series (an LLM course): read them for API usage, not content.
Episode ids: `ep01`, `ep02`, … Optional module prefixes (two lowercase letters, e.g. `mt01`) are configured in `course.json` `modules`; a prefixed id changes the series line on the title/end cards and the MP4 output folder (`outDir`).

---

## 1. Commands

```bash
node tools/check.mjs ep07          # build + layout lint + export script / subtitles / TTS segments
node tools/check.mjs ep07 --snap   # also screenshot the end of every beat and build 3×3 contact sheets out/snapshots/ep07/sheet_XX.jpg
node tools/check.mjs ep07 --snap --scene proof        # snapshot one scene only
node tools/check.mjs ep07 --at 61.5,62.0,62.5         # screenshot arbitrary times (to see mid-animation frames)
node tools/render.mjs ep07         # render the MP4 — run by the pipeline only; episode authors never run it
```

check prints each scene's duration and character count, and reports: browser errors, content outside the safe area,
overlapping text, and beats whose narration is too long (> 22 s). It also exports `episodes/epXX/script.md`,
`subtitles.srt` and `tts_segments.json` (plus `tts_script.txt`); these are generated, never edit them by hand.
**Fix every error and warning**, then **look at every contact sheet**.
Never run `tools/render.mjs` or any TTS step: the pipeline renders and voices the episode after review.

---

## 2. File structure

```
episodes/ep07/
  episode.js     # export default { id, num, title, en, lang?, intro?, next?, outro?, scenes: [...] }
  part1.js ...   # each file exports some scene objects; ≤ 400 lines per file
  helpers.js     # (optional) this episode's own small widgets
  OUTLINE.md     # the outline, written first
```

The engine automatically prepends a title card (series line from `course.json` `series` · Episode N · title) and appends
an end card ("Next up · next" and the references line from `course.json` `refs`).

```js
// episode.js
import { hookScene, proofScene } from './part1.js';
export default {
  id: 'ep07', num: 7, title: '勾股定理', en: 'The Pythagorean Theorem',
  intro: '第七集，勾股定理。',        // title-card narration (optional)
  next: '余弦定理',                  // teaser on the end card
  scenes: [hookScene, proofScene /* ... */],
};
// English series: add lang: 'en', write title / intro / next in English and drop `en`.
// If `next` contains symbols TTS can't say, also set outro: 'Next time: …'.
```

```js
// a scene
export const proofScene = {
  id: 'proof',                  // unique, lowercase-with-dashes
  title: 'A proof by rearranging', // section label shown top-left
  build(S) {                    // S = scene builder
    const { C, A } = S;
    const eq = S.tex('\\p{a}{a^2} + \\p{b}{b^2} = \\p{c}{c^2}', { x: 960, y: 400, size: 72 });
    S.beat('Narration for this beat…', (b) => {
      b.write(eq);
    }, { show: '(optional) description of the visuals, for the script' });
  },
};
```

---

## 3. Timing model (the most important part)

- A scene is a sequence of **beats**: `S.beat(narration, b => {...animations...}, opts)`.
- Beat duration = max(estimated narration time + 0.45 s, end of the last animation + 0.25 s, opts.min (default 0.6)), plus opts.hold.
  Narration time is first estimated at 4.2 characters per second (English words are weighted by length); after voice-over it is
  replaced by the real audio duration (animation times relative to the beat start stay the same).
- Inside a beat, `b` has a **cursor** (seconds from the beat start, starting at 0):
  - `b.play(...anims, {dur})`: plays these animations **together** at the cursor; the cursor advances to the end of the longest one;
  - `b.with(...anims)`: plays at the cursor, but the cursor **does not move**;
  - shorthands: `b.fadeIn(el)`, `b.write(el)` etc. are equivalent to `b.play(A.xxx(el))`; add `{par: true}` to not advance the cursor;
  - `b.wait(sec)`, `b.at(sec)`: move the cursor;
  - `b.cue('a few words of the narration')`: jumps the cursor to the moment the narration reaches those words (proportional estimate;
    options `{ offset, occurrence }`). **Use it to sync the picture with the narration**;
  - `b.afterSay(offset)`: jumps the cursor to the end of the narration.
- Animations start at the cursor of the beat they are written in; they may run past the end of the beat (the beat extends automatically).
- `S.pause(sec)`: a silent pause beat.
- At the end of a scene everything fades out over 0.6 s (`cut: true` disables this). The next scene's elements must make their own entrance.

## 4. Elements

**Every element is created hidden** (opacity 0) and must be brought in with `fadeIn / write / create / add`
(the `show: true` option makes an element visible from the start). The coordinate system is 1920×1080 px, origin top-left.

### 4.1 Safe area and sizes

- Content must stay inside **x ∈ [80, 1840], y ∈ [96, 925]**. y > 925 is the subtitle band, y < 96 the section-title band.
- Body text ≥ 30 (34–48 recommended), headings 50–64, formulas 48–80, small notes 26–30. Few words on screen, and large.

### 4.2 Primitives (all return an El)

| Call | Description | Animatable props |
|---|---|---|
| `S.text(str, {x,y,size,color,weight,anchor,maxWidth,font,lh,align,bg,italic})` | Text. Mini markup: `$..$` inline math, `**bold**`, `{blue:coloured}`, `{bg-orange:highlighted}`, `` `code` ``, `\n` line break. anchor: `center` (default) `left` `right` `top` `bottom` `tl` `tr` `bl` `br` | x y scale rotate opacity color html (swap text) |
| `S.tex(latex, {x,y,size,color,anchor})` | Display formula (KaTeX). `\p{key}{...}` tags a part for `morph`; `\blue{..} \orange{..} \green{..} \red{..} \purple{..} \teal{..} \pink{..} \muted{..}` colour it (also `\yellow \brown \ink`; shortcuts `\R \E \softmax \argmax`) | same as above |
| `S.circle({x,y,r,fill,stroke,sw})`, `S.dot({x,y,r,fill})` | Circle, (x,y) is the centre | x y r fill stroke sw scale opacity |
| `S.rect({x,y,w,h,rx,fill,stroke,sw,dash})` | Rectangle, (x,y) is the **centre** | x y w h fill stroke sw |
| `S.line({x1,y1,x2,y2,stroke,sw,dash})` | Line segment (absolute coordinates) | x1 y1 x2 y2 stroke sw |
| `S.arrow({x1,y1,x2,y2,stroke,sw,head,bend,both,dash})` | Arrow; `bend` = curvature (±0.1–0.4) | x1 y1 x2 y2 bend stroke |
| `S.path({d,stroke,fill,sw})`, `S.curve({points,smooth,closed})`, `S.polygon({points})` | Path / polyline / smooth curve | d (interpolates only between identical structures), points |
| `S.arc({x,y,r,from,to})` | Arc, in degrees, 0° = right, counter-clockwise positive | from to |
| `S.group([els], {show, keepHidden})` | Group: members move/scale/fade together. **Members are visible inside the group; the group itself starts hidden**; with `keepHidden:true` members stay hidden (combine with `show:true` for one-by-one reveals) | the group's x y scale opacity |
| `S.tracker(v)` | Invisible number, driven by `b.to(T, {v: 3})`, used together with `S.always` | v |

Every El has: `el.w`, `el.h` (size), `el.x`, `el.y` (initial position), `el.boxAt(t)` (bounding box `{x,y,w,h,cx,cy}` at time t; use `b.now` for t),
`el.set({...})` (change the initial state), `el.put({...})` (only inside `S.always` updaters).

### 4.3 Widgets

| Call | Description |
|---|---|
| `S.box(label, {x,y,w?,h?,fill,stroke,size})` | Rounded box with a label; returns a group (`.rect`, `.label`) |
| `S.tokens(list, {x,y,size,colors,mono,childrenHidden})` | A row of chips; returns a group (`.chips[i]`). With `childrenHidden:true` each chip enters separately |
| `S.bars({x0,y0,w,h,labels,values,max,horizontal,colors,fmt,labelSize,valueSize})` | Bar chart (`x0,y0` = start of the baseline); the `values` and `colors` arrays can be tweened smoothly with `b.to`; `.slotCenter(i)` |
| `S.matrix({x,y,rows,cols,values,cell,gap,numbers,fmt,colorFn,bracket,childrenHidden})` | Matrix/vector of cells; returns a group: `.cells[i][j]` (each cell supports `b.to(cell,{v:..})`, `{fill:..}`, `{textColor:..}`, `{text:'…'}`; once a cell's fill has been tweened, its colour no longer follows v), `.rangeBox(i0,j0,i1,j1)` |
| `S.axes({x0,y0,w,h,xr,yr,xTicks,yTicks,xLabel,yLabel,grid,xTickFmt,yTickFmt,origin})` | Axes; returns a group: `.toX(v) .toY(v) .pt(x,y)`, `.plot(fn,{from,to,stroke})` (returns a curve, needs `create`), `.sample(fn)` (point list, usable as a `curve`'s `points`). Axes are drawn at 0 by default; `origin:'min'` draws them at the lower-left corner (for log plots) |
| `S.net({x,y,w,h,layers:[3,4,2],r,childrenHidden})` | Fully connected network diagram, `.nodes[l][i]`, `.edges[l][i][j]` |
| `S.brace({x1,y1,x2,y2,label,flip})` | Curly brace (bulges toward the left normal of the segment by default; `flip` reverses it) |
| `S.code(src, {x,y,size})` | Code block (Python highlighting) |
| `S.table(rows, {x,y,size})` | Table (rows[0] is the header), `.cells[r][c]`, `.rowBox(r)` |
| `S.frameBox(box, {stroke,pad})` | Rectangle around a bounding box |
| `S.row(els, {x,y,gap})`, `S.column(els, {x,y,gap})`, `S.placeCenter(el,cx,cy)`, `S.unionBox(boxes)` | Build-time layout |

### 4.4 Animations (`b.xxx(...)`, or `S.A.xxx(...)` with `b.play/with`)

| Animation | Effect |
|---|---|
| `fadeIn(el, {shift:[dx,dy], scale})`, `fadeOut(el, {shift})` | Fade in (sliding in from -shift) / fade out |
| `write(el)` | "Handwritten" reveal for text/formulas; shapes: stroke drawing; groups: members one by one |
| `create(el)` | Stroke first, then fill (shapes); groups: one by one |
| `uncreate(el)` | Reverse stroke drawing, then gone |
| `add(el)`, `remove(el)` | Appear / disappear instantly |
| `moveTo(el, {x,y})`, `shift(el, {dx,dy})`, `scaleTo(el, s)`, `rotateTo(el, deg)` | Motion |
| `to(el, {prop: value, ...}, {dur, ease})` | Tween any property (colour, size, bar values, a matrix cell's v…) |
| `set(el, {...})` | Set properties instantly |
| `indicate(el, {scale, color})` | Emphasis: scale up and back + colour flash on text |
| `circumscribe(el or box, {color, keep, scene})` | Draw a frame around it; for a box object pass `scene: S.scene` |
| `morph(texA, texB)` | Formula morph: parts with the same `\p{key}` fly to their new place, the rest fades out/in. B must already sit at its target position |
| `transformTo(a, b)` | General "A becomes B" (A moves while fading out, B fades in) |
| `countTo(textEl, value, {from, fmt})` | Rolling number |
| `setText(el, str)` | Swap the text instantly (markup syntax for text, LaTeX for tex) |
| `custom(dur, p => {...})` | Custom: p goes from 0 to 1; the function must depend on p only (it can be replayed at any time) |
| `lag([anims], {lag})`, `seq([anims])` | Staggered start / one after another |
| `b.clear()` | Fade out every visible element (use when changing topic) |
| `b.camera({cx, cy, zoom})` | Camera push/pull (all elements of the scene together) |

Easing: `ease: 'smooth' (default) | 'inOut' | 'out' | 'in' | 'linear' | 'outBack' | 'thereAndBack'`.

### 4.5 Updaters

`S.always(t => {...})` is called every frame (t = scene-local time; optional `{from, to}` limits it); use it for "a picture driven by a number":
```js
const T = S.tracker(0);
const ax = S.axes({ x0: 400, y0: 800, w: 1100, h: 560, xr: [0, 4], yr: [0, 16] });
const pt = S.dot({ x: ax.toX(0), y: ax.toY(0), fill: S.C.orange });
S.always(() => pt.put({ x: ax.toX(T.v), y: ax.toY(T.v * T.v) }));
S.beat('Now slide x to the right…', (b) => b.to(T, { v: 3 }, { dur: 2 }));
```
`S.util` has `softmax(xs, temp)`, `rng(seed)` (deterministic random), `clamp`, `lerp`, etc. **Never use Math.random**.

---

## 5. Content and narration

### 5.1 Teaching principles (every style)

1. **The picture carries the explanation**: whatever the narration mentions moves on screen at that moment (use `b.cue` a lot).
   Never a screen of text read aloud.
2. **Concrete before abstract**: work a small example on screen first, then the general definition or theorem.
3. **Formulas grow piece by piece**: say what each symbol is as it appears; keep colours consistent so symbols link to the
   picture; show each derivation step with `morph`.
4. **Leave "think about it" pauses** after a question: `S.pause(1.5)` or `{hold: 1}`.
5. **Accuracy first**: definitions, hypotheses, derivation steps, numbers and answers must be right. If unsure, leave it out;
   follow the course material (`docs/notes/`). Never invent specific numbers; label illustrative values as such on screen.

### 5.2 Course-specific rules: docs/COURSE.md

The episode structure for this series (lecture or exam-review), the core derivations, terminology/notation rules,
colour semantics and read-aloud conventions are in `docs/COURSE.md`, written for this course — read it right after this guide.
Where it differs from the defaults below, `docs/COURSE.md` wins.

### 5.3 Narration (it goes straight to TTS)

- Conversational and short: "you", "we", short sentences. A beat is usually 1–3 sentences and **at most ~90 Chinese characters
  or ~35 English words**; split anything longer into two beats.
- No LaTeX, `$` or code symbols in narration. Write it the way it is read aloud. Technical terms the course uses in English stay
  in English and are spoken as English words.
- Numbers spoken naturally: Chinese "百分之六十二", "零点五", "三分之二"; English digits are fine ("175 billion", "1.5 times"),
  units in words.
- Subtitles are generated from the narration automatically; don't write them separately.
- For English narration style in detail, see `docs/TRANSLATING.md` §3.

| | ✗ Don't | ✓ Do |
|---|---|---|
| Chinese | `所以 $a^2+b^2=c^2$，误差约 0.5。` | `所以 a 的平方加 b 的平方，等于 c 的平方，误差大约零点五。` |
| English | `So $a^2+b^2=c^2$, i.e. err ≈ 0.5.` | `So a squared plus b squared equals c squared, with an error of about 0.5.` |

### 5.4 Default colour semantics (fallback only)

Use this only where `docs/COURSE.md` says nothing; its colour table overrides this one. Keep it consistent across the series.

| Colour | Meaning |
|---|---|
| `C.blue` | Inputs / data |
| `C.purple` | Parameters / the model itself |
| `C.orange` | Current focus: the step being looked at, the thing being emphasised |
| `C.green` | Correct / target / output |
| `C.red` | Loss / error / bad case |
| `C.teal` | Gradients / updates / transformations |
| `C.yellow / pink / brown` | Extra categories |

Each colour has a light version `C.blueL` etc. for fills. Use dark text (`C.ink`) on light fills.

---

## 6. Workflow (episode author)

1. Read: this guide → `docs/COURSE.md` → your episode's row in `docs/PLAN.md` → the source sections listed for your episode in
   `docs/PLAN.md` (`docs/notes/*.md`) → the reference episodes (named in the brief).
2. Write `episodes/epXX/OUTLINE.md`: scene list, the points each scene must make, key visuals, key derivations, estimated duration.
3. Implement `episode.js` and `part*.js`.
4. `node tools/check.mjs epXX --snap`, fix every error and warning; **Read every contact sheet** (`out/snapshots/epXX/sheet_*.jpg`)
   and check: text hidden/overlapping/out of bounds, empty frames, text too small, inconsistent colours, elements that never enter
   or never leave. Use `--at` for mid-animation frames when needed. Repeat until clean.
5. Don't render the MP4 or run TTS (the pipeline does both); don't modify `engine/`, `tools/` or other episodes' files. Need a new
   widget? Write it in your own `helpers.js` (built from S's primitives). Engine bug: work around it first and describe it clearly
   in your final report.

## 7. Common pitfalls

- Element never entered → empty frame. Element never left → the next topic piles on top (use `b.clear()` or `fadeOut`).
- The text in `b.cue('…')` must appear verbatim in this beat's narration, otherwise it throws.
- Inside `S.always` change properties only with `el.put()`, and don't also tween the properties it controls with `b.to`.
- `morph` works only on `S.tex`; both sides must tag the matching parts with the same `\p{key}{...}`.
- To know how wide a piece of text is at build time: `S.text('…', {size}).w` (create an element that never enters, and measure it).
- Members of a group (group/box/tokens/matrix…) use absolute coordinates; the group's own x/y is an **offset from where it was
  created** (usually 0), so move a group with `b.shift(group, {dx, dy})`; `moveTo` only suits self-anchored elements such as
  text/tex/circle/rect.
- Labels of a horizontal bar chart are right-aligned about 16 px left of `x0`; leave room for them.
- Non-Latin text (e.g. Chinese) inside KaTeX must be wrapped in `\text{…}`. For inline fractions inside `S.text` use `\dfrac`
  (`\frac` comes out tiny).
