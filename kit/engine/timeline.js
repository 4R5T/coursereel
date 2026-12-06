// Timeline: stores tweens per (element, prop) and evaluates the whole scene as a pure
// function of time. Any t can be sought directly, which lets render workers start anywhere.
import { interpolate, getEase, clamp } from './util.js';
import { DEFAULTS, normProp } from './element.js';

/** Relative value spec: resolved against the value the prop has when the tween starts. */
export const rel = (delta) => ({ __rel: delta });
const isRel = (v) => v && typeof v === 'object' && '__rel' in v;

export class Timeline {
  constructor() {
    this.tracks = new Map(); // key -> track
    this.byEl = new Map(); // el.id -> [track]
    this.customs = [];
    this.updaters = [];
    this.end = 0;
  }

  _track(el, prop) {
    const key = `${el.id}|${prop}`;
    let tr = this.tracks.get(key);
    if (!tr) {
      tr = { el, prop, tweens: [], resolved: true };
      this.tracks.set(key, tr);
      if (!this.byEl.has(el.id)) this.byEl.set(el.id, []);
      this.byEl.get(el.id).push(tr);
    }
    return tr;
  }

  /** Add a tween. `from` undefined => continue from current value. */
  tween(el, prop, { to, from, start, dur = 0, ease }) {
    if (!el || !el.id) throw new Error(`tween on invalid element (prop ${prop})`);
    if (!Number.isFinite(start)) throw new Error(`tween start must be a number (prop ${prop})`);
    const p = normProp(prop);
    // a prop with no initial value would "stick" when seeking backwards: capture it from the DOM
    if (el.init[p] === undefined && DEFAULTS[p] === undefined && el.content && el.content.getAttribute) {
      const a = el.content.getAttribute(p);
      if (a !== null) el.init[p] = a;
    }
    const tr = this._track(el, p);
    tr.tweens.push({ from, to, start, dur: Math.max(0, dur), ease: getEase(ease), seq: tr.tweens.length });
    tr.resolved = false;
    this.end = Math.max(this.end, start + dur);
    return this;
  }

  /** Arbitrary animation: fn(p) with p eased in [0,1]. fn must be a pure function of p. */
  custom(start, dur, fn, ease = 'linear') {
    this.customs.push({ start, dur: Math.max(1e-6, dur), fn, ease: getEase(ease), lastP: null });
    this.customs.sort((a, b) => a.start - b.start);
    this.end = Math.max(this.end, start + dur);
  }

  /** Called every frame while start <= t <= end with scene-local t. */
  updater(fn, start = 0, end = Infinity) {
    this.updaters.push({ fn, start, end });
  }

  _initial(tr) {
    const v = tr.el.init[tr.prop];
    return v !== undefined ? v : DEFAULTS[tr.prop];
  }

  _resolve(tr) {
    if (tr.resolved) return;
    tr.tweens.sort((a, b) => a.start - b.start || a.seq - b.seq);
    const init = this._initial(tr);
    for (let i = 0; i < tr.tweens.length; i++) {
      const tw = tr.tweens[i];
      const base = evalTweens(tr.tweens, i, tw.start, init);
      tw.f = tw.from === undefined ? base : isRel(tw.from) ? add(base, tw.from.__rel) : tw.from;
      tw.t = isRel(tw.to) ? add(base, tw.to.__rel) : tw.to;
    }
    tr.resolved = true;
  }

  valueAt(el, prop, t) {
    const p = normProp(prop);
    const tr = this.tracks.get(`${el.id}|${p}`);
    if (!tr) return el.init[p] !== undefined ? el.init[p] : DEFAULTS[p];
    this._resolve(tr);
    return evalTweens(tr.tweens, tr.tweens.length, t, this._initial(tr));
  }

  /** Full state of an element at time t (init merged with tracked values). */
  stateAt(el, t) {
    const s = { ...el.init };
    const trs = this.byEl.get(el.id);
    if (trs) for (const tr of trs) s[tr.prop] = this.valueAt(el, tr.prop, t);
    return s;
  }

  /** Is anything animating in (t0, t1]? (Used only for diagnostics; rendering uses DOM dirtiness.) */
  activeBetween(t0, t1) {
    for (const tr of this.tracks.values()) for (const tw of tr.tweens) if (tw.start < t1 && tw.start + tw.dur > t0) return true;
    return this.customs.some((c) => c.start < t1 && c.start + c.dur > t0);
  }

  /** Apply the state at time t to the DOM of `elements`. Returns true if anything changed. */
  seek(t, elements) {
    let dirty = false;
    for (const el of elements) {
      const vals = { ...el.init };
      const trs = this.byEl.get(el.id);
      if (trs) for (const tr of trs) vals[tr.prop] = this.valueAt(el, tr.prop, t);
      if (el.applyProps(vals)) dirty = true;
    }
    for (const c of this.customs) {
      if (t < c.start) {
        if (c.lastP !== null && c.lastP !== 0) {
          c.fn(0);
          c.lastP = 0;
          dirty = true;
        }
        continue;
      }
      const p = c.ease(clamp((t - c.start) / c.dur));
      if (p !== c.lastP) {
        c.fn(p);
        c.lastP = p;
        dirty = true;
      }
    }
    for (const u of this.updaters) {
      if (t >= u.start && t <= u.end) {
        if (u.fn(t) !== false) dirty = true;
      }
    }
    return dirty;
  }

  /** Forget applied state (after the scene was hidden and DOM may be stale). */
  invalidate(elements) {
    for (const el of elements) el.cur = {};
    for (const c of this.customs) c.lastP = null;
  }
}

function add(base, delta) {
  if (typeof base === 'number') return base + delta;
  if (Array.isArray(base) && Array.isArray(delta)) return base.map((b, i) => b + (delta[i] ?? 0));
  throw new Error(`relative tween on non-numeric value ${JSON.stringify(base)}`);
}

/** Value at time t considering only tweens[0..n). Tweens must be sorted & resolved. */
export function evalTweens(tweens, n, t, init) {
  let v = init;
  for (let i = 0; i < n; i++) {
    const tw = tweens[i];
    if (tw.start > t) break;
    if (tw.dur === 0) v = tw.t;
    else if (t >= tw.start + tw.dur) {
      // most easings end at 1 (=> target); 'thereAndBack' ends at 0 (=> start)
      const e1 = tw.ease(1);
      v = e1 >= 1 ? tw.t : interpolate(tw.f, tw.t, e1);
    }
    else v = interpolate(tw.f, tw.t, tw.ease((t - tw.start) / tw.dur));
  }
  return v;
}
