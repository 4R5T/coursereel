// Composite teaching widgets built from primitives.
import { svg } from './dom.js';
import { El } from './element.js';
import { C, CYCLE, CYCLE_L, FONT } from './theme.js';
import { text, rect, circle, line, curve, group, rawHtml, unionBox } from './shapes.js';
import { mixColor, clamp } from './util.js';

/** Move an element (any kind) so its box center lands at (cx, cy). Build-time only. */
export function placeCenter(el, cx, cy) {
  const b = el.boxIn(0, el.init);
  el.init.x += cx - b.cx;
  el.init.y += cy - b.cy;
  return el;
}

/** Lay out elements in a row centered at (x, y). Returns the elements. */
export function row(els, { x = 960, y = 500, gap = 24 } = {}) {
  const ws = els.map((e) => e.boxIn(0, e.init).w);
  const total = ws.reduce((a, b) => a + b, 0) + gap * (els.length - 1);
  let cur = x - total / 2;
  els.forEach((e, i) => {
    placeCenter(e, cur + ws[i] / 2, y);
    cur += ws[i] + gap;
  });
  return els;
}

/** Lay out elements in a column centered at (x, y). */
export function column(els, { x = 960, y = 500, gap = 20 } = {}) {
  const hs = els.map((e) => e.boxIn(0, e.init).h);
  const total = hs.reduce((a, b) => a + b, 0) + gap * (els.length - 1);
  let cur = y - total / 2;
  els.forEach((e, i) => {
    placeCenter(e, x, cur + hs[i] / 2);
    cur += hs[i] + gap;
  });
  return els;
}

/** Labeled rounded box (rect + centered text). Returns a group with .rect and .label. */
export function box(sc, label, o = {}) {
  const { x = 960, y = 500, size = 34, color = C.ink, fill = C.blueL, stroke = C.blue, sw = 3, padX = 28, padY = 16, rx = 12 } = o;
  const t = text(sc, label, { x, y, size, color, weight: o.weight ?? 500, maxWidth: o.maxWidth, layer: o.layer, cjkOk: o.cjkOk });
  const w = o.w ?? t.w + 2 * padX;
  const h = o.h ?? t.h + 2 * padY;
  const r = rect(sc, { x, y, w, h, rx, fill, stroke, sw, layer: o.layer, dash: o.dash });
  const g = group(sc, [r, t], { show: o.show, layer: o.layer, name: o.name || `box:${label}` });
  g.rect = r;
  g.label = t;
  return g;
}

/** Row of token chips. Returns group with .chips (each a box group). */
export function tokens(sc, list, o = {}) {
  const { x = 960, y = 500, gap = 12, size = 34, colors = null, mono = false } = o;
  const chips = list.map((tok, i) => {
    const ci = colors ? colors[i % colors.length] : i % CYCLE.length;
    const stroke = typeof ci === 'number' ? CYCLE[ci] : ci;
    const fill = typeof ci === 'number' ? CYCLE_L[ci] : mixColor(ci, '#ffffff', 0.82);
    const label = mono ? `\`${tok}\`` : tok;
    return box(sc, label, { x, y, size, fill, stroke, sw: 2.5, padX: o.padX ?? 16, padY: o.padY ?? 8, rx: 10, weight: 500, layer: o.layer, cjkOk: o.cjkOk });
  });
  row(chips, { x, y, gap });
  const g = group(sc, chips, { show: o.show || o.childrenHidden, keepHidden: o.childrenHidden, layer: o.layer, name: o.name || 'tokens' });
  if (o.childrenHidden) chips.forEach((c) => (c.init.opacity = 0));
  g.chips = chips;
  return g;
}

/**
 * Bar chart. Props `values` (array) and `colors` (array) are tweenable.
 * horizontal: labels on the left, bars grow to the right (good for vocab distributions).
 */
