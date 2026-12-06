// ep07 part 4: 完整公式（morph）→ 多头注意力 → 代码骨架
import { TOK, ATTN, weightColor, fmtNum } from './helpers.js';

const QK = '\\p{q}{\\pink{Q}}\\p{k}{\\yellow{K^{\\top}}}';
const FRAC = `\\frac{${QK}}{\\p{r}{\\sqrt{d}}}`;
const F = [
  QK,
  FRAC,
  `${FRAC} \\p{m}{+\\, M}`,
  `\\p{sm}{\\softmax}\\!\\left(${FRAC} \\p{m}{+\\, M}\\right)`,
  `\\p{sm}{\\softmax}\\!\\left(${FRAC} \\p{m}{+\\, M}\\right)\\p{v}{\\green{V}}`,
  `\\p{at}{\\operatorname{Attention}(Q,K,V)} = \\p{sm}{\\softmax}\\!\\left(${FRAC} \\p{m}{+\\, M}\\right)\\p{v}{\\green{V}}`,
];

export const formulaScene = {
  id: 'formula',
  title: '完整公式',
  build(S) {
    const { C, A } = S;
    const fs = F.map((t) => S.tex(t, { x: 960, y: 400, size: 76 }));
    const caps = [
      '① 打分：每对词的点积，得到 $T\\times T$ 的分数表',
      '② 缩放：除以 $\\sqrt d$，让分数的尺度稳定',
      '③ 遮罩：加上 $M$，挡住未来',
      '④ 归一：每一行做 softmax，变成权重',
      '⑤ 汇总：用权重对 $V$ 加权求和',
    ].map((t) => S.text(t, { x: 960, y: 620, size: 40, color: C.ink2 }));
    const says = [
      '把刚才的步骤串起来，就是注意力的完整公式。第一步，Q 乘以 K 的转置，得到 T 乘 T 的分数表。',
      '第二步，除以根号 d，让分数的尺度保持稳定。',
      '第三步，加上因果遮罩 M，挡住未来。',
      '第四步，每一行做 softmax，把分数变成权重。',
      '第五步，乘以 V，用权重对值向量加权求和。',
    ];
    says.forEach((say, k) => {
      S.beat(say, (b) => {
        if (k === 0) b.cue('第一步').write(fs[0], { dur: 1 });
        else {
          b.morph(fs[k - 1], fs[k], { dur: 1.2 });
          b.with(A.fadeOut(caps[k - 1], { dur: 0.4 }));
        }
        b.fadeIn(caps[k], { shift: [0, 12] });
      }, { show: k === 4 ? 'softmax(QKᵀ/√d + M) V' : '' });
    });

    const name = S.text('缩放点积注意力 · Scaled Dot-Product Attention', { x: 960, y: 610, size: 40, weight: 600, color: C.orange });
    const cite = S.text('Vaswani 等，《Attention Is All You Need》，2017', { x: 960, y: 680, size: 30, color: C.muted });
    S.beat('这就是 2017 年那篇著名论文《Attention Is All You Need》里的缩放点积注意力。', (b) => {
      b.play(A.fadeOut(caps[4], { dur: 0.4 }), A.morph(fs[4], fs[5], { dur: 1.2 }));
      b.play(A.write(name), A.fadeIn(cite));
    });

    const fin = fs[5];
    const at = (key) => {
      const p = fin.parts.get(key).box;
      return fin.x + p.x + p.w / 2;
    };
    const shapes = [
      S.text('$\\pink{Q}$：$T\\times d$', { x: 560, y: 610, size: 36 }),
      S.text('$\\yellow{K^{\\top}}$：$d\\times T$', { x: 960, y: 610, size: 36 }),
      S.text('$\\green{V}$：$T\\times d$', { x: 1360, y: 610, size: 36 }),
    ];
    const brace = S.text('$T\\times T$ 的权重', { x: (at('sm') + at('m')) / 2 + 40, y: 260, size: 32, color: C.orange });
    const outS = S.text('输出：$T\\times d$，每个词一个向量', { x: 960, y: 720, size: 36 });
    S.beat('看一下形状：Q 是 T 乘 d，K 的转置是 d 乘 T，乘出来是 T 乘 T；再乘上 T 乘 d 的 V，输出又是 T 乘 d，每个词一个向量。', (b) => {
      b.play(A.fadeOut(name, { dur: 0.4 }), A.fadeOut(cite, { dur: 0.4 }));
      b.cue('Q 是').fadeIn(shapes[0], { shift: [0, -10] });
      b.cue('K 的转置').fadeIn(shapes[1], { shift: [0, -10] });
      b.cue('乘出来是').fadeIn(brace);
      b.cue('再乘上').fadeIn(shapes[2], { shift: [0, -10] });
      b.cue('输出又是').write(outS);
    });

    const par = S.text('所有词一起算：几次矩阵乘法搞定 → GPU 最擅长', { x: 960, y: 870, size: 36, color: C.purple });
    S.beat('而且，所有词的输出，是用几次矩阵乘法一起算出来的，不用一个词一个词地排队。这正是 GPU 最擅长的事。', (b) => {
      b.cue('一起算').write(par);
    });
  },
};

