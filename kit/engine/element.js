// El: one animatable thing on stage. Every El is an SVG <g> whose transform/opacity the
// timeline drives; kind-specific props (r, fill, d, html, values ...) go through `render`.

export const DEFAULTS = { x: 0, y: 0, scale: 1, sx: 1, sy: 1, rotate: 0, opacity: 0, draw: 1, reveal: 1, fillOpacity: 1 };
const TRANSFORM = ['x', 'y', 'scale', 'sx', 'sy', 'rotate'];
const ALIAS = { sw: 'stroke-width' };
export const normProp = (k) => ALIAS[k] || k;

let UID = 0;

export class El {
  constructor({
    scene,
    node,
    content = null,
    kind = 'shape',
    init = {},
    pivot = null,
    render = null,
    name = '',
    strokeNodes = [],
    fillNodes = [],
    local = null,
    transform = null,
  }) {
    this.id = ++UID;
    this.scene = scene;
    this.node = node;
    this.content = content;
    this.kind = kind;
    this.init = { x: 0, y: 0, scale: 1, rotate: 0, opacity: 0 };
    for (const [k, v] of Object.entries(init)) if (v !== undefined) this.init[normProp(k)] = v;
    this.cur = {};
    this.pivot = pivot; // [px, py] in local coords; null => computed lazily from bbox center
    this.renderFn = render;
    this.name = name;
    this.strokeNodes = strokeNodes;
    this.fillNodes = fillNodes;
    this.local = local; // {x,y,w,h} local bbox
    this.transformFn = transform;
    this.parts = null; // tex parts: Map key -> {node, box}
    this.children = [];
    this.parent = null;
    if (node) node.__el = this;
    if (scene) scene.register(this);
  }

  // ----- build-time helpers -----
  /** Change the initial (pre-animation) state. */
  set(props) {
    for (const [k, v] of Object.entries(props)) this.init[normProp(k)] = v;
    return this;
  }
  show() {
    this.init.opacity = 1;
    return this;
  }
  get x() {
    return this.init.x;
  }
  get y() {
    return this.init.y;
  }
  get w() {
    return this.box().w;
  }
  get h() {
    return this.box().h;
  }

  /** Local (untransformed) bounding box. */
  box() {
    if (this.local) return this.local;
    if (this.content && typeof this.content.getBBox === 'function') {
      try {
        const b = this.content.getBBox();
        return { x: b.x, y: b.y, w: b.width, h: b.height };
      } catch {
        /* not rendered yet */
      }
    }
    try {
      const b = this.node.getBBox();
      return { x: b.x, y: b.y, w: b.width, h: b.height };
    } catch {
      return { x: 0, y: 0, w: 0, h: 0 };
    }
  }

  getPivot() {
    if (!this.pivot) {
      const b = this.box();
      this.pivot = [b.x + b.w / 2, b.y + b.h / 2];
    }
    return this.pivot;
  }

  /** Bounding box in the parent's coords for the state at time t (scene-local), or for `state`. */
  boxIn(t, state = null) {
    const s = state || this.scene.tl.stateAt(this, t);
    const b = this.box();
    const [px, py] = this.getPivot();
    const k = (s.scale ?? 1) * (s.sx ?? 1);
    const ky = (s.scale ?? 1) * (s.sy ?? 1);
    const x = s.x + px - px * k + b.x * k;
    const y = s.y + py - py * ky + b.y * ky;
    return withCenter({ x, y, w: b.w * k, h: b.h * ky });
  }

  /** Bounding box in world (camera) coords for the element's state at time t. */
  boxAt(t) {
    const b = this.boxIn(t);
    if (!this.parent) return b;
    const p = this.parent.offsetAt(t);
    return withCenter({ x: p.x + b.x * p.k, y: p.y + b.y * p.k, w: b.w * p.k, h: b.h * p.k });
  }