export function bars(sc, o = {}) {
  const {
    x0 = 600, y0 = 800, w = 700, h = 400, labels = [], values = [], max = 1, gap = 0.28,
    horizontal = false, labelSize = 30, valueSize = 26, fmt = (v) => `${(v * 100).toFixed(0)}%`,
    showValues = true, color = C.blue, labelWidth = 0,
  } = o;
  const n = values.length;
  const colors = o.colors || values.map(() => color);
  const g = svg('g', {}, sc.layer(o.layer));
  const base = horizontal
    ? svg('line', { x1: x0, y1: y0 - h, x2: x0, y2: y0, stroke: C.ink2, 'stroke-width': 3 }, g)
    : svg('line', { x1: x0, y1: y0, x2: x0 + w, y2: y0, stroke: C.ink2, 'stroke-width': 3 }, g);
  const slot = (horizontal ? h : w) / Math.max(1, n);
  const thick = slot * (1 - gap);
  const items = values.map((_, i) => {
    const bar = svg('rect', { rx: 4 }, g);
    const lab = svg('text', { 'font-size': labelSize, fill: C.ink, 'font-family': FONT.sans, 'dominant-baseline': 'middle' }, g);
    lab.textContent = labels[i] ?? '';
    const val = svg('text', { 'font-size': valueSize, fill: C.ink2, 'font-family': FONT.sans, 'dominant-baseline': 'middle' }, g);
    return { bar, lab, val };
  });
  const layout = (vals, cols) => {
    items.forEach((it, i) => {
      const v = clamp((vals[i] ?? 0) / max, 0, 1.2);
      const c = cols[i] || color;
      it.bar.setAttribute('fill', c);
      if (horizontal) {
        const cy = y0 - h + slot * (i + 0.5);
        const len = v * w;
        setA(it.bar, { x: x0, y: cy - thick / 2, width: Math.max(0, len), height: thick });
        setA(it.lab, { x: x0 - 16 - labelWidth, y: cy, 'text-anchor': labelWidth ? 'start' : 'end' });
        setA(it.val, { x: x0 + len + 12, y: cy, 'text-anchor': 'start' });
      } else {
        const cx = x0 + slot * (i + 0.5);
        const len = v * h;
        setA(it.bar, { x: cx - thick / 2, y: y0 - len, width: thick, height: Math.max(0, len) });
        setA(it.lab, { x: cx, y: y0 + labelSize * 0.9, 'text-anchor': 'middle' });
        setA(it.val, { x: cx, y: y0 - len - valueSize * 0.8, 'text-anchor': 'middle' });
      }
      it.val.textContent = showValues ? fmt(vals[i] ?? 0) : '';
    });
  };
  layout(values, colors);
  const el = new El({
    scene: sc,
    node: g,
    content: g,
    kind: 'bars',
    name: o.name || 'bars',
    init: { opacity: o.show ? 1 : 0, values: values.slice(), colors: colors.slice() },
    render: (ch, self) => {
      if ('values' in ch || 'colors' in ch) layout(self.cur.values, self.cur.colors);
    },
  });
  el.local = horizontal ? { x: x0 - 140, y: y0 - h, w: w + 240, h } : { x: x0, y: y0 - h - 40, w, h: h + 80 };
  el.base = base;
  /** World-space center of bar i's slot (for arrows/labels). */
  el.slotCenter = (i) => (horizontal ? { x: x0, y: y0 - h + slot * (i + 0.5) } : { x: x0 + slot * (i + 0.5), y: y0 });
  el.slot = slot;
  return el;
}

const setA = (n, a) => {
  for (const k in a) n.setAttribute(k, a[k]);
};

/** Default heat color for matrix cells: negative -> red, positive -> blue. */
export function heat(v, vmax = 1) {
  const p = clamp(Math.abs(v) / (vmax || 1));
  return mixColor('#ffffff', v >= 0 ? C.blue : C.red, 0.12 + 0.75 * p);
}

/**
 * Matrix / vector of cells centered at (x, y). Each cell is an El with tweenable `v`
 * (updates number + color) and `fill`. Returns group with .cells[i][j].
 */
