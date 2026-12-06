// ep07 part 2: 点积 → 填满 T×T 分数表（S = QKᵀ）→ 为什么除以 √d
import { TOK, Q, K, SCORES, G, colX, rowY, ROW_LAB_X, COL_LAB_Y, scoreGrid, gridLabels, tintMatrix, cellsBox, vArrow, fmtNum } from './helpers.js';

export const dotScene = {
  id: 'dot',
  title: '点积：有多匹配',
  build(S) {
    const { C, A } = S;
    const ax = S.axes({ x0: 160, y0: 860, w: 640, h: 560, xr: [-1.5, 2.5], yr: [-1.5, 2], xTicks: 1, yTicks: 1, grid: true });
    const qA = vArrow(S, ax, Q[3], { color: C.pink, sw: 7 });
    const kA = K.map((k) => vArrow(S, ax, k, { color: C.yellow }));
    const qL = S.text('$q_{\\text{猫}}$', { x: 742, y: 440, size: 36, color: C.pink, anchor: 'left' });
    const kPos = [[372, 430, 'right'], [742, 650, 'left'], [420, 800, 'left'], [560, 420, 'center']];
    const kL = TOK.map((t, i) => S.text(`$k_{\\text{${t}}}$`, { x: kPos[i][0], y: kPos[i][1], size: 32, color: C.yellow, anchor: kPos[i][2] }));

    const defT = S.text('点积（dot product）：对应位置相乘，再加起来', { x: 1340, y: 190, size: 32, color: C.ink2 });
    const def = S.tex('\\pink{q}\\cdot\\yellow{k} = \\pink{q_1}\\yellow{k_1} + \\pink{q_2}\\yellow{k_2}', { x: 1340, y: 270, size: 56 });
    const ex = S.tex('\\pink{q_{\\text{猫}}}\\cdot\\yellow{k_{\\text{毛茸茸}}} = \\pink{2}\\times\\yellow{2} + \\pink{1}\\times\\yellow{0} = \\orange{4}', { x: 1340, y: 380, size: 46 });
    const geo = S.tex('\\pink{q}\\cdot\\yellow{k} = |\\pink{q}|\\,|\\yellow{k}|\\cos\\theta', { x: 1340, y: 500, size: 50 });
    const theta = S.arc({ x: ax.toX(0), y: ax.toY(0), r: 90, from: 0, to: 26.57, stroke: C.orange, sw: 4 });
    const thL = S.tex('\\theta', { x: ax.toX(0) + 118, y: ax.toY(0) - 24, size: 34, color: C.orange });

    // rotating probe key: live dot product
    const ANG = S.tracker(26.57);
    const LEN = 1.5;
    const tip = (a) => ax.pt(LEN * Math.cos((a * Math.PI) / 180), LEN * Math.sin((a * Math.PI) / 180));
    const [px0, py0] = tip(26.57);
    const probe = S.arrow({ x1: ax.toX(0), y1: ax.toY(0), x2: px0, y2: py0, stroke: C.yellow, sw: 6, head: 20, dash: '12 8' });
    const readFmt = (a) => {
      const r = (a * Math.PI) / 180;
      const v = LEN * (2 * Math.cos(r) + Math.sin(r));
      return `$\\pink{q_{\\text{猫}}}\\cdot\\yellow{k} = ${(Math.abs(v) < 0.005 ? 0 : v).toFixed(2)}$`;
    };
    const read = S.text(readFmt(26.57), { x: 1340, y: 640, size: 44 });
    S.always(() => {
      const [x2, y2] = tip(ANG.v);
      probe.put({ x2, y2 });
      read.put({ html: readFmt(ANG.v) });
    });
    const rules = S.text('方向一致 → 大　　垂直 → 0　　相反 → 负', { x: 1340, y: 720, size: 34, color: C.ink2 });

    const res = TOK.map((t, i) => S.box(`${t}  {orange:**${fmtNum(SCORES[3][i])}**}`, { x: 0, y: 820, size: 34, fill: C.yellowL, stroke: C.yellow, padX: 16, padY: 8 }));
    S.row(res, { x: 1340, y: 820, gap: 22 });
    const resT = S.text('猫对每个词的打分', { x: 1340, y: 740, size: 30, color: C.muted });

    S.beat('现在，让猫去发问。它的查询 q，要和每个词的键 k 比一比，看看有多匹配。我们把这些二维向量画成箭头。', (b) => {
      b.create(ax, { dur: 1 });
      b.cue('查询 q').play(A.create(qA), A.fadeIn(qL));
      b.cue('每个词').play(A.lag(kA.map((a, i) => A.seq([A.create(a, { dur: 0.6 }), A.fadeIn(kL[i], { dur: 0.3 })])), { lag: 0.3 }));
    }, { show: '左：平面上粉色的 q_猫 和四根黄色的 k' });

    S.beat('怎么衡量两个向量有多匹配？用点积：对应位置的数相乘，再全部加起来。', (b) => {
      b.cue('用点积').play(A.fadeIn(defT), A.write(def));
    });

    S.beat('猫的 q 是二、一，毛茸茸的 k 是二、零。二乘二，加上一乘零，等于四。', (b) => {
      b.play(A.indicate(qA, { scale: 1.05 }), A.indicate(kA[1], { scale: 1.08 }));
      b.cue('二乘二').write(ex, { dur: 2 });
    });

    S.beat('点积还有一个几何意义：它等于两个箭头的长度相乘，再乘以它们夹角的余弦。', (b) => {
      b.write(geo);
      b.cue('夹角').play(A.create(theta, { dur: 0.6 }), A.fadeIn(thL));
    });

    S.beat('所以，方向越一致，点积越大；互相垂直，点积为零；方向相反，点积就是负的。', (b) => {
      b.play(A.fadeOut(theta, { dur: 0.3 }), A.fadeOut(thL, { dur: 0.3 }), A.fadeIn(probe), A.fadeIn(read), A.fadeIn(rules));
      b.cue('互相垂直').to(ANG, { v: 116.57 }, { dur: 1.6 });
      b.cue('方向相反').to(ANG, { v: 206.57 }, { dur: 1.6 });
    }, { show: '一根虚线黄箭头绕原点转动，右边实时显示点积：正 → 0 → 负' });

    S.beat('回到我们的例子。毛茸茸的 k 和猫的 q 方向接近，又比较长，点积是四，最大；“的”的 k 指向下方，夹角超过九十度，点积是负一。', (b) => {
      b.play(A.fadeOut(probe, { dur: 0.4 }), A.fadeOut(read, { dur: 0.4 }), A.fadeOut(rules, { dur: 0.4 }), A.fadeIn(resT));
      b.cue('毛茸茸的 k').play(A.indicate(kA[1], { scale: 1.1 }), A.fadeIn(res[1], { scale: 0.6 }));
      b.cue('“的”的 k').play(A.indicate(kA[2], { scale: 1.1 }), A.fadeIn(res[2], { scale: 0.6 }));
    });

    S.beat('“一只”得一，猫自己得三。这四个数，就是猫对每个词打的分。', (b) => {
      b.cue('“一只”').play(A.indicate(kA[0], { scale: 1.1 }), A.fadeIn(res[0], { scale: 0.6 }));
      b.cue('猫自己').play(A.indicate(kA[3], { scale: 1.1 }), A.fadeIn(res[3], { scale: 0.6 }));
    });
  },
};