// three illustrative head patterns (rows sum to 1, causal)
const HEADS = [
  { title: '头 1：名词找形容词', w: [[1], [0.3, 0.7], [0.2, 0.7, 0.1], [0.05, 0.85, 0.02, 0.08]] },
  { title: '头 2：看前一个词', w: [[1], [0.9, 0.1], [0.05, 0.9, 0.05], [0.02, 0.03, 0.9, 0.05]] },
  { title: '头 3：盯着句首', w: [[1], [0.9, 0.1], [0.85, 0.05, 0.1], [0.8, 0.05, 0.05, 0.1]] },
];
const HX = [420, 960, 1500];

export const headsScene = {
  id: 'heads',
  title: '多头注意力',
  build(S) {
    const { C, A } = S;
    const wc = (v) => (v === null ? C.greyL : weightColor(C, S.util.mixColor, v));
    const full = (w) => [0, 1, 2, 3].map((i) => [0, 1, 2, 3].map((j) => (j <= i ? w[i][j] : null)));
    const one = S.matrix({ x: 960, y: 500, rows: 4, cols: 4, values: full(ATTN), cell: 72, gap: 6, size: 24, fmt: (v) => fmtNum(v), colorFn: wc, bracket: false });
    const oneT = S.text('一个头：每个词只有一行权重', { x: 960, y: 250, size: 38, weight: 600 });
    const legend = S.text(`行、列依次是：${TOK.join(' · ')}`, { x: 960, y: 760, size: 30, color: C.muted });
    const rel = S.text('形容词 → 名词　　代词 → 前文　　动词 → 主语　……', { x: 960, y: 850, size: 36, color: C.ink2 });

    S.beat('到这里，我们讲完了一个注意力头。但一个头有个局限：每个词只有一行权重，一次只能按一种标准去挑别的词。', (b) => {
      b.play(A.fadeIn(one), A.write(oneT), A.fadeIn(legend));
      b.cue('只有一行').play(A.circumscribe(one.rangeBox(3, 0, 3, 3), { scene: S.scene, color: C.orange, dur: 1.6 }));
    });

    S.beat('可是词和词之间的关系有很多种：形容词修饰名词，代词指回前文，动词要找它的主语……', (b) => {
      b.write(rel, { dur: 2.2 });
    });

    const grids = HEADS.map((h, k) => S.matrix({ x: HX[k], y: 500, rows: 4, cols: 4, values: full(h.w), cell: 62, gap: 6, size: 22, fmt: (v) => fmtNum(v, 2), colorFn: wc, bracket: false }));
    const titles = HEADS.map((h, k) => S.text(h.title, { x: HX[k], y: 300, size: 34, weight: 600, color: C.ink }));
    const own = HEADS.map((h, k) => S.tex(`\\purple{W_Q^{(${k + 1})}, W_K^{(${k + 1})}, W_V^{(${k + 1})}}`, { x: HX[k], y: 690, size: 32 }));
    const demo = S.text('示意', { x: 1760, y: 200, size: 28, color: C.muted });

    S.beat('办法是：同时开好几个头。每个头有自己的一套 W Q、W K、W V，各自独立地算注意力。', (b) => {
      b.play(A.fadeOut(one), A.fadeOut(oneT), A.fadeOut(rel), A.to(legend, { y: 800 }, { dur: 0.6 }));
      b.play(A.lag(grids.map((g, k) => A.seq([A.fadeIn(g, { dur: 0.6 }), A.fadeIn(own[k], { dur: 0.4 })])), { lag: 0.3 }));
    }, { show: '三个头三张不同的权重表' });

    S.beat('比如，一个头专门让名词去找形容词；另一个头总是看前一个词；还有的头喜欢盯着句子的开头。这些都是示意。', (b) => {
      b.cue('一个头').fadeIn(titles[0]);
      b.cue('另一个头').fadeIn(titles[1]);
      b.cue('还有的头').fadeIn(titles[2]);
      b.cue('示意').fadeIn(demo);
    });

    // split / concat diagram
    const BX = 520;
    const BW = 640;
    const SEG = BW / 4;
    const HC = [C.pink, C.teal, C.brown, C.purple];
    const bar = (y, color, h = 46) => S.rect({ x: BX + BW / 2, y, w: BW, h, rx: 8, fill: S.util.mixColor(color, '#ffffff', 0.8), stroke: color, sw: 3 });
    const segs = (y, cols, fillMix = 0.75) => cols.map((c, i) => S.rect({ x: BX + SEG * (i + 0.5), y, w: SEG - 8, h: 46, rx: 8, fill: S.util.mixColor(c, '#ffffff', fillMix), stroke: c, sw: 3 }));
    const xBar = bar(230, C.blue);
    const xL = S.text('$x$：$D$ 维', { x: BX - 30, y: 230, size: 34, anchor: 'right', color: C.blue });
    const a1 = S.arrow({ x1: BX + BW / 2, y1: 260, x2: BX + BW / 2, y2: 335, stroke: C.ink2, sw: 3, head: 14 });
    const wqL = S.text('乘 $\\purple{W_Q}$（$D\\times D$）', { x: BX + BW / 2 + 30, y: 297, size: 30, anchor: 'left' });
    const qSeg = segs(370, HC);
    const qL = S.text('$q$：切成 $N$ 段', { x: BX - 30, y: 370, size: 34, anchor: 'right', color: C.pink });
    const dL = HC.map((_, i) => S.text('$d$ 维', { x: BX + SEG * (i + 0.5), y: 370, size: 26 }));
    const headBox = HC.map((c, i) => S.box(`头 ${i + 1}`, { x: BX + SEG * (i + 0.5), y: 520, w: SEG - 14, h: 80, size: 30, fill: S.util.mixColor(c, '#ffffff', 0.85), stroke: c }));
    const dn1 = HC.map((_, i) => S.arrow({ x1: BX + SEG * (i + 0.5), y1: 396, x2: BX + SEG * (i + 0.5), y2: 476, stroke: HC[i], sw: 3, head: 12 }));
    const dn2 = HC.map((_, i) => S.arrow({ x1: BX + SEG * (i + 0.5), y1: 562, x2: BX + SEG * (i + 0.5), y2: 640, stroke: HC[i], sw: 3, head: 12 }));
    const oSeg = segs(670, HC.map(() => C.green), 0.8);
    HC.forEach((c, i) => oSeg[i].set({ stroke: c }));
    const oL = S.text('拼接：$N\\times d = D$', { x: BX - 30, y: 670, size: 34, anchor: 'right', color: C.green });
    const a2 = S.arrow({ x1: BX + BW / 2, y1: 700, x2: BX + BW / 2, y2: 775, stroke: C.ink2, sw: 3, head: 14 });
    const woL = S.text('乘 $\\purple{W_O}$：把各头的发现混合', { x: BX + BW / 2 + 30, y: 737, size: 30, anchor: 'left' });
    const outBar = bar(810, C.green);
    const outL = S.text('输出：$D$ 维', { x: BX - 30, y: 810, size: 34, anchor: 'right', color: C.green });
    const dForm = S.tex('d = \\frac{D}{N}', { x: 1530, y: 270, size: 60 });
    const tbl = S.table([['', '$D$', '头数 $N$', '每头 $d$'], ['GPT-2 small', '768', '12', '64'], ['Llama 2 7B', '4096', '32', '128']], { x: 1530, y: 520, size: 28, padX: 16 });
    const par = S.tex('\\purple{W_Q, W_K, W_V, W_O}:\\ 4\\times D^2', { x: 1540, y: 790, size: 38 });
    const parT = S.text('（参数核算见第 10 集）', { x: 1540, y: 860, size: 28, color: C.muted });

    S.beat('为了不多花计算量，每个头的维度更小：模型维度 D 平均分给 N 个头，每个头 d 等于 D 除以 N。', (b) => {
      b.clear();
      b.cue('模型维度').play(A.fadeIn(xBar), A.fadeIn(xL));
      b.cue('每个头 d').write(dForm);
    });

    S.beat('实际做法是：用一个大矩阵算出 D 维的 q，再切成 N 段，每段 d 维，交给一个头。k 和 v 也一样。', (b) => {
      b.play(A.create(a1, { dur: 0.5 }), A.fadeIn(wqL));
      b.cue('切成').play(A.lag(qSeg.map((r, i) => A.seq([A.fadeIn(r, { dur: 0.4 }), A.fadeIn(dL[i], { dur: 0.3 })])), { lag: 0.3 }), A.fadeIn(qL));
      b.cue('交给').play(...dn1.map((a) => A.create(a, { dur: 0.5 })), ...headBox.map((h) => A.fadeIn(h, { scale: 0.8 })));
    }, { show: 'q 的长条被切成 N 段，各自进一个头' });

    S.beat('每个头输出一个 d 维的向量。把 N 个头的输出拼起来，又回到 D 维；再乘输出矩阵 W O，把各个头的发现混合起来。', (b) => {
      b.play(...dn2.map((a) => A.create(a, { dur: 0.5 })));
      b.cue('拼起来').play(A.lag(oSeg.map((r) => A.fadeIn(r, { shift: [0, -10] })), { lag: 0.2 }), A.fadeIn(oL));
      b.cue('输出矩阵').play(A.create(a2, { dur: 0.5 }), A.fadeIn(woL), A.fadeIn(outBar), A.fadeIn(outL));
    });

    S.beat('比如 GPT-2 最小的版本：D 是 768，有 12 个头，每头 64 维。Llama 2 的 70 亿参数版：D 是 4096，32 个头，每头 128 维。', (b) => {
      b.fadeIn(tbl);
      b.cue('GPT-2').circumscribe(tbl.rowBox(1), { scene: S.scene, dur: 1.4 });
      b.cue('Llama 2').circumscribe(tbl.rowBox(2), { scene: S.scene, dur: 1.4 });
    });

    S.beat('参数方面，W Q、W K、W V、W O 都是 D 乘 D 的矩阵，一共四倍的 D 平方。第十集我们会把整个模型的参数都数一遍。', (b) => {
      b.write(par);
      b.fadeIn(parT);
    });
  },
};