export function matrix(sc, o = {}) {
  const { x = 960, y = 500, rows = 3, cols = 3, cell = 56, gap = 6, values = null, numbers = true, fmt = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(1)), size = 24, bracket = true, vmax = null } = o;
  const colorFn = o.colorFn || ((v) => heat(v, vmax ?? maxAbs(values)));
  const W = cols * cell + (cols - 1) * gap;
  const H = rows * cell + (rows - 1) * gap;
  const left = x - W / 2;
  const top = y - H / 2;
  const cells = [];
  for (let i = 0; i < rows; i++) {
    const rowCells = [];
    for (let j = 0; j < cols; j++) {
      const v = values ? values[i][j] : null;
      const cx = left + j * (cell + gap) + cell / 2;
      const cy = top + i * (cell + gap) + cell / 2;
      rowCells.push(cellEl(sc, { cx, cy, cell, v, fill: o.fill || (v === null ? C.greyL : colorFn(v)), fixedFill: !!o.fill, numbers, fmt, size, colorFn, stroke: o.stroke, layer: o.layer }));
    }
    cells.push(rowCells);
  }
  const kids = cells.flat();
  if (bracket) {
    const bw = 14;
    const pad = 10;
    const lb = curve(sc, { points: [[left - pad, top - pad], [left - pad - bw, top - pad], [left - pad - bw, top + H + pad], [left - pad, top + H + pad]], smooth: false, stroke: C.ink2, sw: 3, layer: o.layer });
    const rb = curve(sc, { points: [[left + W + pad, top - pad], [left + W + pad + bw, top - pad], [left + W + pad + bw, top + H + pad], [left + W + pad, top + H + pad]], smooth: false, stroke: C.ink2, sw: 3, layer: o.layer });
    kids.push(lb, rb);
  }
  const g = group(sc, kids, { show: o.show || o.childrenHidden, keepHidden: o.childrenHidden, layer: o.layer, name: o.name || 'matrix' });
  if (o.childrenHidden) cells.flat().forEach((c) => (c.init.opacity = 0));
  g.cells = cells;
  g.rowsN = rows;
  g.colsN = cols;
  g.geom = { left, top, W, H, cell, gap };
  /** World box (at build-time position) of a row / column / cell range. */
  g.rangeBox = (i0, j0, i1 = i0, j1 = j0) => ({
    x: left + j0 * (cell + gap),
    y: top + i0 * (cell + gap),
    w: (j1 - j0 + 1) * (cell + gap) - gap,
    h: (i1 - i0 + 1) * (cell + gap) - gap,
  });
  return g;
}

const maxAbs = (vals) => (vals ? Math.max(1e-9, ...vals.flat().map((v) => Math.abs(v))) : 1);

function cellEl(sc, { cx, cy, cell, v, fill, fixedFill, numbers, fmt, size, colorFn, stroke, layer }) {
  const g = svg('g', {}, sc.layer(layer));
  const r = svg('rect', { x: -cell / 2, y: -cell / 2, width: cell, height: cell, rx: 6, fill, stroke: stroke || 'none', 'stroke-width': 2 }, g);
  const t = svg('text', { x: 0, y: 1, 'font-size': size, fill: C.ink, 'font-family': FONT.sans, 'text-anchor': 'middle', 'dominant-baseline': 'middle' }, g);
  if (numbers && v !== null) t.textContent = fmt(v);
  const el = new El({
    scene: sc,
    node: g,
    content: r,
    kind: 'cell',
    init: { x: cx, y: cy, opacity: 0, fill, ...(v !== null ? { v } : {}) },
    pivot: [0, 0],
    strokeNodes: [r],
    fillNodes: [r],
    render: (ch, self) => {
      if ('v' in ch && numbers) t.textContent = fmt(ch.v);
      if ('v' in ch || 'fill' in ch) {
        // explicit fill (fixed or animated) wins; otherwise the colour follows v — same result
        // whether frames are played in order or sought directly
        const fillTracked = (self.scene.tl.byEl.get(self.id) || []).some((tr) => tr.prop === 'fill');
        const useFill = fixedFill || fillTracked || self.cur.v === undefined;
        r.setAttribute('fill', useFill ? self.cur.fill : colorFn(self.cur.v));
      }
      if ('stroke' in ch) r.setAttribute('stroke', ch.stroke);
      if ('text' in ch) t.textContent = ch.text;
      if ('textColor' in ch) t.setAttribute('fill', ch.textColor);
    },
  });
  el.local = { x: -cell / 2, y: -cell / 2, w: cell, h: cell };
  return el;
}

