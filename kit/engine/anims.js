// Animation descriptors + the Beat context authors use inside S.beat(say, b => ...).
// An animation is { dur, run(tl, start, dur) }; the Beat schedules it at its cursor.
import { rel } from './timeline.js';
import { C } from './theme.js';
import { cueFraction } from './narration.js';
import { frameBox } from './widgets.js';
import { clamp } from './util.js';

const isText = (el) => el.kind === 'text' || el.kind === 'tex' || el.kind === 'raw';
const hasKids = (el) => el.children && el.children.length > 0;

function writeDur(el) {
  if (el.kind === 'tex') return 1.3;
  if (isText(el)) return clamp(0.5 + String(el.init.html || '').length * 0.035, 0.7, 2.2);
  if (hasKids(el)) return 1.4;
  return 1.1;
}

/** Stagger child animations: each starts `lag` × childDur after the previous one. */
function lagged(make, items, lag = 0.12) {
  return {
    dur: null,
    run(tl, start, dur) {
      const n = items.length;
      const child = dur / (1 + lag * Math.max(0, n - 1));
      items.forEach((it, i) => make(it).run(tl, start + i * lag * child, child));
    },
  };
}

export const A = {
  fadeIn: (el, o = {}) => ({
    dur: o.dur ?? 0.8,
    run(tl, s, d) {
      const e = o.ease ?? 'smooth';
      tl.tween(el, 'opacity', { from: 0, to: o.to ?? 1, start: s, dur: d, ease: e });
      if (o.shift) {
        const [dx, dy] = o.shift;
        if (dx) tl.tween(el, 'x', { from: rel(-dx), to: rel(0), start: s, dur: d, ease: e });
        if (dy) tl.tween(el, 'y', { from: rel(-dy), to: rel(0), start: s, dur: d, ease: e });
      }
      if (o.scale !== undefined) tl.tween(el, 'scale', { from: o.scale, to: tl.valueAt(el, 'scale', s), start: s, dur: d, ease: o.ease ?? 'outBack' });
    },
  }),

  fadeOut: (el, o = {}) => ({
    dur: o.dur ?? 0.6,
    run(tl, s, d) {
      tl.tween(el, 'opacity', { to: 0, start: s, dur: d, ease: o.ease ?? 'smooth' });
      if (o.shift) {
        const [dx, dy] = o.shift;
        if (dx) tl.tween(el, 'x', { to: rel(dx), start: s, dur: d });
        if (dy) tl.tween(el, 'y', { to: rel(dy), start: s, dur: d });
      }
      if (o.scale !== undefined) tl.tween(el, 'scale', { to: o.scale, start: s, dur: d });
    },
  }),

  add: (el, o = {}) => ({ dur: 0, run: (tl, s) => tl.tween(el, 'opacity', { to: o.to ?? 1, start: s, dur: 0 }) }),
  remove: (el) => ({ dur: 0, run: (tl, s) => tl.tween(el, 'opacity', { to: 0, start: s, dur: 0 }) }),

  /** Hand-written reveal for text/tex; stroke drawing for shapes; staggered for groups. */
  write: (el, o = {}) => ({
    dur: o.dur ?? writeDur(el),
    run(tl, s, d) {
      if (isText(el)) {
        tl.tween(el, 'opacity', { from: 0, to: 1, start: s, dur: Math.min(0.25, d * 0.3) });
        tl.tween(el, 'reveal', { from: 0, to: 1, start: s, dur: d, ease: o.ease ?? 'inOut' });
      } else if (hasKids(el)) {
        tl.tween(el, 'opacity', { to: 1, start: s, dur: 0 });
        lagged((c) => A.write(c), el.children.filter((c) => c.init.opacity > 0 || o.all), o.lag ?? 0.15).run(tl, s, d);
      } else A.create(el, o).run(tl, s, d);
    },
  }),

  create: (el, o = {}) => ({
    dur: o.dur ?? 1.2,
    run(tl, s, d) {
      if (hasKids(el)) {
        tl.tween(el, 'opacity', { to: 1, start: s, dur: 0 });
        lagged((c) => (isText(c) ? A.write(c) : A.create(c)), el.children, o.lag ?? 0.1).run(tl, s, d);
        return;
      }
      if (isText(el)) return A.write(el, o).run(tl, s, d);
      tl.tween(el, 'opacity', { to: 1, start: s, dur: 0 });
      if (el.strokeNodes.length) tl.tween(el, 'draw', { from: 0, to: 1, start: s, dur: d * 0.8, ease: o.ease ?? 'inOut' });
      if (el.fillNodes.length) {
        const target = el.init.fillOpacity ?? 1;
        tl.tween(el, 'fillOpacity', { from: 0, to: target, start: s + d * 0.45, dur: d * 0.55 });
        tl.tween(el, 'fillOpacity', { from: 0, to: 0, start: s, dur: 0 });
      }
    },
  }),

  uncreate: (el, o = {}) => ({
    dur: o.dur ?? 0.8,
    run(tl, s, d) {
      if (el.strokeNodes.length) tl.tween(el, 'draw', { to: 0, start: s, dur: d });
      tl.tween(el, 'opacity', { to: 0, start: s + d, dur: 0 });
    },
  }),

  moveTo: (el, o = {}) => ({
    dur: o.dur ?? 1,
    run(tl, s, d) {
      if (o.x !== undefined) tl.tween(el, 'x', { to: o.x, start: s, dur: d, ease: o.ease });
      if (o.y !== undefined) tl.tween(el, 'y', { to: o.y, start: s, dur: d, ease: o.ease });
    },
  }),

  shift: (el, o = {}) => ({
    dur: o.dur ?? 1,
    run(tl, s, d) {
      if (o.dx) tl.tween(el, 'x', { to: rel(o.dx), start: s, dur: d, ease: o.ease });
      if (o.dy) tl.tween(el, 'y', { to: rel(o.dy), start: s, dur: d, ease: o.ease });
    },
  }),

  scaleTo: (el, scale, o = {}) => ({ dur: o.dur ?? 0.8, run: (tl, s, d) => tl.tween(el, 'scale', { to: scale, start: s, dur: d, ease: o.ease }) }),
  rotateTo: (el, deg, o = {}) => ({ dur: o.dur ?? 1, run: (tl, s, d) => tl.tween(el, 'rotate', { to: deg, start: s, dur: d, ease: o.ease }) }),

  /** Tween arbitrary props: b.to(circle, { r: 60, fill: C.red }). */
  to: (el, props, o = {}) => ({
    dur: o.dur ?? 1,
    run(tl, s, d) {
      for (const [k, v] of Object.entries(props)) tl.tween(el, k, { to: v, start: s, dur: d, ease: o.ease });
    },
  }),

  set: (el, props) => ({
    dur: 0,
    run(tl, s) {
      for (const [k, v] of Object.entries(props)) tl.tween(el, k, { to: v, start: s, dur: 0 });
    },
  }),

  /** Brief "look here" pulse (scale + color flash on text). */
  indicate: (el, o = {}) => ({
    dur: o.dur ?? 0.9,
    run(tl, s, d) {
      const k = (o.scale ?? 1.12) - 1;
      tl.tween(el, 'scale', { to: rel(k), start: s, dur: d / 2 });
      tl.tween(el, 'scale', { to: rel(-k), start: s + d / 2, dur: d / 2 });
      if (isText(el)) {
        const orig = tl.valueAt(el, 'color', s);
        tl.tween(el, 'color', { to: o.color ?? C.orange, start: s, dur: d / 2 });
        tl.tween(el, 'color', { to: orig, start: s + d / 2, dur: d / 2 });
      }
    },
  }),

  /** Draw a box around el (or a world box {x,y,w,h}), then remove it (unless keep). */
  circumscribe: (target, o = {}) => ({
    dur: o.dur ?? 1.6,
    run(tl, s, d) {
      const b = target.id ? target.boxAt(s) : target;
      const fr = frameBox(target.scene || o.scene, b, { stroke: o.color ?? C.orange, pad: o.pad ?? 12, layer: 'front', sw: o.sw ?? 4 });
      A.create(fr).run(tl, s, d * 0.55);
      if (!o.keep) tl.tween(fr, 'opacity', { to: 0, start: s + d * 0.7, dur: d * 0.3 });
      if (o.ref) o.ref(fr);
    },
  }),

  /** Cross-fade A into B while A travels to B's place (B must already be positioned). */
  transformTo: (a, b, o = {}) => ({
    dur: o.dur ?? 1.2,
    run(tl, s, d) {
      const ba = a.boxAt(s);
      const bb = b.boxAt(s);
      const dx = bb.cx - ba.cx;
      const dy = bb.cy - ba.cy;
      const sr = ba.h > 0 && bb.h > 0 ? bb.h / ba.h : 1;
      const sa = tl.valueAt(a, 'scale', s);
      const sb = tl.valueAt(b, 'scale', s);
      tl.tween(a, 'x', { to: rel(dx), start: s, dur: d });
      tl.tween(a, 'y', { to: rel(dy), start: s, dur: d });
      tl.tween(a, 'scale', { to: sa * sr, start: s, dur: d });
      tl.tween(a, 'opacity', { to: 0, start: s, dur: d * 0.75 });
      tl.tween(b, 'x', { from: rel(-dx), to: rel(0), start: s, dur: d });
      tl.tween(b, 'y', { from: rel(-dy), to: rel(0), start: s, dur: d });
      tl.tween(b, 'scale', { from: sb / sr, to: sb, start: s, dur: d });
      tl.tween(b, 'opacity', { from: 0, to: 1, start: s + d * 0.25, dur: d * 0.75 });
    },
  }),

  /**
   * Equation morph: parts tagged \p{key}{...} in both A and B fly from A's layout to B's;
   * everything else in A fades out and everything else in B fades in.
   */
  morph: (a, b, o = {}) => ({
    dur: o.dur ?? 1.4,
    run(tl, s, d) {
      const pa = a.parts || new Map();
      const pb = b.parts || new Map();
      const common = [...pa.keys()].filter((k) => pb.has(k));
      if (!common.length) return A.transformTo(a, b, o).run(tl, s, d);
      const sa = tl.stateAt(a, s);
      const sb = tl.stateAt(b, s);
      const ka = sa.scale ?? 1;
      const kb = sb.scale ?? 1;
      const moves = common.map((k) => {
        const A0 = pa.get(k).box;
        const B0 = pb.get(k).box;
        const ax = sa.x + ka * (A0.x + A0.w / 2);
        const ay = sa.y + ka * (A0.y + A0.h / 2);
        const bx = sb.x + kb * (B0.x + B0.w / 2);
        const by = sb.y + kb * (B0.y + B0.h / 2);
        return { node: pa.get(k).node, dx: (bx - ax) / ka, dy: (by - ay) / ka, sc: A0.h ? (kb * B0.h) / (ka * A0.h) : 1 };
      });
      const fadeA = untaggedLeaves(a.content, new Set(common));
      const fadeB = untaggedLeaves(b.content, new Set(common));
      const hideB = common.map((k) => pb.get(k).node);
      tl.tween(b, 'opacity', { to: 1, start: s, dur: 0 });
      tl.tween(a, 'opacity', { to: 0, start: s + d, dur: 0 });
      const reset = () => {
        for (const m of moves) m.node.style.transform = '';
        for (const n of [...fadeA, ...fadeB, ...hideB]) n.style.opacity = '';
      };
      tl.custom(
        s,
        d,
        (p) => {
          if (p <= 0 || p >= 1) return reset();
          for (const m of moves) m.node.style.transform = `translate(${m.dx * p}px, ${m.dy * p}px) scale(${1 + (m.sc - 1) * p})`;
          for (const n of fadeA) n.style.opacity = String(clamp(1 - p * 1.8));
          for (const n of fadeB) n.style.opacity = String(clamp((p - 0.4) / 0.6));
          for (const n of hideB) n.style.opacity = '0';
        },
        o.ease ?? 'smooth'
      );
    },
  }),

  /** Animate a number shown in a text element: b.countTo(t, 1000, { fmt: v => ... }). */
  countTo: (el, value, o = {}) => ({
    dur: o.dur ?? 1.2,
    run(tl, s, d) {
      el.fmt = o.fmt || el.fmt || ((v) => String(Math.round(v)));
      const cur = tl.valueAt(el, 'num', s);
      if (o.from !== undefined || cur === undefined) {
        tl.tween(el, 'num', { to: o.from ?? (parseFloat(el.init.html) || 0), start: s, dur: 0 });
      }
      tl.tween(el, 'num', { to: value, start: s, dur: d, ease: o.ease ?? 'inOut' });
    },
  }),

  /** Replace the text/latex of a text or tex element (instant). */
  setText: (el, str) => ({
    dur: 0,
    run(tl, s) {
      tl.tween(el, 'html', { to: str, start: s, dur: 0 });
      // a later setText must win over an earlier countTo, also when seeking straight to it
      if (tl.valueAt(el, 'num', s) !== undefined) tl.tween(el, 'num', { to: undefined, start: s, dur: 0 });
    },
  }),

  /** Move the scene camera: b.camera({ cx, cy, zoom }). */
  cameraTo: (cam, o = {}) => ({
    dur: o.dur ?? 1.5,
    run(tl, s, d) {
      for (const k of ['cx', 'cy', 'zoom']) if (o[k] !== undefined) tl.tween(cam, k, { to: o[k], start: s, dur: d, ease: o.ease ?? 'inOut' });
    },
  }),

  custom: (dur, fn, o = {}) => ({ dur, run: (tl, s, d) => tl.custom(s, d, fn, o.ease ?? 'linear') }),

  /** Staggered start of several animations. */
  lag: (anims, o = {}) => ({
    dur: o.dur ?? Math.max(...anims.map((a) => a.dur ?? 1)) * (1 + (o.lag ?? 0.2) * (anims.length - 1)),
    run(tl, s, d) {
      const lagR = o.lag ?? 0.2;
      const child = d / (1 + lagR * Math.max(0, anims.length - 1));
      anims.forEach((a, i) => a.run(tl, s + i * lagR * child, child));
    },
  }),

  /** Run animations one after another. */
  seq: (anims) => ({
    dur: anims.reduce((t, a) => t + (a.dur ?? 1), 0),
    run(tl, s, d) {
      const tot = anims.reduce((t, a) => t + (a.dur ?? 1), 0) || 1;
      let cur = s;
      for (const a of anims) {
        const ad = ((a.dur ?? 1) / tot) * d;
        a.run(tl, cur, ad);
        cur += ad;
      }
    },
  }),
};