const KT_Y = [240, 334];
const LAB_X0 = 672; // row labels sit left of Q in this scene

export const scoresScene = {
  id: 'scores',
  title: '填满 T×T 分数表',
  build(S) {
    const { C, A } = S;
    const labs = gridLabels(S, { rowX: LAB_X0, colY: 170 });
    const Qm = tintMatrix(S, Q, { x: G.left - 24 - (2 * G.cell + G.gap) / 2, y: G.cy, color: C.pink, cell: G.cell, gap: G.gap, size: 30 });
    const Km = tintMatrix(S, K, { x: (colX(0) + colX(1)) / 2, y: G.cy, color: C.yellow, cell: G.cell, gap: G.gap, size: 30, bracket: false });
    const qHead = S.tex('\\pink{Q}', { x: Qm.boxAt(0).cx, y: 360, size: 48 });
    const kHead = S.tex('\\yellow{K}', { x: (colX(0) + colX(1)) / 2, y: 360, size: 48 });
    const ktHead = S.tex('\\yellow{K^{\\top}}', { x: 860, y: (KT_Y[0] + KT_Y[1]) / 2, size: 48 });
    const frames = [0, 1, 2, 3].flatMap((i) => [0, 1, 2, 3].map((j) => S.rect({ x: colX(j), y: rowY(i), w: G.cell, h: G.cell, rx: 6, fill: '#FFFFFF', stroke: C.faint, sw: 2 })));
    const grid = scoreGrid(S, { values: SCORES });
    const sij = S.tex('s_{ij} = \\pink{q_i}\\cdot\\yellow{k_j}', { x: 1580, y: 450, size: 54 });
    const sijT = S.text('第 $i$ 行：发问的词\n第 $j$ 列：被比较的词', { x: 1580, y: 560, size: 30, color: C.ink2 });
    const SQK = S.tex('S = \\pink{Q}\\,\\yellow{K^{\\top}}', { x: 1580, y: 700, size: 60 });
    const shape = S.text('$T\\times T$（这里 $4\\times4$）', { x: 1580, y: 790, size: 32, color: C.ink2 });

    const qRow = (i) => cellsBox(Qm.cells[i]);
    const ktCol = (j) => ({ x: colX(j) - G.cell / 2, y: KT_Y[0] - G.cell / 2, w: G.cell, h: KT_Y[1] - KT_Y[0] + G.cell });
    const fillCell = (i, j, dur = 1.2) => A.lag([
      A.circumscribe(qRow(i), { scene: S.scene, color: C.pink, dur, pad: 6 }),
      A.circumscribe(ktCol(j), { scene: S.scene, color: C.yellow, dur, pad: 6 }),
      A.fadeIn(grid.cells[i][j], { scale: 0.5, dur: dur * 0.6 }),
    ], { lag: 0.15 });

    S.beat('不只是猫。句子里每个词都会发问，每个词的 q 都要和所有词的 k 做一次点积。', (b) => {
      b.play(...labs.rows.map((c) => A.fadeIn(c)), A.fadeIn(Qm), A.fadeIn(Km), A.fadeIn(qHead), A.fadeIn(kHead));
      b.cue('每个词的 q').play(A.indicate(Qm, { scale: 1.05 }));
      b.cue('所有词的 k').play(A.indicate(Km, { scale: 1.05 }));
    }, { show: '左边 Q（粉，4×2），右边 K（黄，4×2）' });

    S.beat('为了排得整齐，把 K 竖起来：每个词的 k 变成一列。这个操作叫转置，K 的转置写作 K 右上角一个 T。', (b) => {
      b.play(A.fadeOut(kHead, { dur: 0.3 }));
      const moves = [];
      for (let i = 0; i < 4; i++) for (let c = 0; c < 2; c++) moves.push(A.moveTo(Km.cells[i][c], { x: colX(i), y: KT_Y[c], dur: 1.2 }));
      b.cue('竖起来').play(A.lag(moves, { lag: 0.12, dur: 2.2 }));
      b.play(A.fadeIn(ktHead), ...labs.cols.map((c) => A.fadeIn(c, { shift: [0, -10] })));
    }, { show: 'K 的格子飞到右上方，排成 2×4 的 Kᵀ；每列上方标出对应的词' });

    S.beat('右下方是一张空表：第 i 行第 j 列，就放第 i 个词的 q 和第 j 个词的 k 的点积。', (b) => {
      b.play(A.lag(frames.map((f) => A.fadeIn(f)), { lag: 0.05, dur: 1 }));
      b.cue('第 i 行').write(sij);
      b.fadeIn(sijT);
    });

    S.beat('猫这一行我们刚算过：一、四、负一、三。', (b) => {
      b.play(A.lag([0, 1, 2, 3].map((j) => fillCell(3, j, 1.1)), { lag: 0.5 }));
    });

    S.beat('其他行也一样算。比如第二行，毛茸茸的 q 是一、零，和四个 k 依次点积，得到零、二、零、一。', (b) => {
      b.cue('毛茸茸的 q').indicate(Qm.cells[1][0], { scale: 1.15 });
      b.cue('依次点积').play(A.lag([0, 1, 2, 3].map((j) => fillCell(1, j, 1))), { lag: 0.5 });
    });

    S.beat('剩下两行也填上，就得到一张四乘四的分数表。句子有 T 个词，这张表就是 T 乘 T 的。', (b) => {
      b.play(A.lag([0, 1, 2, 3].flatMap((j) => [A.fadeIn(grid.cells[0][j], { scale: 0.5 }), A.fadeIn(grid.cells[2][j], { scale: 0.5 })]), { lag: 0.12, dur: 1.6 }));
      b.cue('T 乘 T').fadeIn(shape);
    });

    S.beat('你看，左边一行 q，乘上面一列 k，落在交叉的格子里。这正是矩阵乘法：分数表等于 Q 乘以 K 的转置。', (b) => {
      b.play(A.circumscribe(qRow(2), { scene: S.scene, color: C.pink, dur: 1.5 }), A.circumscribe(ktCol(1), { scene: S.scene, color: C.yellow, dur: 1.5 }), A.indicate(grid.cells[2][1], { scale: 1.2 }));
      b.cue('矩阵乘法').write(SQK);
    }, { show: 'S = QKᵀ' });

    S.beat('接下来，这张表要一步步加工，变成真正的注意力权重。', (b) => {
      b.play(A.fadeOut(Qm), A.fadeOut(Km), A.fadeOut(qHead), A.fadeOut(ktHead), A.fadeOut(sij), A.fadeOut(sijT), A.fadeOut(SQK), A.fadeOut(shape), ...frames.map((f) => A.fadeOut(f)));
      b.play(...labs.rows.map((c) => A.shift(c, { dx: ROW_LAB_X - LAB_X0 })), ...labs.cols.map((c) => A.shift(c, { dy: COL_LAB_Y - 170 })));
    });
  },
};

