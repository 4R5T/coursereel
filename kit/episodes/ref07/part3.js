// ep07 part 3: 缩放 → 因果遮罩 → 逐行 softmax → 对 v 加权求和
import { TOK, V, SCORES, SCALED, EXPS, SUMS, ATTN, OUT, G, colX, rowY, COL_LAB_Y, scoreGrid, gridLabels, weightColor, scoreColor, vec, tintMatrix, vArrow, fmtNum } from './helpers.js';

const upper = (i, j) => j > i;

/** The −∞ overlay cells (only the j > i ones are ever shown). */
function maskOverlay(S, show) {
  const vals = [0, 1, 2, 3].map((i) => [0, 1, 2, 3].map((j) => (upper(i, j) ? -Infinity : 0)));
  const m = scoreGrid(S, { values: vals, colorFn: () => S.C.greyL, show: false });
  m.set({ opacity: 1 });
  m.cells.flat().forEach((c) => c.set({ opacity: 0 }));
  m.cells.forEach((r, i) => r.forEach((c, j) => upper(i, j) && c.content.setAttribute('stroke', S.C.faint)));
  m.cells.forEach((r, i) => r.forEach((c, j) => c.content.nextSibling.setAttribute('fill', S.C.red)));
  if (show) m.cells.forEach((r, i) => r.forEach((c, j) => upper(i, j) && c.set({ opacity: 1 })));
  m.upperCells = m.cells.flatMap((r, i) => r.filter((_, j) => upper(i, j)));
  return m;
}

export const maskScene = {
  id: 'mask',
  title: '因果遮罩：不许偷看',
  cut: true,
  build(S) {
    const { C, A } = S;
    const labs = gridLabels(S, { show: true });
    const grid = scoreGrid(S, { values: SCORES, show: true });
    const ws = S.group([...labs.all, grid]);
    const ov = maskOverlay(S, false);
    const div = S.tex('\\div\\sqrt{2}\\approx 1.41', { x: 1580, y: 450, size: 52 });

    const tHead = S.text('每个位置要猜的下一个词', { x: 1570, y: COL_LAB_Y, size: 30, color: C.green });
    const targets = ['毛茸茸', '的', '猫', '……'].map((t, i) => S.text(`→ {green:${t}}`, { x: 1340, y: rowY(i), size: 36, anchor: 'left' }));
    const cheat = S.text('偷看答案！', { x: 1460, y: rowY(1), size: 36, color: C.red, weight: 700, anchor: 'left' });
    const X1 = (j) => G.left + j * G.step - G.gap / 2;
    const Y1 = (i) => G.top + i * G.step - G.gap / 2;
    const R = G.left + G.size + 6;
    const TOP = G.top - 6;
    const stair = S.polygon({ points: [[X1(1), TOP], [R, TOP], [R, Y1(3)], [X1(3), Y1(3)], [X1(3), Y1(2)], [X1(2), Y1(2)], [X1(2), Y1(1)], [X1(1), Y1(1)]], fill: 'none', stroke: C.red, sw: 4, dash: '12 8' });
    const future = S.text('看的是“未来”', { x: 1312, y: rowY(0), size: 34, color: C.red, weight: 600, anchor: 'left' });
    const expT = S.tex('e^{-\\infty} = 0', { x: 1580, y: 470, size: 60 });
    const name = S.text('因果遮罩（causal mask）', { x: 1580, y: 580, size: 36, weight: 600 });
    const Mf = S.tex('M_{ij} = \\begin{cases} 0 & j \\le i \\\\ -\\infty & j > i \\end{cases}', { x: 1580, y: 560, size: 46 });
    const plusM = S.tex('\\frac{\\pink{Q}\\yellow{K^{\\top}}}{\\sqrt d} + M', { x: 1580, y: 760, size: 50 });

    S.beat('回到分数表。我们的 d 等于二，所以每个分数都要除以根号二，也就是大约一点四一。', (b) => {
      b.fadeIn(ws, { dur: 0.6 });
      b.cue('除以根号二').write(div);
      b.cue('每个分数').play(...grid.cells.flat().map((c, k) => A.to(c, { v: SCALED[Math.floor(k / 4)][k % 4] }, { dur: 1.6 })));
    }, { show: '表里每个数都除以 √2' });

    S.beat('接下来是一个关键的限制。语言模型的任务是预测下一个词。训练时，整句话一次送进去，每个位置都同时在练习猜它的下一个词。', (b) => {
      b.play(A.fadeOut(div, { dur: 0.4 }));
      b.cue('整句话').play(A.fadeIn(tHead), A.lag(targets.map((t) => A.fadeIn(t, { shift: [-14, 0] })), { lag: 0.3 }));
    }, { show: '右侧：每一行要猜的下一个词（绿色）' });

    S.beat('如果毛茸茸在猜下一个词的时候，能偷看后面的“的”和“猫”，那就是作弊：答案就摆在眼前。', (b) => {
      b.cue('偷看').play(A.circumscribe({ x: colX(2) - G.cell / 2, y: rowY(1) - G.cell / 2, w: G.step + G.cell, h: G.cell }, { scene: S.scene, color: C.red, dur: 2.4 }), A.indicate(labs.rows[1], { scale: 1.12 }));
      b.cue('作弊').play(A.indicate(targets[1], { color: C.red, scale: 1.2 }), A.fadeIn(cheat));
    });

    S.beat('所以规定：每个词只能看它自己和它前面的词。表里右上方这些格子，看的都是未来。', (b) => {
      b.play(A.fadeOut(cheat, { dur: 0.3 }), A.fadeOut(tHead, { dur: 0.3 }), ...targets.map((t) => A.fadeOut(t, { dur: 0.3 })));
      b.cue('右上方').play(A.create(stair, { dur: 1 }), A.fadeIn(future));
    }, { show: '右上三角被红色虚线框出' });

    S.beat('做法很简单：把这些位置的分数，直接换成负无穷。这一步叫因果遮罩，英文是 causal mask。', (b) => {
      b.cue('直接换成').play(A.lag(ov.upperCells.map((c) => A.fadeIn(c, { scale: 0.6 })), { lag: 0.2, dur: 1.4 }));
      b.cue('因果遮罩').play(A.fadeOut(future, { dur: 0.3 }), A.write(name));
    });

    S.beat('为什么是负无穷？因为下一步要取指数，而 e 的负无穷次方等于零。这些位置的权重就会恰好是零。', (b) => {
      b.play(A.to(name, { y: 330 }, { dur: 0.5 }));
      b.cue('e 的负无穷').write(expT);
      b.cue('恰好是零').play(...ov.upperCells.map((c) => A.indicate(c, { scale: 1.1 })));
    });

    S.beat('注意，猫是最后一个词，本来就能看见所有词，所以猫这一行，一个格子都没被遮住。', (b) => {
      b.cue('猫这一行').play(A.circumscribe({ x: G.left, y: rowY(3) - G.cell / 2, w: G.size, h: G.cell }, { scene: S.scene, color: C.orange, dur: 1.8 }), A.indicate(labs.rows[3], { scale: 1.12 }));
    });

    S.beat('写成公式，就是给分数表加上一个遮罩矩阵 M：允许看的位置加零，不允许看的位置加负无穷。', (b) => {
      b.play(A.fadeOut(expT, { dur: 0.3 }), A.fadeOut(stair, { dur: 0.3 }));
      b.write(Mf);
      b.cue('允许看').write(plusM);
    });

    S.beat('', (b) => {
      b.play(A.fadeOut(Mf), A.fadeOut(plusM), A.fadeOut(name));
    }, { min: 0.9 });
  },
};