/** Axes with ticks. Returns group with .toX/.toY/.pt and .plot(fn) (plot is a standalone curve). */
export function axes(sc, o = {}) {
  const { x0 = 400, y0 = 800, w = 1100, h = 560, xr = [0, 1], yr = [0, 1], xTicks = null, yTicks = null, tickSize = 24, color = C.ink2, grid = false } = o;
  const toX = (v) => x0 + ((v - xr[0]) / (xr[1] - xr[0])) * w;
  const toY = (v) => y0 - ((v - yr[0]) / (yr[1] - yr[0])) * h;
  const g = svg('g', {}, sc.layer(o.layer));
  // axis lines sit at value 0 by default; origin: 'min' puts them at the lower-left corner (log plots)
  const ax0 = o.origin === 'min' ? yr[0] : clamp(0, yr[0], yr[1]);
  const ay0 = o.origin === 'min' ? xr[0] : clamp(0, xr[0], xr[1]);
  const ticks = (spec, r) => (Array.isArray(spec) ? spec : spec ? range(Math.ceil(r[0] / spec) * spec, r[1], spec) : []);
  const fmtX = o.xTickFmt || o.tickFmt || ((v) => +v.toFixed(3));
  const fmtY = o.yTickFmt || o.tickFmt || ((v) => +v.toFixed(3));
  if (grid) {
    for (const v of ticks(xTicks, xr)) svg('line', { x1: toX(v), y1: y0 - h, x2: toX(v), y2: y0, stroke: C.grid, 'stroke-width': 1.5 }, g);
    for (const v of ticks(yTicks, yr)) svg('line', { x1: x0, y1: toY(v), x2: x0 + w, y2: toY(v), stroke: C.grid, 'stroke-width': 1.5 }, g);
  }
  svg('line', { x1: x0, y1: toY(ax0), x2: x0 + w + 16, y2: toY(ax0), stroke: color, 'stroke-width': 3 }, g);
  svg('line', { x1: toX(ay0), y1: y0 + 0, x2: toX(ay0), y2: y0 - h - 16, stroke: color, 'stroke-width': 3 }, g);
  svg('path', { d: `M${x0 + w + 26} ${toY(ax0)} l-14 -7 v14 z`, fill: color }, g);
  svg('path', { d: `M${toX(ay0)} ${y0 - h - 26} l-7 14 h14 z`, fill: color }, g);
  for (const v of ticks(xTicks, xr)) {
    svg('line', { x1: toX(v), y1: toY(ax0) - 6, x2: toX(v), y2: toY(ax0) + 6, stroke: color, 'stroke-width': 2 }, g);
    const t = svg('text', { x: toX(v), y: toY(ax0) + tickSize + 8, 'font-size': tickSize, fill: C.muted, 'font-family': FONT.sans, 'text-anchor': 'middle' }, g);
    t.textContent = fmtX(v);
  }
  for (const v of ticks(yTicks, yr)) {
    svg('line', { x1: toX(ay0) - 6, y1: toY(v), x2: toX(ay0) + 6, y2: toY(v), stroke: color, 'stroke-width': 2 }, g);
    const t = svg('text', { x: toX(ay0) - 14, y: toY(v), 'font-size': tickSize, fill: C.muted, 'font-family': FONT.sans, 'text-anchor': 'end', 'dominant-baseline': 'middle' }, g);
    t.textContent = fmtY(v);
  }
  const kids = [];
  if (o.xLabel) kids.push(text(sc, o.xLabel, { x: x0 + w + 40, y: toY(ax0), size: o.labelSize || 32, anchor: 'left', color: C.ink2, layer: o.layer }));
  if (o.yLabel) kids.push(text(sc, o.yLabel, { x: toX(ay0), y: y0 - h - 52, size: o.labelSize || 32, color: C.ink2, layer: o.layer }));
  const frame = new El({ scene: sc, node: g, content: g, kind: 'axes-frame', init: { opacity: 1 } });
  frame.local = { x: x0 - 60, y: y0 - h - 30, w: w + 60, h: h + 70 };
  const el = group(sc, [frame, ...kids], { show: o.show, layer: o.layer, name: o.name || 'axes' });
  Object.assign(el, { toX, toY, xr, yr, labels: kids });
  el.geom = { x0, y0, w, h };
  el.pt = (x, y) => [toX(x), toY(y)];
  /** Standalone curve of fn over [from,to] (world coords; does not follow the axes if moved). */
  el.plot = (fn, po = {}) => {
    const from = po.from ?? xr[0];
    const to = po.to ?? xr[1];
    const n = po.n ?? 160;
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const xv = from + ((to - from) * i) / n;
      const yv = fn(xv);
      if (Number.isFinite(yv)) pts.push([toX(xv), clamp(toY(yv), y0 - h - 40, y0 + 40)]);
    }
    return curve(sc, { points: pts, smooth: false, stroke: po.stroke || C.blue, sw: po.sw || 5, layer: po.layer || o.layer, name: po.name });
  };
  /** Points of fn as an array (for tweening a curve's `points` prop). */
  el.sample = (fn, from = xr[0], to = xr[1], n = 160) => {
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const xv = from + ((to - from) * i) / n;
      pts.push([toX(xv), clamp(toY(fn(xv)), y0 - h - 40, y0 + 40)]);
    }
    return pts;
  };
  return el;
}