const SDPA = `def attention(q, k, v, mask):
    d = q.shape[-1]
    scores = q @ k.transpose(-2, -1) / math.sqrt(d)
    scores = scores.masked_fill(~mask, float('-inf'))
    weights = torch.softmax(scores, dim=-1)
    return weights @ v`;
const FWD = `B, T, D = x.shape
qkv = self.qkv_proj(self.norm(x))      # (B, T, 3D)
qkv = qkv.reshape(B, T, 3, N, d)       # 3D 拆成 3 × N × d
q, k, v = qkv.unbind(dim=2)            # 各 (B, T, N, d)
q, k, v = (t.transpose(1, 2) for t in (q, k, v))  # (B, N, T, d)
mask = torch.tril(torch.ones(T, T)).bool()
out = attention(q, k, v, mask)         # (B, N, T, d)
out = out.transpose(1, 2).reshape(B, T, D)
return x + self.out_proj(out)          # 残差`;

/** Code block on a back panel, plus a movable line highlight. */
function codePanel(S, src, { x, y, size }) {
  const code = S.code(src, { x, y, size, bg: 'transparent' });
  const n = src.split('\n').length;
  const pad = 0.8 * size;
  const lineH = (code.h - 2 * pad) / n;
  const top = y - code.h / 2 + pad;
  const panel = S.rect({ x, y, w: code.w + 10, h: code.h + 10, rx: 14, fill: '#F1EEE6', stroke: 'none', sw: 0, layer: 'back' });
  const hl = S.rect({ x, y: top + lineH / 2, w: code.w - 10, h: lineH, rx: 8, fill: S.C.orangeL, stroke: S.C.orange, sw: 2, layer: 'back' });
  const lineY = (i0, i1 = i0) => ({ y: top + ((i0 + i1 + 1) / 2) * lineH, h: (i1 - i0 + 1) * lineH });
  return { code, panel, hl, lineY };
}

