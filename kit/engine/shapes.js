// Primitive factories. Every factory returns an El that starts hidden (opacity 0) unless
// `show: true`; animate it in with b.fadeIn / b.write / b.create, or b.add.
import katex from '../vendor/katex/katex.mjs';
import { svg, html } from './dom.js';
import { El } from './element.js';
import { C, FONT } from './theme.js';
import { clamp, smoothPath, polyPath } from './util.js';

const vis = (o) => (o.show ? 1 : 0);

// ---------------- text & math ----------------
const COLOR_NAMES = ['blue', 'teal', 'green', 'yellow', 'orange', 'red', 'pink', 'purple', 'brown', 'muted', 'ink'];

export const TEX_MACROS = {
  '\\p': '\\htmlClass{tp-#1}{#2}',
  '\\R': '\\mathbb{R}',
  '\\E': '\\mathbb{E}',
  '\\softmax': '\\operatorname{softmax}',
  '\\argmax': '\\operatorname{arg\\,max}',
  // '##' is KaTeX's escape for a literal '#' inside a macro body
  ...Object.fromEntries(COLOR_NAMES.map((n) => [`\\${n}`, `\\textcolor{${C[n].replace('#', '##')}}{#1}`])),
};

function renderMath(latex, display) {
  try {
    return katex.renderToString(latex, {
      displayMode: display,
      throwOnError: true,
      trust: true,
      strict: false,
      output: 'html',
      macros: { ...TEX_MACROS },
    });
  } catch (e) {
    throw new Error(`KaTeX failed on "${latex}": ${e.message}`);
  }
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Mini markup for text():
 *   $...$ inline math, $$...$$ display math, **bold**, {blue:colored}, {bg-blue:highlighted},
 *   `code`, \n line break. Raw HTML tags are allowed when opts.html = true.
 */
export { anchorOf, renderMath };
export function markup(src, allowHtml = false) {
  // math is swapped for placeholders first so **bold** / {color:..} may span inline formulas
  const maths = [];
  const re = /\$\$([\s\S]+?)\$\$|\$([^$]+?)\$/g;
  const masked = src.replace(re, (_, disp, inl) => {
    maths.push(disp !== undefined ? renderMath(disp, true) : renderMath(inl, false));
    return `\u0000${maths.length - 1}\u0000`;
  });
  return inline(masked, allowHtml).replace(/\u0000(\d+)\u0000/g, (_, i) => maths[Number(i)]);
}

function inline(s, allowHtml) {
  let t = allowHtml ? s : esc(s);
  t = t.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
  t = t.replace(/`([^`]+)`/g, '<code>$1</code>');
  t = t.replace(/\{bg-([a-z]+):([^{}]+)\}/g, (_, c, x) => `<span class="hl" style="background:${C[c + 'L'] || C[c] || c}">${x}</span>`);
  t = t.replace(/\{([a-z]+):([^{}]+)\}/g, (all, c, x) => (C[c] ? `<span style="color:${C[c]}">${x}</span>` : all));
  return t.replace(/\n/g, '<br/>');
}

function makeTextNode(sc, inner, o, cls) {
  const g = svg('g', {}, sc.layer(o.layer));
  const fo = svg('foreignObject', { x: 0, y: 0, width: 4000, height: 2000, overflow: 'visible' }, g);
  const div = html('div', { class: cls }, fo);
  Object.assign(div.style, {
    display: 'inline-block',
    fontSize: `${o.size}px`,
    color: o.color,
    fontFamily: FONT[o.font] || o.font,
    fontWeight: String(o.weight),
    lineHeight: String(o.lh),
    textAlign: o.align,
    whiteSpace: o.pre ? 'pre' : o.maxWidth ? 'normal' : 'nowrap',
    maxWidth: o.maxWidth ? `${o.maxWidth}px` : '',
    fontStyle: o.italic ? 'italic' : '',
    letterSpacing: o.spacing ? `${o.spacing}em` : '',
  });
  if (o.bg) Object.assign(div.style, { background: o.bg, padding: `${o.pad ?? 0.25}em ${(o.pad ?? 0.25) * 1.6}em`, borderRadius: '0.35em' });
  if (o.box) Object.assign(div.style, { border: `2px solid ${o.box}` });
  if (o.cjkOk) div.dataset.cjkOk = '1'; // deliberate Chinese example in an English episode
  div.innerHTML = inner;
  return { g, fo, div };
}

function measure(el, fo, div, anchor) {
  // temporarily un-hide hidden ancestors so the browser lays the text out
  const hidden = [];
  for (let n = el.node; n && n.style; n = n.parentNode) {
    if (n.style.display === 'none') {
      hidden.push(n);
      n.style.display = '';
    }
  }
  // lay out unconstrained (a previous, smaller measurement must not force early wrapping)
  fo.setAttribute('width', 4000);
  fo.setAttribute('height', 2000);
  const w = div.offsetWidth;
  const h = div.offsetHeight;
  for (const n of hidden) n.style.display = 'none';
  const [ax, ay] = anchor;
  const x0 = -ax * w;
  const y0 = -ay * h;
  fo.setAttribute('x', x0);
  fo.setAttribute('y', y0);
  fo.setAttribute('width', w + 2);
  fo.setAttribute('height', h + 2);
  el.local = { x: x0, y: y0, w, h };
  // tex parts (\p{key}{...}) in local coords
  const parts = new Map();
  const base = div.getBoundingClientRect();
  const k = w ? base.width / w : 1;
  for (const n of div.querySelectorAll('[class*="tp-"]')) {
    const cls = [...n.classList].find((c) => c.startsWith('tp-'));
    const key = cls.slice(3);
    if (parts.has(key)) continue;
    const r = n.getBoundingClientRect();
    parts.set(key, { node: n, box: { x: x0 + (r.left - base.left) / k, y: y0 + (r.top - base.top) / k, w: r.width / k, h: r.height / k } });
  }
  el.parts = parts;
}

const ANCHORS = { center: [0.5, 0.5], left: [0, 0.5], right: [1, 0.5], top: [0.5, 0], bottom: [0.5, 1], tl: [0, 0], tr: [1, 0], bl: [0, 1], br: [1, 1] };
const anchorOf = (a) => (Array.isArray(a) ? a : ANCHORS[a || 'center'] || ANCHORS.center);

function textLike(sc, inner, o, cls, kind) {
  const { g, fo, div } = makeTextNode(sc, inner, o, cls);
  const anchor = anchorOf(o.anchor);
  const el = new El({
    scene: sc,
    node: g,
    content: div,
    kind,
    name: o.name || '',
    init: { x: o.x, y: o.y, opacity: vis(o), color: o.color, ...(o.init || {}) },
    pivot: [0, 0],
    render: (ch, self) => {
      if ('color' in ch) div.style.color = ch.color;
      // only touch the DOM when the content really changed (invalidate() clears `cur`)
      if ('html' in ch && ch.html !== self._shown) {
        div.innerHTML = kind === 'tex' ? renderMath(ch.html, true) : kind === 'raw' ? ch.html : markup(ch.html, o.html);
        self._shown = ch.html;
        measure(self, fo, div, anchor);
      }
      if ('num' in ch && ch.num === undefined && self._shown !== self.cur.html) {
        // sought back to before any countTo: show the original text again
        div.innerHTML = kind === 'tex' ? renderMath(self.cur.html, true) : kind === 'raw' ? self.cur.html : markup(self.cur.html, o.html);
        self._shown = self.cur.html;
        measure(self, fo, div, anchor);
      }
      if ('num' in ch && self.fmt && ch.num !== undefined) {
        const str = self.fmt(ch.num);
        if (str !== self._shown) {
          div.innerHTML = kind === 'tex' ? renderMath(str, true) : markup(str, o.html);
          self._shown = str;
          measure(self, fo, div, anchor);
        }
      }
    },
  });
  measure(el, fo, div, anchor);
  return el;
}

const TEXT_DEFAULTS = { x: 960, y: 500, size: 40, color: C.ink, weight: 400, font: 'sans', lh: 1.45, align: 'center', anchor: 'center' };

/** Text with mini markup (see `markup`). Prop `html` can be tweened (step) to change the text. */
export function text(sc, str, opts = {}) {
  const o = { ...TEXT_DEFAULTS, align: opts.anchor && anchorOf(opts.anchor)[0] === 0 ? 'left' : 'center', ...opts };
  const el = textLike(sc, markup(String(str), o.html), o, 'txt', 'text');
  el.init.html = String(str);
  el._shown = String(str);
  return el;
}

/** Pre-built HTML (no markup processing), e.g. code blocks. */
export function rawHtml(sc, htmlStr, opts = {}) {
  const o = { ...TEXT_DEFAULTS, ...opts };
  const el = textLike(sc, htmlStr, o, `txt ${opts.cls || ''}`, 'raw');
  el.init.html = htmlStr;
  el._shown = htmlStr;
  return el;
}

/** Display math. Use \p{key}{...} to tag parts for b.morph(); \blue{..} etc. for colors. */
export function tex(sc, latex, opts = {}) {
  const o = { ...TEXT_DEFAULTS, size: 52, ...opts };
  const el = textLike(sc, renderMath(latex, true), o, 'txt tex', 'tex');
  el.init.html = latex;
  el._shown = latex;
  return el;
}

// ---------------- shapes ----------------
function shapeEl(sc, node, g, o, init, extra = {}) {
  return new El({
    scene: sc,
    node: g,
    content: node,
    kind: 'shape',
    name: o.name || '',
    init: { opacity: vis(o), ...init },
    strokeNodes: [node],
    fillNodes: [node],
    ...extra,
  });
}

export function circle(sc, o = {}) {
  const { x = 960, y = 500, r = 40, fill = C.blue, stroke = 'none', sw = 3 } = o;
  const g = svg('g', {}, sc.layer(o.layer));
  const c = svg('circle', { cx: 0, cy: 0, r, fill, stroke, 'stroke-width': sw }, g);
  const el = shapeEl(sc, c, g, o, { x, y, r, fill, stroke, 'stroke-width': sw, fillOpacity: o.fillOpacity ?? 1 }, { pivot: [0, 0] });
  el.local = { x: -r, y: -r, w: 2 * r, h: 2 * r };
  return el;
}

export const dot = (sc, o = {}) => circle(sc, { r: 9, ...o });

export function rect(sc, o = {}) {
  const { x = 960, y = 500, w = 200, h = 120, rx = 10, fill = C.blueL, stroke = C.blue, sw = 3 } = o;
  const g = svg('g', {}, sc.layer(o.layer));
  const r = svg('rect', { x: -w / 2, y: -h / 2, width: w, height: h, rx, fill, stroke, 'stroke-width': sw }, g);
  if (o.dash) r.setAttribute('stroke-dasharray', o.dash);
  const el = shapeEl(sc, r, g, o, { x, y, w, h, rx, fill, stroke, 'stroke-width': sw, fillOpacity: o.fillOpacity ?? 1 }, {
    pivot: [0, 0],
    render: (ch, self) => {
      if ('w' in ch || 'h' in ch) {
        const W = self.cur.w;
        const H = self.cur.h;
        r.setAttribute('x', -W / 2);
        r.setAttribute('y', -H / 2);
        r.setAttribute('width', Math.max(0, W));
        r.setAttribute('height', Math.max(0, H));
        self.local = { x: -W / 2, y: -H / 2, w: W, h: H };
        r.__len = undefined;
      }
      for (const k of ['rx', 'fill', 'stroke', 'stroke-width']) if (k in ch) r.setAttribute(k, ch[k]);
    },
  });
  el.local = { x: -w / 2, y: -h / 2, w, h };
  return el;
}

export function line(sc, o = {}) {
  const { x1 = 0, y1 = 0, x2 = 100, y2 = 0, stroke = C.ink, sw = 3 } = o;
  const g = svg('g', {}, sc.layer(o.layer));
  const l = svg('line', { x1, y1, x2, y2, stroke, 'stroke-width': sw, 'stroke-linecap': o.cap || 'round' }, g);
  if (o.dash) l.setAttribute('stroke-dasharray', o.dash);
  const el = shapeEl(sc, l, g, o, { x1, y1, x2, y2, stroke, 'stroke-width': sw }, {
    fillNodes: [],
    render: (ch) => {
      for (const k in ch) if (k !== 'draw') l.setAttribute(k, ch[k]);
      if ('x1' in ch || 'y1' in ch || 'x2' in ch || 'y2' in ch) l.__len = undefined;
    },
  });
  el.local = { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) };
  el.pivot = [(x1 + x2) / 2, (y1 + y2) / 2];
  return el;
}

function arrowGeom(x1, y1, x2, y2, bend, head, both) {
  const L = Math.hypot(x2 - x1, y2 - y1) || 1;
  const mx = (x1 + x2) / 2 - ((y2 - y1) / L) * bend * L;
  const my = (y1 + y2) / 2 + ((x2 - x1) / L) * bend * L;
  const tan = (ax, ay, bx, by) => {
    const d = Math.hypot(bx - ax, by - ay) || 1;
    return [(bx - ax) / d, (by - ay) / d];
  };
  const [ex, ey] = bend ? tan(mx, my, x2, y2) : tan(x1, y1, x2, y2);
  const [sx, sy] = bend ? tan(mx, my, x1, y1) : tan(x2, y2, x1, y1);
  const back = Math.min(head * 0.85, L * 0.4);
  const X2 = x2 - ex * back;
  const Y2 = y2 - ey * back;
  const X1 = both ? x1 - sx * back : x1;
  const Y1 = both ? y1 - sy * back : y1;
  const d = bend ? `M${X1} ${Y1} Q${mx} ${my} ${X2} ${Y2}` : `M${X1} ${Y1} L${X2} ${Y2}`;
  const tri = (px, py, ux, uy) => {
    const w = head * 0.55;
    return `M${px} ${py} L${px - ux * head - uy * w} ${py - uy * head + ux * w} L${px - ux * head + uy * w} ${py - uy * head - ux * w} Z`;
  };
  return { d, h1: tri(x2, y2, ex, ey), h0: both ? tri(x1, y1, sx, sy) : '' };
}

/** Arrow from (x1,y1) to (x2,y2). Props x1..y2 and bend are tweenable. */
export function arrow(sc, o = {}) {
  const { x1 = 0, y1 = 0, x2 = 100, y2 = 0, stroke = C.ink, sw = 4, head = 18, bend = 0, both = false } = o;
  const g = svg('g', {}, sc.layer(o.layer));
  const shaft = svg('path', { fill: 'none', stroke, 'stroke-width': sw, 'stroke-linecap': 'round' }, g);
  if (o.dash) shaft.setAttribute('stroke-dasharray', o.dash);
  const h1 = svg('path', { fill: stroke, stroke: 'none' }, g);
  const h0 = svg('path', { fill: stroke, stroke: 'none' }, g);
  const geom = (s) => {
    const r = arrowGeom(s.x1, s.y1, s.x2, s.y2, s.bend || 0, s.head ?? head, both);
    shaft.setAttribute('d', r.d);
    h1.setAttribute('d', r.h1);
    h0.setAttribute('d', r.h0);
    shaft.__len = undefined;
  };
  const el = new El({
    scene: sc,
    node: g,
    content: shaft,
    kind: 'shape',
    name: o.name || '',
    init: { opacity: vis(o), x1, y1, x2, y2, bend, stroke, 'stroke-width': sw },
    strokeNodes: [shaft],
    render: (ch, self) => {
      if (['x1', 'y1', 'x2', 'y2', 'bend', 'head'].some((k) => k in ch)) {
        geom(self.cur);
        self._applyDraw(self.cur.draw ?? 1);
      }
      if ('stroke' in ch) {
        shaft.setAttribute('stroke', ch.stroke);
        h1.setAttribute('fill', ch.stroke);
        h0.setAttribute('fill', ch.stroke);
      }
      if ('stroke-width' in ch) shaft.setAttribute('stroke-width', ch['stroke-width']);
      if ('draw' in ch) {
        const hv = clamp((ch.draw - 0.75) / 0.25);
        h1.setAttribute('opacity', hv);
        h0.setAttribute('opacity', hv);
      }
    },
  });
  geom({ x1, y1, x2, y2, bend });
  el.local = { x: Math.min(x1, x2) - head, y: Math.min(y1, y2) - head, w: Math.abs(x2 - x1) + 2 * head, h: Math.abs(y2 - y1) + 2 * head };
  el.pivot = [(x1 + x2) / 2, (y1 + y2) / 2];
  return el;
}

/** Raw SVG path. Prop `d` tweens if both paths share the same command structure. */
export function path(sc, o = {}) {
  const { d = 'M0 0', stroke = C.ink, sw = 3, fill = 'none' } = o;
  const g = svg('g', {}, sc.layer(o.layer));
  const p = svg('path', { d, stroke, 'stroke-width': sw, fill, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g);
  if (o.dash) p.setAttribute('stroke-dasharray', o.dash);
  return shapeEl(sc, p, g, o, { d, stroke, 'stroke-width': sw, fill, fillOpacity: o.fillOpacity ?? 1 }, {
    render: (ch) => {
      for (const k in ch) if (k !== 'draw') p.setAttribute(k, ch[k]);
      if ('d' in ch) p.__len = undefined;
    },
  });
}

/** Polyline / smooth curve through `points` ([[x,y]...]); prop `points` is tweenable. */
export function curve(sc, o = {}) {
  const { points = [], smooth = true, closed = false } = o;
  const build = (pts) => (smooth ? smoothPath(pts, o.tension ?? 0.5) + (closed ? ' Z' : '') : polyPath(pts, closed));
  const el = path(sc, { ...o, d: build(points) });
  const p = el.content;
  el.init.points = points;
  el.renderFn = (ch) => {
    if ('points' in ch) {
      p.setAttribute('d', build(ch.points));
      p.__len = undefined;
    }
    for (const k in ch) if (!['draw', 'points', 'd'].includes(k)) p.setAttribute(k, ch[k]);
  };
  return el;
}

export function polygon(sc, o = {}) {
  return curve(sc, { fill: C.blueL, smooth: false, closed: true, ...o });
}

/** Arc (circle segment) centered at x,y; angles in degrees, 0 = +x, counter-clockwise visually. */
export function arc(sc, o = {}) {
  const { x = 960, y = 500, r = 60, from = 0, to = 90, stroke = C.ink, sw = 3, fill = 'none' } = o;
  const d = arcPath(r, from, to, fill !== 'none');
  const el = path(sc, { ...o, d, stroke, sw, fill });
  el.init.x = x;
  el.init.y = y;
  el.init.from = from;
  el.init.to = to;
  el.pivot = [0, 0];
  const p = el.content;
  el.renderFn = (ch, self) => {
    if ('from' in ch || 'to' in ch || 'r' in ch) {
      p.setAttribute('d', arcPath(self.cur.r ?? r, self.cur.from, self.cur.to, fill !== 'none'));
      p.__len = undefined;
    }
    for (const k of ['stroke', 'stroke-width', 'fill']) if (k in ch) p.setAttribute(k, ch[k]);
  };
  return el;
}

export function arcPath(r, a0, a1, wedge = false) {
  const rad = (a) => (-a * Math.PI) / 180;
  const sx = r * Math.cos(rad(a0));
  const sy = r * Math.sin(rad(a0));
  const ex = r * Math.cos(rad(a1));
  const ey = r * Math.sin(rad(a1));
  const span = a1 - a0;
  const large = Math.abs(span) % 360 > 180 ? 1 : 0;
  const sweep = span > 0 ? 0 : 1;
  const body = `M${sx.toFixed(2)} ${sy.toFixed(2)} A${r} ${r} 0 ${large} ${sweep} ${ex.toFixed(2)} ${ey.toFixed(2)}`;
  return wedge ? `M0 0 L${sx.toFixed(2)} ${sy.toFixed(2)} A${r} ${r} 0 ${large} ${sweep} ${ex.toFixed(2)} ${ey.toFixed(2)} Z` : body;
}

/**
 * Group children so they move/scale/fade together. Children become visible inside the
 * group (unless keepHidden) and the group itself starts hidden (unless show).
 */
export function group(sc, children, o = {}) {
  const g = svg('g', {}, sc.layer(o.layer));
  // keep z-order: the group sits where its first child was, not on top of everything created since
  const first = children.find((c) => c && c.node && c.node.parentNode);
  if (!o.layer && first && first.node.parentNode !== g) first.node.parentNode.insertBefore(g, first.node);
  const el = new El({ scene: sc, node: g, content: null, kind: 'group', name: o.name || '', init: { opacity: vis(o), x: o.x || 0, y: o.y || 0 } });
  for (const ch of children) {
    if (!ch) continue;
    g.appendChild(ch.node);
    ch.parent = el;
    if (!o.keepHidden) ch.init.opacity = ch.init.opacity || 1;
    el.children.push(ch);
  }
  el.local = unionBox(el.children.map((c) => c.boxIn(0, c.init)));
  return el;
}

export function unionBox(boxes) {
  const bs = boxes.filter((b) => b && (b.w || b.h));
  if (!bs.length) return { x: 0, y: 0, w: 0, h: 0 };
  const x0 = Math.min(...bs.map((b) => b.x));
  const y0 = Math.min(...bs.map((b) => b.y));
  const x1 = Math.max(...bs.map((b) => b.x + b.w));
  const y1 = Math.max(...bs.map((b) => b.y + b.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Invisible value holder for driving updaters: b.to(T, {v: 3}); S.always(() => T.v ...). */
export function tracker(sc, value = 0) {
  const el = new El({ scene: sc, node: null, kind: 'tracker', init: { v: value, opacity: 0 }, render: () => {} });
  el._applyChanged = () => {};
  Object.defineProperty(el, 'v', { get: () => (el.cur.v !== undefined ? el.cur.v : el.init.v) });
  return el;
}