  /** Affine offset (translate + uniform scale) this element applies to its children at time t. */
  offsetAt(t) {
    const s = this.scene.tl.stateAt(this, t);
    const [px, py] = this.getPivot();
    const k = (s.scale ?? 1) * (s.sx ?? 1);
    let x = s.x + px - px * k;
    let y = s.y + py - py * k;
    if (this.parent) {
      const p = this.parent.offsetAt(t);
      return { x: p.x + x * p.k, y: p.y + y * p.k, k: k * p.k };
    }
    return { x, y, k };
  }

  // ----- runtime -----
  /** Apply a full prop map; returns true if the DOM changed. */
  applyProps(vals) {
    let changed = null;
    for (const k in vals) {
      const v = vals[k];
      if (this.cur[k] !== v) {
        (changed ||= {})[k] = v;
        this.cur[k] = v;
      }
    }
    if (!changed) return false;
    this._applyChanged(changed);
    return true;
  }

  /** Imperatively set props (for updaters). Values are not tracked by the timeline. */
  put(props) {
    const vals = {};
    for (const [k, v] of Object.entries(props)) vals[normProp(k)] = v;
    return this.applyProps(vals);
  }

  _applyChanged(ch) {
    if (TRANSFORM.some((k) => k in ch)) this._applyTransform();
    if ('opacity' in ch) {
      const o = ch.opacity;
      this.node.setAttribute('opacity', o >= 1 ? '1' : String(+o.toFixed(4)));
      this.node.style.display = o <= 0.001 ? 'none' : '';
    }
    if ('draw' in ch) this._applyDraw(ch.draw);
    if ('fillOpacity' in ch) for (const n of this.fillNodes) n.setAttribute('fill-opacity', String(ch.fillOpacity));
    if ('reveal' in ch && this.content) this._applyReveal(ch.reveal);
    const rest = {};
    let any = false;
    for (const k in ch) {
      if (k in DEFAULTS || TRANSFORM.includes(k)) continue;
      rest[k] = ch[k];
      any = true;
    }
    if ('draw' in ch) rest.draw = ch.draw;
    if (any || 'draw' in ch) {
      if (this.renderFn) this.renderFn(rest, this);
      else if (this.content) for (const k in rest) if (k !== 'draw') this.content.setAttribute(k, String(rest[k]));
    }
  }

  _applyTransform() {
    const c = this.cur;
    if (this.transformFn) {
      this.node.setAttribute('transform', this.transformFn(c));
      return;
    }
    const x = c.x ?? 0;
    const y = c.y ?? 0;
    const s = c.scale ?? 1;
    const sx = s * (c.sx ?? 1);
    const sy = s * (c.sy ?? 1);
    const r = c.rotate ?? 0;
    if (sx === 1 && sy === 1 && r === 0) {
      this.node.setAttribute('transform', x || y ? `translate(${f(x)} ${f(y)})` : '');
      return;
    }
    const [px, py] = this.getPivot();
    this.node.setAttribute(
      'transform',
      `translate(${f(x + px)} ${f(y + py)}) rotate(${f(r)}) scale(${f(sx)} ${f(sy)}) translate(${f(-px)} ${f(-py)})`
    );
  }

  _applyDraw(p) {
    for (const n of this.strokeNodes) {
      if (n.__len === undefined) {
        try {
          n.__len = n.getTotalLength();
        } catch {
          n.__len = 0;
        }
      }
      const L = n.__len;
      if (p >= 0.9999 || !L) {
        n.style.strokeDasharray = '';
        n.style.strokeDashoffset = '';
      } else {
        n.style.strokeDasharray = `${L} ${L}`;
        n.style.strokeDashoffset = String(L * (1 - p));
      }
    }
  }

  _applyReveal(p) {
    const n = this.content;
    if (!n.style) return;
    if (p >= 0.9999) n.style.clipPath = '';
    else {
      const e = -6 + p * 112;
      n.style.clipPath = `polygon(-6% -60%, ${e}% -60%, ${e}% 160%, -6% 160%)`;
    }
  }
}

const f = (v) => Math.round(v * 1000) / 1000;
const withCenter = (b) => ({ ...b, cx: b.x + b.w / 2, cy: b.y + b.h / 2 });