export const softmaxScene = {
  id: 'softmax',
  title: '逐行 softmax：分数变权重',
  cut: true,
  build(S) {
    const { C, A } = S;
    const labs = gridLabels(S, { show: true });
    const grid = scoreGrid(S, { values: SCALED, show: true });
    const ov = maskOverlay(S, true);
    const f = S.tex('\\softmax(z)_j = \\frac{\\p{e}{e^{z_j}}}{\\p{s}{\\sum_k e^{z_k}}}', { x: 1570, y: 215, size: 50 });
    const step1 = S.text('① 取指数', { x: 1460, y: 318, size: 28, color: C.ink2 });
    const step2 = S.text('② 除以总和', { x: 1690, y: 318, size: 28, color: C.ink2 });

    // vertical working for the 猫 row
    const CX = [1385, 1560, 1745];
    const heads = ['$z$', '$e^{z}$', '$e^{z}/\\Sigma$'].map((t, k) => S.text(t, { x: CX[k], y: 380, size: 34, color: k === 2 ? C.orange : C.ink2 }));
    const rowM = (vals, colorFn) => S.matrix({ x: G.cx, y: rowY(3), rows: 1, cols: 4, values: [vals], cell: G.cell, gap: G.gap, size: 30, fmt: fmtNum, colorFn, bracket: false, childrenHidden: true });
    const zCol = rowM(SCALED[3], (v) => scoreColor(C, S.util.mixColor, v));
    const zCells = zCol.cells[0];
    zCells.forEach((c, j) => c.set({ x: colX(j), y: rowY(3), opacity: 0 }));
    const eCol = tintMatrix(S, EXPS[3].map((v) => [v]), { x: CX[1], y: G.cy, color: C.yellow, cell: G.cell, gap: G.gap, size: 28, bracket: false, fmt: (v) => fmtNum(v), childrenHidden: true });
    const wCol = rowM(ATTN[3], (v) => weightColor(C, S.util.mixColor, v));
    wCol.cells[0].forEach((c, j) => c.set({ x: CX[2], y: rowY(j), opacity: 0 }));
    const sum = S.text(`总和 $\\Sigma \\approx ${SUMS[3].toFixed(2)}$`, { x: CX[1], y: 820, size: 32 });

    S.beat('现在，每一行的分数要变成权重。权重必须是正的，而且一行加起来要等于一。这正是 softmax 做的事。', (b) => {
      b.cue('softmax').write(f);
    }, { show: 'softmax 公式' });

    S.beat('softmax 分两步：先对每个数取 e 的指数，把它们都变成正数；再除以这一行的总和。', (b) => {
      b.cue('取 e 的指数').play(A.fadeIn(step1), A.circumscribe(f, { color: C.ink2, dur: 1.2, pad: 6 }));
      b.cue('再除以').fadeIn(step2);
    });

    S.beat('拿猫这一行来算。它的四个分数是：零点七一、二点八三、负零点七一、二点一二。', (b) => {
      b.play(A.circumscribe({ x: G.left, y: rowY(3) - G.cell / 2, w: G.size, h: G.cell }, { scene: S.scene, color: C.orange, dur: 1.4 }), A.fadeIn(heads[0]));
      b.play(...zCells.map((c) => A.add(c)));
      b.cue('零点七一').play(A.lag(zCells.map((c, j) => A.moveTo(c, { x: CX[0], y: rowY(j), dur: 1 })), { lag: 0.35, dur: 2.2 }));
    }, { show: '猫这一行的四个分数竖着排到右边' });

    S.beat('取指数以后，变成二点零三、十六点九二、零点四九、八点三四。全都是正数，而且大的变得更大。', (b) => {
      b.fadeIn(heads[1]);
      b.cue('二点零三').play(A.lag(eCol.cells.map((r) => A.fadeIn(r[0], { shift: [-30, 0] })), { lag: 0.4, dur: 2.2 }));
      b.cue('大的变得更大').indicate(eCol.cells[1][0], { scale: 1.15 });
    });

    S.beat('它们加起来约等于二十七点七八。每个数除以这个总和，就得到零点零七、零点六一、零点零二、零点三零。', (b) => {
      b.write(sum);
      b.cue('每个数除以').fadeIn(heads[2]);
      b.cue('零点零七').play(A.lag(wCol.cells[0].map((c) => A.fadeIn(c, { shift: [-30, 0] })), { lag: 0.4, dur: 2.2 }));
    });

    S.beat('看，猫把百分之六十一的注意力给了毛茸茸，百分之三十给了自己，“的”几乎被忽略了。', (b) => {
      b.cue('百分之六十一').indicate(wCol.cells[0][1], { scale: 1.2 });
      b.cue('百分之三十').indicate(wCol.cells[0][3], { scale: 1.2 });
      b.cue('“的”').indicate(wCol.cells[0][2], { scale: 1.2 });
    });

    // the full attention-weight matrix
    const AV = ATTN.map((r, i) => r.map((w, j) => (upper(i, j) ? null : w)));
    const Ag = scoreGrid(S, { values: AV, colorFn: (v) => weightColor(C, S.util.mixColor, v) });
    Ag.cells.forEach((r, i) => r.forEach((c, j) => upper(i, j) && c.set({ text: '0' })));
    const sums = [0, 1, 2, 3].map((i) => S.text('和 = 1', { x: 1320, y: rowY(i), size: 30, color: C.orange, anchor: 'left' }));
    const aName = S.text('注意力权重矩阵 $A$', { x: 1610, y: 250, size: 40, weight: 600, color: C.orange });

    S.beat('每一行都单独做一次 softmax。第一行只能看自己，权重就是一；被遮住的格子，权重全是零。', (b) => {
      b.play(A.fadeOut(f, { dur: 0.4 }), A.fadeOut(step1, { dur: 0.4 }), A.fadeOut(step2, { dur: 0.4 }), A.fadeOut(sum, { dur: 0.4 }), ...heads.map((h) => A.fadeOut(h, { dur: 0.4 })), ...zCells.map((c) => A.fadeOut(c, { dur: 0.4 })), A.fadeOut(eCol, { dur: 0.4 }), ...wCol.cells[0].map((c) => A.fadeOut(c, { dur: 0.4 })));
      for (let i = 0; i < 4; i++) b.at(1 + i * 0.7).with(A.lag(Ag.cells[i].map((c) => A.fadeIn(c, { scale: 0.7, dur: 0.5 })), { lag: 0.2 }));
      b.cue('第一行').indicate(Ag.cells[0][0], { scale: 1.2 });
      b.cue('被遮住的').play(...Ag.cells.flatMap((r, i) => r.filter((_, j) => upper(i, j))).map((c) => A.indicate(c, { scale: 1.1 })));
    }, { show: '整张表变成橙色的权重，遮住的格子是灰色的 0' });

    S.beat('这张表就叫注意力权重矩阵，记作 A。颜色越深，关注得越多；每一行加起来都等于一。', (b) => {
      b.cue('注意力权重矩阵').write(aName);
      b.cue('每一行').play(A.lag(sums.map((t) => A.fadeIn(t, { shift: [-14, 0] })), { lag: 0.3 }));
    });

    S.beat('', (b) => {
      b.play(...sums.map((t) => A.fadeOut(t)), A.fadeOut(aName), A.fadeOut(grid, { dur: 0.01 }), A.fadeOut(ov, { dur: 0.01 }));
    }, { min: 0.9 });
  },
};