export const codeScene = {
  id: 'code',
  title: '代码骨架',
  build(S) {
    const { C, A } = S;
    const a = codePanel(S, SDPA, { x: 960, y: 470, size: 32 });
    const go = (b, i0, i1, o = {}) => b.play(A.to(a.hl, a.lineY(i0, i1), { dur: 0.5 }), o);
    const noteA = S.text('', { x: 960, y: 800, size: 34, color: C.ink2 });

    S.beat('把这些写成代码，核心只有几行。', (b) => {
      b.play(A.fadeIn(a.panel), A.write(a.code, { dur: 1.6 }));
    }, { show: 'PyTorch 风格的缩放点积注意力函数' });

    S.beat('第一行取出每个头的维度 d。scores 等于 q 乘以 k 的转置，再除以根号 d。这里 transpose 负二、负一，就是交换最后两维，也就是转置。', (b) => {
      b.play(A.set(a.hl, a.lineY(1)), A.fadeIn(a.hl, { dur: 0.3 }));
      b.cue('scores').to(a.hl, a.lineY(2), { dur: 0.5 });
      b.cue('transpose').play(A.setText(noteA, '`k.transpose(-2, -1)` = $K^{\\top}$'), A.fadeIn(noteA));
    });

    S.beat('masked fill 这一行，把不允许看的位置填成负无穷。这里约定 mask 为真表示“可以看”，所以要先用波浪号取反。', (b) => {
      go(b, 3);
      b.play(A.fadeOut(noteA, { dur: 0.3 }));
      b.cue('波浪号').play(A.setText(noteA, '`~mask`：把“可以看”翻成“不许看”'), A.fadeIn(noteA));
    });

    S.beat('最后，沿着最后一维，也就是每一行，做 softmax，再乘以 v。', (b) => {
      b.play(A.fadeOut(noteA, { dur: 0.3 }));
      go(b, 4, 5);
    });

    const f = codePanel(S, FWD, { x: 800, y: 480, size: 28 });
    const tril = S.matrix({ x: 1640, y: 480, rows: 4, cols: 4, values: [0, 1, 2, 3].map((i) => [0, 1, 2, 3].map((j) => (j <= i ? 1 : 0))), cell: 56, gap: 5, size: 24, fmt: (v) => (v ? 'T' : 'F'), colorFn: (v) => (v ? C.orangeL : C.greyL), bracket: true });
    const trilT = S.text('`torch.tril`：下三角为 True', { x: 1640, y: 300, size: 28, color: C.ink2 });
    const fGo = (b, i0, i1) => b.play(A.to(f.hl, f.lineY(i0, i1), { dur: 0.5 }));

    S.beat('多头的部分，主要是在摆弄形状。x 的形状是 B 乘 T 乘 D：一批 B 句话，每句 T 个 token，每个 token 是 D 维。', (b) => {
      b.clear();
      b.play(A.fadeIn(f.panel), A.fadeIn(f.code));
      b.play(A.set(f.hl, f.lineY(0)), A.fadeIn(f.hl, { dur: 0.3 }));
    }, { show: '多头注意力的前向代码，右边注释写着每一步的形状' });

    S.beat('一个大的线性层，一次算出 q、k、v 三份，所以最后一维变成三倍的 D。', (b) => fGo(b, 1));

    S.beat('reshape 把这三倍的 D 拆成三份、每份 N 个头、每头 d 维；unbind 再把 q、k、v 三份分开。', (b) => {
      fGo(b, 2);
      b.cue('unbind').to(f.hl, f.lineY(3), { dur: 0.5 });
    });

    S.beat('transpose 把“头”这一维挪到“长度”前面，变成 B、N、T、d。这样每个头就像独立的一批数据，可以一起算注意力。', (b) => fGo(b, 4));

    S.beat('遮罩用 torch 的 tril 函数生成：一个下三角全是真的矩阵，正好对应“只能看自己和前面”。', (b) => {
      fGo(b, 5);
      b.play(A.fadeIn(trilT), A.fadeIn(tril));
    });

    S.beat('调用刚才的函数算完以后，再 transpose、reshape 回 B、T、D，经过输出投影，最后加回残差。', (b) => {
      fGo(b, 6);
      b.cue('再 transpose').to(f.hl, f.lineY(7, 8), { dur: 0.5 });
    });
  },
};