// fixed random draws for the scaling experiment (seed 3: unscaled softmax becomes one-hot at d = 128)
function draws() {
  const r = (() => {
    let a = 3 >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  })();
  const g = () => Math.sqrt(-2 * Math.log(Math.max(1e-12, r()))) * Math.cos(2 * Math.PI * r());
  const q = Array.from({ length: 128 }, g);
  const ks = Array.from({ length: 6 }, () => Array.from({ length: 128 }, g));
  // prefix sums: pre[j][d] = q[0..d) · k_j[0..d)
  return ks.map((k) => {
    const out = [0];
    for (let i = 0; i < 128; i++) out.push(out[i] + q[i] * k[i]);
    return out;
  });
}

export const scaleScene = {
  id: 'scale',
  title: '为什么要除以 √d',
  build(S) {
    const { C, A } = S;
    const pre = draws();
    const DT = S.tracker(2);
    const scoresAt = (d) => pre.map((p) => p[d]);
    const labels = ['k₁', 'k₂', 'k₃', 'k₄', 'k₅', 'k₆'];
    const mk = (x0, color) => S.bars({ x0, y0: 700, w: 620, h: 300, labels, values: [0, 0, 0, 0, 0, 0], colors: labels.map(() => color), labelSize: 30, valueSize: 24 });
    const left = mk(190, C.red);
    const right = mk(1110, C.orange);
    const tL = S.text('直接做 softmax', { x: 500, y: 330, size: 36, weight: 600, color: C.red });
    const tR = S.text('先除以 $\\sqrt d$，再做 softmax', { x: 1420, y: 330, size: 36, weight: 600, color: C.orange });
    const dRead = S.text('$d = 2$', { x: 960, y: 520, size: 52 });
    const rngL = S.text('', { x: 500, y: 800, size: 30, color: C.ink2 });
    const rngR = S.text('', { x: 1420, y: 800, size: 30, color: C.ink2 });
    const span = (xs) => `分数范围：${fmtNum(Math.min(...xs), 1)} ~ ${fmtNum(Math.max(...xs), 1)}`;
    S.always(() => {
      const d = Math.max(1, Math.round(DT.v));
      const s = scoresAt(d);
      const sc = s.map((v) => v / Math.sqrt(d));
      left.put({ values: S.util.softmax(s) });
      right.put({ values: S.util.softmax(sc) });
      dRead.put({ html: `$d = ${d}$` });
      rngL.put({ html: span(s) });
      rngR.put({ html: span(sc) });
    });
    const head = S.tex('\\frac{s_{ij}}{\\sqrt{d}}', { x: 960, y: 200, size: 72 });
    const headT = S.text('$d$：$q$ 和 $k$ 的维度（我们的例子里 $d=2$）', { x: 960, y: 300, size: 32, color: C.ink2 });

    S.beat('在把分数变成权重之前，还有一个小细节：每个分数都要先除以根号 d。d 是 q 和 k 的维度，我们的例子里 d 等于二。', (b) => {
      b.write(head);
      b.cue('d 是').fadeIn(headT);
    }, { show: '分数 ÷ √d' });

    S.beat('为什么？我们做个实验。随机生成一个 q 和六个 k，每个分量都是平均为零、方差为一的随机数，算出六个点积。', (b) => {
      b.play(A.fadeOut(head, { dur: 0.4 }), A.fadeOut(headT, { dur: 0.4 }));
      b.cue('随机生成').play(A.fadeIn(left), A.fadeIn(right), A.fadeIn(dRead), A.fadeIn(rngL), A.fadeIn(rngR));
    }, { show: '两组柱状图：左边直接 softmax，右边先 ÷√d 再 softmax' });

    S.beat('左边直接做 softmax，右边先除以根号 d 再做。现在 d 只有二，两边看起来差不多。', (b) => {
      b.cue('左边').write(tL);
      b.cue('右边').write(tR);
    });

    S.beat('现在把维度调大。真实模型里，每个头的 d 通常是六十四或者一百二十八。', (b) => {
      b.cue('调大').to(DT, { v: 128 }, { dur: 4, ease: 'inOut' });
    }, { show: 'd 从 2 滑到 128：左边一根柱子独大，右边保持平缓' });

    S.beat('左边的分数越拉越开，softmax 几乎把全部权重压到了一个词上，其他词都接近零。', (b) => {
      b.play(A.circumscribe(left, { color: C.red, dur: 1.6 }), A.indicate(rngL, { scale: 1.08 }));
    });

    S.beat('这很糟糕：softmax 这么尖的时候，输入稍微变一变，输出几乎纹丝不动，梯度接近零，模型就很难学习。', (b) => {
      b.cue('梯度接近零').indicate(tL, { color: C.red });
    }, { hold: 0.5 });

    const l1 = S.tex('\\pink{q}\\cdot\\yellow{k} = \\pink{q_1}\\yellow{k_1} + \\pink{q_2}\\yellow{k_2} + \\cdots + \\pink{q_d}\\yellow{k_d}', { x: 960, y: 220, size: 52 });
    const as1 = S.text('假设：各分量互相独立，平均为 0，方差为 1', { x: 960, y: 320, size: 34, color: C.ink2 });
    const as2 = S.text('每一项：平均 0，方差 $\\operatorname{Var}(q_ik_i)=\\mathbb E[q_i^2]\\,\\mathbb E[k_i^2]=1$', { x: 960, y: 395, size: 34, color: C.ink2 });
    const m1 = S.tex('\\p{v}{\\operatorname{Var}(\\pink{q}\\cdot\\yellow{k})} \\p{e}{=} \\operatorname{Var}(q_1k_1) + \\operatorname{Var}(q_2k_2) + \\cdots + \\operatorname{Var}(q_dk_d)', { x: 960, y: 520, size: 46 });
    const m2 = S.tex('\\p{v}{\\operatorname{Var}(\\pink{q}\\cdot\\yellow{k})} \\p{e}{=} \\underbrace{1 + 1 + \\cdots + 1}_{d\\ \\text{个}}', { x: 960, y: 520, size: 46 });
    const m3 = S.tex('\\p{v}{\\operatorname{Var}(\\pink{q}\\cdot\\yellow{k})} \\p{e}{=} \\p{d}{d}', { x: 960, y: 520, size: 46 });
    const sd = S.text('标准差（波动的典型大小）$= \\sqrt d$', { x: 960, y: 625, size: 38 });
    const fin = S.tex('\\operatorname{Var}\\!\\left(\\frac{\\pink{q}\\cdot\\yellow{k}}{\\sqrt d}\\right) = \\frac{d}{(\\sqrt d)^2} = \\orange{1}', { x: 960, y: 780, size: 50 });

    S.beat('分数为什么会越拉越开？看点积的式子：它是 d 项相加。', (b) => {
      b.clear();
      b.write(l1, { dur: 1.6 });
    });

    S.beat('假设 q 和 k 的各个分量互相独立，平均为零，方差为一。方差衡量的是波动有多大。这样，每一项的平均是零，方差是一。', (b) => {
      b.cue('假设').fadeIn(as1, { shift: [0, 10] });
      b.cue('每一项').fadeIn(as2, { shift: [0, 10] });
    });

    S.beat('独立的随机数相加，方差也跟着相加。d 项加起来，方差就是 d。', (b) => {
      b.write(m1, { dur: 1.4 });
      b.cue('跟着相加').morph(m1, m2, { dur: 1.2 });
      b.cue('方差就是').morph(m2, m3, { dur: 1 });
    }, { show: '推导：Var(q·k) = Var(q₁k₁)+…+Var(q_dk_d) = 1+…+1 = d' });

    S.beat('方差是 d，波动的典型大小，也就是标准差，就是根号 d。d 等于一百二十八时，大约是十一。', (b) => {
      b.write(sd);
    });

    S.beat('而一个数除以根号 d，方差会除以 d。所以除完以后，方差变回一：不管维度多大，分数的尺度都稳定了。', (b) => {
      b.write(fin, { dur: 1.6 });
      b.cue('方差变回一').circumscribe(fin, { color: C.orange, dur: 1.6 });
    });
  },
};
