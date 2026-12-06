// ep07 shared data + small widgets. All numbers below are computed, not typed by hand,
// so every value shown on screen is consistent with every other one.

export const TOK = ['一只', '毛茸茸', '的', '猫'];
export const T = TOK.length;
export const D_HEAD = 2;

// token vectors x (4-d) and the three projection matrices (2×4); q = W_Q x etc.
export const X = [
  [0, 1, 0, -1],
  [1, -1, 0, 1],
  [2, 0, 1, 2],
  [1, 1, 1, -1],
];
export const WQ = [[1, -1, 1, -1], [1, 1, -1, 0]];
export const WK = [[2, -1.5, -1, -1.5], [1, 0, -1, -1]];
export const WV = [[3, 0, -4, -1], [1, -0.5, 0, -1.5]];

const mv = (W, x) => W.map((r) => r.reduce((s, w, i) => s + w * x[i], 0));
export const Q = X.map((x) => mv(WQ, x));
export const K = X.map((x) => mv(WK, x));
export const V = X.map((x) => mv(WV, x));

const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
export const SCORES = Q.map((q) => K.map((k) => dot(q, k)));
export const SCALED = SCORES.map((r) => r.map((v) => v / Math.sqrt(D_HEAD)));
export const MASKED = SCALED.map((r, i) => r.map((v, j) => (j <= i ? v : -Infinity)));
export const EXPS = MASKED.map((r) => r.map((v) => (v === -Infinity ? 0 : Math.exp(v))));
export const SUMS = EXPS.map((r) => r.reduce((a, b) => a + b, 0));
export const ATTN = EXPS.map((r, i) => r.map((e) => e / SUMS[i]));
export const OUT = ATTN.map((a) => [0, 1].map((c) => a.reduce((s, w, j) => s + w * V[j][c], 0)));

// ---------- formatting ----------
const MINUS = '−';
export const fmtNum = (v, dp = 2) => {
  if (v === -Infinity) return `${MINUS}∞`;
  if (Number.isInteger(v)) return String(v).replace('-', MINUS);
  const s = v.toFixed(dp);
  return (/^-0\.0+$/.test(s) ? s.slice(1) : s).replace('-', MINUS);
};
export const fmtInt = (v) => fmtNum(v, 1);

// ---------- score-grid geometry (shared by scores / mask / softmax / values scenes) ----------
export const G = { cx: 1100, cy: 583, cell: 84, gap: 10 };
G.step = G.cell + G.gap;
G.size = 4 * G.cell + 3 * G.gap;
G.left = G.cx - G.size / 2;
G.top = G.cy - G.size / 2;
export const colX = (j) => G.left + G.cell / 2 + j * G.step;
export const rowY = (i) => G.top + G.cell / 2 + i * G.step;
export const ROW_LAB_X = 890; // right edge of the row (query) labels in the compact layout
export const COL_LAB_Y = 360; // centre of the column (key) labels in the compact layout

export function scoreColor(C, mix, v) {
  if (v === -Infinity) return C.greyL;
  const p = Math.min(1, Math.abs(v) / 3);
  return mix('#ffffff', v >= 0 ? C.blue : C.red, 0.1 + 0.55 * p);
}
export function weightColor(C, mix, w) {
  return mix('#ffffff', C.orange, 0.05 + 0.85 * Math.min(1, w));
}

/** 4×4 grid of score cells at the shared position. */
export function scoreGrid(S, { values, colorFn, fmt = fmtNum, show = false, size = 30, name } = {}) {
  const cf = colorFn || ((v) => scoreColor(S.C, S.util.mixColor, v));
  return S.matrix({ x: G.cx, y: G.cy, rows: 4, cols: 4, cell: G.cell, gap: G.gap, values, fmt, colorFn: cf, size, bracket: false, show, childrenHidden: !show, name });
}

/** Small tinted chip whose right edge (anchor 'right') or centre sits at x. */
export function chip(S, label, { x, y, color, size = 30, anchor = 'center', show = false, padX = 10, padY = 6 }) {
  const w = S.text(label, { size }).w + 2 * padX;
  const cx = anchor === 'right' ? x - w / 2 : anchor === 'left' ? x + w / 2 : x;
  const fill = S.util.mixColor(color, '#ffffff', 0.82);
  return S.box(label, { x: cx, y, size, fill, stroke: color, sw: 2.5, padX, padY, rx: 10, show });
}

/** Row (query) + column (key) token labels around the grid. */
export function gridLabels(S, { show = false, rowX = ROW_LAB_X, colY = COL_LAB_Y } = {}) {
  const { C } = S;
  const rows = TOK.map((t, i) => chip(S, t, { x: rowX, y: rowY(i), color: C.pink, anchor: 'right', show }));
  const cols = TOK.map((t, j) => chip(S, t, { x: colX(j), y: colY, color: C.yellow, size: 26, padX: 6, padY: 5, show }));
  return { rows, cols, all: [...rows, ...cols] };
}

/** Small vector (1×n) of tinted cells with numbers, e.g. q = (2, 1). */
export function vec(S, vals, { x, y, color, cell = 60, size = 28, show = false, bracket = true, fmt = fmtInt, vertical = false }) {
  const fill = S.util.mixColor(color, '#ffffff', 0.78);
  const values = vertical ? vals.map((v) => [v]) : [vals];
  return S.matrix({ x, y, rows: values.length, cols: values[0].length, values, cell, gap: 5, size, fill, fmt, colorFn: () => fill, bracket, show });
}

/** Matrix of tinted cells (all one colour) with numbers. */
export function tintMatrix(S, values, { x, y, color, cell = 56, size = 26, show = false, bracket = true, fmt = fmtInt, gap = 5, childrenHidden = false }) {
  const fill = S.util.mixColor(color, '#ffffff', 0.78);
  return S.matrix({ x, y, rows: values.length, cols: values[0].length, values, cell, gap, size, fill, fmt, colorFn: () => fill, bracket, show, childrenHidden });
}

/** World box of a set of cells (build-time positions). */
export function cellsBox(cells) {
  const xs = cells.map((c) => c.init.x);
  const ys = cells.map((c) => c.init.y);
  const h = cells[0].local.w / 2;
  return { x: Math.min(...xs) - h, y: Math.min(...ys) - h, w: Math.max(...xs) - Math.min(...xs) + 2 * h, h: Math.max(...ys) - Math.min(...ys) + 2 * h };
}

/** Arrow on axes `ax` from the origin (or `from`) to data point p. */
export function vArrow(S, ax, p, { color, from = [0, 0], sw = 6, head = 20 } = {}) {
  const [x1, y1] = ax.pt(from[0], from[1]);
  const [x2, y2] = ax.pt(p[0], p[1]);
  return S.arrow({ x1, y1, x2, y2, stroke: color, sw, head });
}