/** Leaf nodes of a tex element's DOM that are not inside any kept part. */
function untaggedLeaves(root, keep) {
  const out = [];
  const isPart = (n) => [...n.classList].some((c) => c.startsWith('tp-'));
  const partKey = (n) => [...n.classList].find((c) => c.startsWith('tp-')).slice(3);
  const hasPart = (n) => !!n.querySelector('[class*="tp-"]');
  const walk = (n) => {
    for (const ch of n.children) {
      if (isPart(ch)) {
        if (!keep.has(partKey(ch))) out.push(ch);
      } else if (hasPart(ch)) walk(ch);
      else out.push(ch);
    }
  };
  if (root) walk(root);
  return out;
}

/** Context object passed to S.beat callbacks. Animations start at `cursor` (beat-relative). */
export class Beat {
  constructor(scene, start, sayDur, say) {
    this.sc = scene;
    this.tl = scene.tl;
    this.t0 = start;
    this.sayDur = sayDur;
    this.say = say;
    this.cursor = 0;
    this.maxEnd = 0;
  }

  /** Scene-local time of the cursor. */
  get now() {
    return this.t0 + this.cursor;
  }

  at(t) {
    this.cursor = Math.max(0, t);
    return this;
  }

  wait(d = 0.5) {
    this.cursor += d;
    this.maxEnd = Math.max(this.maxEnd, this.cursor);
    return this;
  }