export const valuesScene = {
  id: 'values',
  title: '用权重对 v 加权求和',
  build(S) {
    const { C, A } = S;
    const labs = gridLabels(S, { show: true });
    const AV = ATTN.map((r, i) => r.map((w, j) => (upper(i, j) ? null : w)));
    const Ag = scoreGrid(S, { values: AV, colorFn: (v) => weightColor(C, S.util.mixColor, v), show: true });
    Ag.cells.forEach((r, i) => r.forEach((c, j) => upper(i, j) && c.set({ text: '0' })));

    const LY = [330, 450, 570, 690];
    const WX = 330;
    const VX = 560;
    const times = LY.map((y) => S.text('×', { x: 430, y, size: 40, color: C.ink2 }));
    const vs = V.map((v, j) => vec(S, v, { x: VX, y: LY[j], color: C.green, cell: 64, size: 30 }));
    const plus = LY.slice(1).map((y) => S.text('+', { x: WX, y: y - 60, size: 32, color: C.muted }));
    const oRes = S.text(`$o_{\\text{猫}} = (${OUT[3][0].toFixed(2)},\\ ${OUT[3][1].toFixed(2)})$`, { x: 430, y: 800, size: 46, color: C.green });

    const ax = S.axes({ x0: 1210, y0: 860, w: 480, h: 560, xr: [-0.5, 2.5], yr: [-1.25, 2.25], xTicks: 1, yTicks: 1, grid: true });
    const vA = V.map((v) => vArrow(S, ax, v, { color: S.util.mixColor(C.green, '#ffffff', 0.45), sw: 4, head: 16 }));
    const vLab = [[1, 1, 'left', 14, -8], [2, 0, 'left', -10, -34], [0, -1, 'left', 14, 0], [0, 2, 'left', 14, 0]].map(([x, y, an, dx, dy], j) => S.text(`$v_{\\text{${TOK[j]}}}$`, { x: ax.toX(x) + dx, y: ax.toY(y) + dy, size: 36, color: C.green, anchor: an }));
    const w = ATTN[3];
    const pts = [[0, 0]];
    V.forEach((v, j) => pts.push([pts[j][0] + w[j] * v[0], pts[j][1] + w[j] * v[1]]));
    const chain = V.map((_, j) => vArrow(S, ax, pts[j + 1], { from: pts[j], color: C.orange, sw: 6, head: 18 }));
    const res = vArrow(S, ax, OUT[3], { color: C.green, sw: 8, head: 24 });
    const resL = S.text('$o_{\\text{猫}}$', { x: ax.toX(OUT[3][0]) + 18, y: ax.toY(OUT[3][1]) + 30, size: 34, color: C.green, anchor: 'left' });
    const resid = S.tex('x_{\\text{猫}} \\;\\leftarrow\\; x_{\\text{猫}} + \\purple{W_O}\\, \\green{o_{\\text{猫}}}', { x: 1450, y: 210, size: 46 });

    S.beat('权重有了，最后一步：用这些权重，把每个词的值向量 v 加权求和。还是先看猫这一行。', (b) => {
      b.play(A.circumscribe({ x: G.left, y: rowY(3) - G.cell / 2, w: G.size, h: G.cell }, { scene: S.scene, color: C.orange, dur: 1.2 }));
      b.cue('还是先看').play(...Ag.cells.slice(0, 3).flat().map((c) => A.fadeOut(c, { dur: 0.5 })), ...labs.rows.map((c) => A.fadeOut(c, { dur: 0.5 })));
      b.play(...Ag.cells[3].map((c, j) => A.moveTo(c, { x: WX, y: LY[j], dur: 1.2 })), ...labs.cols.map((c, j) => A.shift(c, { dx: 170 - colX(j), dy: LY[j] - COL_LAB_Y, dur: 1.2 })));
    }, { show: '猫这一行的四个权重竖着排到左边，旁边是对应的词' });

    S.beat('猫的输出，等于零点零七乘一只的 v，加零点六一乘毛茸茸的 v，加零点零二乘“的”的 v，再加零点三零乘猫自己的 v。', (b) => {
      [0, 1, 2, 3].forEach((j) => b.cue(['零点零七', '零点六一', '零点零二', '零点三零'][j]).with(A.lag([A.fadeIn(times[j]), A.fadeIn(vs[j], { shift: [-20, 0] }), ...(j ? [A.fadeIn(plus[j - 1])] : [])], { lag: 0.3, dur: 0.9 })));
    }, { show: 'o_猫 = 0.07·v₁ + 0.61·v₂ + 0.02·v₃ + 0.30·v₄' });

    S.beat('画在平面上看：每个 v 先按自己的权重缩短，再一个接一个首尾相连。', (b) => {
      b.create(ax, { dur: 0.8 });
      b.play(...vA.map((a) => A.create(a, { dur: 0.6 })), ...vLab.map((l) => A.fadeIn(l)));
      b.cue('首尾相连').play(A.lag(chain.map((a) => A.create(a, { dur: 0.7 })), { lag: 0.6 }));
    }, { show: '淡绿色是原始的 v；橙色是按权重缩短后首尾相接' });

    S.beat('结果是一点二九、零点六六。它主要来自毛茸茸的值，再混进一些猫自己的信息。', (b) => {
      b.play(A.create(res), A.fadeIn(resL), A.write(oRes));
      b.cue('毛茸茸的值').indicate(chain[1], { scale: 1.08 });
      b.cue('猫自己').indicate(chain[3], { scale: 1.08 });
    });

    S.beat('这个输出再乘一个输出矩阵 W O，变回和 x 一样的维度，再加回猫原来的向量上。于是，猫的表示里就带上了毛茸茸的意思。', (b) => {
      b.cue('输出矩阵').write(resid);
      b.cue('加回').circumscribe(resid, { color: C.green, dur: 1.4 });
    }, { show: '残差更新：x_猫 ← x_猫 + W_O o_猫' });

    const Am = S.matrix({ x: 520, y: 520, rows: 4, cols: 4, values: ATTN, cell: 74, gap: 6, size: 24, fmt: (v) => fmtNum(v), colorFn: (v) => weightColor(C, S.util.mixColor, v) });
    const Vm = tintMatrix(S, V, { x: 1010, y: 520, color: C.green, cell: 74, gap: 6, size: 26 });
    const Om = tintMatrix(S, OUT, { x: 1420, y: 520, color: C.green, cell: 86, gap: 6, size: 26, fmt: (v) => fmtNum(v) });
    const ops = [['\\times', 830], ['=', 1210]].map(([t, x]) => S.tex(t, { x, y: 520, size: 52 }));
    const names = [['\\orange{A}', 520], ['\\green{V}', 1010], ['O', 1420]].map(([t, x]) => S.tex(t, { x, y: 300, size: 52 }));
    const sh = [['T\\times T', 520], ['T\\times d', 1010], ['T\\times d', 1420]].map(([t, x]) => S.tex(t, { x, y: 760, size: 38, color: C.ink2 }));

    S.beat('每个词都这样做：用自己那一行权重，对所有的 v 加权求和。写成矩阵，就是 A 乘以 V，每一行是一个词的输出。', (b) => {
      b.clear();
      b.play(A.fadeIn(Am), A.fadeIn(names[0]));
      b.cue('写成矩阵').play(A.fadeIn(ops[0]), A.fadeIn(Vm), A.fadeIn(names[1]));
      b.play(A.fadeIn(ops[1]), A.fadeIn(Om), A.fadeIn(names[2]), ...sh.map((s) => A.fadeIn(s)));
      b.cue('每一行').play(A.circumscribe(Om.rangeBox(3, 0, 3, 1), { scene: S.scene, color: C.green, dur: 1.4 }));
    }, { show: 'O = A V（4×4 乘 4×2 得 4×2）' });
  },
};