function range(a, b, step) {
  const out = [];
  for (let v = a; v <= b + 1e-9; v += step) out.push(+v.toFixed(10));
  return out;
}

/** Fully connected network diagram. Returns group with .nodes[l][i], .edges[l][i][j]. */
export function net(sc, o = {}) {
  const { x = 960, y = 500, w = 900, h = 520, layers = [3, 4, 2], r = 24, colors = [C.blue, C.purple, C.orange, C.green], edge = C.faint, sw = 2 } = o;
  const xs = layers.map((_, l) => x - w / 2 + (layers.length === 1 ? w / 2 : (w * l) / (layers.length - 1)));
  const ys = layers.map((n) => Array.from({ length: n }, (_, i) => y - h / 2 + (n === 1 ? h / 2 : (h * i) / (n - 1))));
  const edges = [];
  for (let l = 0; l < layers.length - 1; l++) {
    edges.push(ys[l].map((y1) => ys[l + 1].map((y2) => line(sc, { x1: xs[l] + r, y1, x2: xs[l + 1] - r, y2, stroke: edge, sw, layer: o.layer }))));
  }
  const nodes = layers.map((_, l) => ys[l].map((yy) => circle(sc, { x: xs[l], y: yy, r, fill: '#ffffff', stroke: colors[l % colors.length], sw: 4, layer: o.layer })));
  const g = group(sc, [...edges.flat(2), ...nodes.flat()], { show: o.show || o.childrenHidden, keepHidden: o.childrenHidden, layer: o.layer, name: o.name || 'net' });
  if (o.childrenHidden) [...edges.flat(2), ...nodes.flat()].forEach((c) => (c.init.opacity = 0));
  g.nodes = nodes;
  g.edges = edges;
  g.xs = xs;
  g.ys = ys;
  return g;
}

/** Curly brace spanning (x1,y1)->(x2,y2), bulging toward `side` (normal direction). */
export function brace(sc, o = {}) {
  const { x1, y1, x2, y2, depth = 22, stroke = C.ink2, sw = 3, label = null, size = 32, color = C.ink2, flip = false } = o;
  const L = Math.hypot(x2 - x1, y2 - y1);
  const ux = (x2 - x1) / L;
  const uy = (y2 - y1) / L;
  let nx = -uy;
  let ny = ux;
  if (flip) {
    nx = -nx;
    ny = -ny;
  }
  const P = (s, d) => [x1 + ux * s + nx * d, y1 + uy * s + ny * d];
  const q = depth;
  const m = L / 2;
  const pts = [P(0, 0), P(q * 0.6, q * 0.5), P(m - q * 0.6, q * 0.5), P(m, q), P(m + q * 0.6, q * 0.5), P(L - q * 0.6, q * 0.5), P(L, 0)];
  const d = `M${pts[0]} Q${P(0, q * 0.5)} ${pts[1]} L${pts[2]} Q${P(m, q * 0.5)} ${pts[3]} Q${P(m, q * 0.5)} ${pts[4]} L${pts[5]} Q${P(L, q * 0.5)} ${pts[6]}`.replace(/,/g, ' ');
  const pathEl = curve(sc, { points: [], stroke, sw, layer: o.layer });
  pathEl.content.setAttribute('d', d);
  pathEl.init.points = undefined;
  pathEl.renderFn = (ch) => {
    for (const k of ['stroke', 'stroke-width']) if (k in ch) pathEl.content.setAttribute(k, ch[k]);
  };
  const kids = [pathEl];
  let lab = null;
  if (label) {
    const [lx, ly] = P(m, q + size * 0.9);
    lab = text(sc, label, { x: lx, y: ly, size, color, layer: o.layer, maxWidth: o.maxWidth });
    kids.push(lab);
  }
  const g = group(sc, kids, { show: o.show, layer: o.layer, name: o.name || 'brace' });
  g.label = lab;
  return g;
}