  /** Jump the cursor to the moment the narration reaches `sub` (proportional estimate). */
  cue(sub, o = {}) {
    this.cursor = Math.max(0, this.sayDur * cueFraction(this.say, sub, o.occurrence || 0) + (o.offset || 0));
    return this;
  }

  /** Cursor to the end of the narration (+offset). */
  afterSay(offset = 0) {
    this.cursor = Math.max(0, this.sayDur + offset);
    return this;
  }

  _run(anims, o, advance) {
    let longest = 0;
    for (const a of anims) {
      const d = o.dur ?? a.dur ?? 1;
      a.run(this.tl, this.now, d);
      longest = Math.max(longest, d);
    }
    this.maxEnd = Math.max(this.maxEnd, this.cursor + longest);
    if (advance) this.cursor += longest;
    return this;
  }

  /** Play animations together, then advance the cursor. Last arg may be { dur }. */
  play(...args) {
    const { anims, o } = splitArgs(args);
    return this._run(anims, o, true);
  }

  /** Same as play but leaves the cursor where it is. */
  with(...args) {
    const { anims, o } = splitArgs(args);
    return this._run(anims, o, false);
  }

  /** Fade out everything visible at the cursor (except listed elements). */
  clear(o = {}) {
    const except = new Set((o.except || []).map((e) => e.id));
    const els = this.sc.elements.filter((e) => !e.parent && e.node && !['tracker', 'root', 'camera'].includes(e.kind) && !except.has(e.id));
    // a group counts as visible only if it (and at least one descendant leaf) is visible
    const shown = (e) => this.tl.valueAt(e, 'opacity', this.now) > 0.001 && (!e.children.length || e.children.some(shown));
    const vis = els.filter(shown);
    return this._run(vis.map((e) => A.fadeOut(e, { dur: o.dur ?? 0.6 })), { dur: o.dur ?? 0.6 }, o.advance !== false);
  }

  camera(o = {}) {
    return this.play(A.cameraTo(this.sc.camera, o), o);
  }
}

function splitArgs(args) {
  const last = args[args.length - 1];
  if (last && typeof last === 'object' && !('run' in last) && !Array.isArray(last)) return { anims: args.slice(0, -1).flat(), o: last };
  return { anims: args.flat(), o: {} };
}

// Sugar: b.fadeIn(el, opts) === b.play(A.fadeIn(el, opts), { dur: opts.dur }); opts.par => don't advance.
const SUGAR = ['fadeIn', 'fadeOut', 'add', 'remove', 'write', 'create', 'uncreate', 'moveTo', 'shift', 'scaleTo', 'rotateTo', 'to', 'set', 'indicate', 'circumscribe', 'transformTo', 'morph', 'countTo', 'setText', 'custom', 'lag', 'seq'];
for (const name of SUGAR) {
  Beat.prototype[name] = function sugar(...args) {
    const last = args[args.length - 1];
    const o = last && typeof last === 'object' && !Array.isArray(last) && !last.id && !('run' in last) ? last : {};
    const anim = A[name](...args);
    return this._run([anim], { dur: o.dur }, !o.par);
  };
}