const PY_TOKEN = /(#.*$)|\b(def|return|for|in|if|else|elif|while|import|from|as|class|with|lambda|None|True|False|and|or|not|yield)\b|\b(\d+\.?\d*)\b/gm;

/** Code block (Python-ish highlighting). */
export function code(sc, src, o = {}) {
  const escd = src.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const hl = escd.replace(PY_TOKEN, (m, com, kw, num) => {
    if (com) return `<span style="color:${C.muted}">${com}</span>`;
    if (kw) return `<span style="color:${C.purple};font-weight:600">${kw}</span>`;
    return `<span style="color:${C.orange}">${num}</span>`;
  });
  return rawHtml(sc, hl, {
    font: 'mono', size: o.size || 28, color: C.ink, lh: 1.5, pre: true, align: 'left', anchor: o.anchor || 'center',
    x: o.x ?? 960, y: o.y ?? 500, bg: o.bg ?? '#F1EEE6', pad: 0.8, show: o.show, layer: o.layer, name: o.name || 'code',
  });
}

/** Simple table of markup strings. rows[0] is the header. Returns group with .cells[r][c]. */
export function table(sc, rows, o = {}) {
  const { x = 960, y = 500, size = 30, padX = 26, padY = 14, header = true, colors = null } = o;
  const cellsT = rows.map((r, ri) => r.map((s) => text(sc, s, { size, weight: header && ri === 0 ? 600 : 400, color: header && ri === 0 ? C.ink : C.ink2, layer: o.layer })));
  const nc = Math.max(...rows.map((r) => r.length));
  const colW = Array.from({ length: nc }, (_, c) => Math.max(...cellsT.map((r) => (r[c] ? r[c].w : 0))) + 2 * padX);
  const rowH = cellsT.map((r) => Math.max(...r.map((t) => t.h)) + 2 * padY);
  const W = colW.reduce((a, b) => a + b, 0);
  const H = rowH.reduce((a, b) => a + b, 0);
  const left = x - W / 2;
  const top = y - H / 2;
  const kids = [];
  let cy = top;
  rowH.forEach((rh, ri) => {
    const bg = rect(sc, { x: x, y: cy + rh / 2, w: W, h: rh, rx: 0, sw: 0, stroke: 'none', fill: header && ri === 0 ? C.greyL : colors?.[ri] || (ri % 2 ? '#F6F4EE' : '#FFFFFF'), layer: o.layer });
    kids.push(bg);
    let cx = left;
    cellsT[ri].forEach((t, ci) => {
      placeCenter(t, cx + colW[ci] / 2, cy + rh / 2);
      cx += colW[ci];
    });
    cy += rh;
  });
  const frame = rect(sc, { x, y, w: W, h: H, rx: 6, fill: 'none', stroke: C.faint, sw: 2, layer: o.layer });
  const g = group(sc, [...kids, ...cellsT.flat(), frame], { show: o.show, layer: o.layer, name: o.name || 'table' });
  g.cells = cellsT;
  g.geom = { left, top, W, H, colW, rowH };
  g.rowBox = (ri) => ({ x: left, y: top + rowH.slice(0, ri).reduce((a, b) => a + b, 0), w: W, h: rowH[ri] });
  return g;
}

/** Highlight rectangle around a world box {x,y,w,h}. */
export function frameBox(sc, b, o = {}) {
  const pad = o.pad ?? 10;
  return rect(sc, { x: b.x + b.w / 2, y: b.y + b.h / 2, w: b.w + 2 * pad, h: b.h + 2 * pad, rx: o.rx ?? 10, fill: o.fill ?? 'none', stroke: o.stroke ?? C.orange, sw: o.sw ?? 4, layer: o.layer, dash: o.dash, name: o.name });
}

export { unionBox };
