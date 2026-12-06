// ep07 part 1: 动机（同词异义、注意力是唯一的交流通道）→ 加权平均与 q/k/v 的直觉 → 算出 q/k/v
import { TOK, X, WQ, WK, WV, Q, K, V, vec, tintMatrix, chip } from './helpers.js';

export const hookScene = {
  id: 'hook',
  title: '同一个词，不同的意思',
  build(S) {
    const { C, A } = S;
    const sA = S.tokens(['他', '咬了', '一口', '苹果'], { x: 430, y: 230, size: 40, colors: [C.blue, C.blue, C.blue, C.blue] });
    const sB = S.tokens(['他的', '新手机', '是', '苹果'], { x: 430, y: 360, size: 40, colors: [C.blue, C.blue, C.blue, C.blue] });
    const ctxA = sA.chips[1];
    const ctxB = sB.chips[1];
    const embVals = [0.3, -1.2, 0.8, 0.5];
    const vA = vec(S, embVals, { x: 900, y: 230, color: C.blue, cell: 50, size: 22, fmt: (v) => v.toFixed(1).replace('-', '−') });
    const vB = vec(S, embVals, { x: 900, y: 360, color: C.blue, cell: 50, size: 22, fmt: (v) => v.toFixed(1).replace('-', '−') });
    const aA = S.arrow({ x1: 660, y1: 230, x2: 760, y2: 230, stroke: C.ink2, sw: 3, head: 14 });
    const aB = S.arrow({ x1: 660, y1: 360, x2: 760, y2: 360, stroke: C.ink2, sw: 3, head: 14 });
    const same = S.text('查表得到的向量：{bg-blue:一模一样}', { x: 900, y: 460, size: 30, color: C.ink2 });

    // semantic plane (illustrative)
    const panel = S.rect({ x: 1490, y: 440, w: 620, h: 600, rx: 20, fill: '#FFFFFF', stroke: C.faint, sw: 2 });
    const fruitLab = S.text('水果', { x: 1300, y: 180, size: 32, color: C.green, weight: 600 });
    const techLab = S.text('科技公司', { x: 1690, y: 715, size: 32, color: C.purple, weight: 600 });
    const word = (t, x, y, col) => S.group([S.dot({ x, y, r: 9, fill: col }), S.text(t, { x: x + 16, y, size: 28, anchor: 'left', color: C.ink2 })]);
    const fruits = [['香蕉', 1230, 245], ['橙子', 1350, 215], ['葡萄', 1225, 320]].map(([t, x, y]) => word(t, x, y, C.green));
    const techs = [['华为', 1650, 540], ['微软', 1700, 610], ['谷歌', 1620, 670]].map(([t, x, y]) => word(t, x, y, C.purple));
    const apple0 = S.dot({ x: 1490, y: 450, r: 14, fill: C.blue });
    const appleL = S.text('苹果', { x: 1490, y: 490, size: 30, color: C.blue, weight: 600 });
    const appleA = S.dot({ x: 1490, y: 450, r: 14, fill: C.orange });
    const appleB = S.dot({ x: 1490, y: 450, r: 14, fill: C.orange });
    const tagA = S.text('苹果（咬了一口）', { x: 1352, y: 296, size: 26, color: C.orange, anchor: 'left' });
    const tagB = S.text('苹果（新手机）', { x: 1535, y: 652, size: 26, color: C.orange, anchor: 'right' });
    const demo = S.text('示意', { x: 1755, y: 168, size: 26, color: C.muted });
    const mvA = S.arrow({ x1: 1480, y1: 440, x2: 1345, y2: 333, stroke: C.orange, sw: 4, head: 16, dash: '8 6' });
    const mvB = S.arrow({ x1: 1500, y1: 462, x2: 1550, y2: 588, stroke: C.orange, sw: 4, head: 16, dash: '8 6' });

    S.beat('先问一个问题：同一个词，放在不同的句子里，意思一样吗？', (b) => {
      b.fadeIn(sA, { shift: [0, 20] });
      b.fadeIn(sB, { shift: [0, 20] });
    }, { show: '两句话：“他 咬了 一口 苹果”与“他的 新手机 是 苹果”' });

    S.beat('第一句的苹果，是能吃的水果；第二句的苹果，是一个手机品牌。我们一眼就能分清，因为我们会看上下文。', (b) => {
      b.cue('能吃的').play(A.to(ctxA.rect, { fill: C.orangeL, stroke: C.orange }, { dur: 0.4 }), A.indicate(ctxA, { scale: 1.15 }));
      b.cue('手机品牌').play(A.to(ctxB.rect, { fill: C.orangeL, stroke: C.orange }, { dur: 0.4 }), A.indicate(ctxB, { scale: 1.15 }));
    });

    S.beat('可是对模型来说，刚进门的时候，两个苹果是同一个 token，查表得到的是一模一样的向量。', (b) => {
      b.cue('同一个').play(A.create(aA), A.create(aB));
      b.play(A.fadeIn(vA), A.fadeIn(vB));
      b.cue('一模一样').write(same);
    });

    S.beat('把向量想象成空间里的一个点。这个点落在“水果”和“科技公司”之间，两种意思都沾一点。', (b) => {
      b.play(A.fadeIn(panel), A.fadeIn(demo));
      b.play(A.fadeIn(fruitLab), ...fruits.map((f) => A.fadeIn(f)), A.fadeIn(techLab), ...techs.map((f) => A.fadeIn(f)));
      b.cue('这个点').play(A.fadeIn(apple0, { scale: 0.3 }), A.fadeIn(appleL));
    }, { show: '右侧语义平面（示意）：水果一簇、科技公司一簇，苹果在中间' });

    S.beat('我们希望经过模型处理以后，第一句的苹果被推向水果，第二句的苹果被推向科技公司。', (b) => {
      b.play(A.fadeOut(appleL, { dur: 0.3 }), A.add(appleA), A.add(appleB));
      b.cue('第一句').play(A.create(mvA, { dur: 0.6 }), A.moveTo(appleA, { x: 1332, y: 322, dur: 1.2 }));
      b.with(A.fadeIn(tagA));
      b.cue('第二句').play(A.create(mvB, { dur: 0.6 }), A.moveTo(appleB, { x: 1560, y: 600, dur: 1.2 }));
      b.with(A.fadeIn(tagB));
    });

    S.beat('要做到这一点，苹果就得去看句子里的其他词，把有用的信息拿过来：看到“咬了”，就知道是水果。', (b) => {
      const arcA = S.arrow({ x1: ctxA.boxAt(0).cx, y1: 196, x2: sA.chips[3].boxAt(0).cx, y2: 196, bend: -0.3, stroke: C.orange, sw: 4, head: 16 });
      const arcB = S.arrow({ x1: ctxB.boxAt(0).cx, y1: 394, x2: sB.chips[3].boxAt(0).cx, y2: 394, bend: 0.3, stroke: C.orange, sw: 4, head: 16 });
      b.cue('看句子').play(A.create(arcA), A.create(arcB));
      b.cue('看到').indicate(ctxA, { scale: 1.15 });
    });

    // one transformer layer: per-token FFN vs. shared attention band
    const XS = [560, 820, 1080, 1340];
    const toks = S.tokens(['他', '咬了', '一口', '苹果'], { x: 950, y: 820, size: 36, colors: [C.blue, C.blue, C.blue, C.blue] });
    toks.chips.forEach((c, i) => S.placeCenter(c, XS[i], 820));
    const attn = S.box('注意力：词与词之间交换信息', { x: 950, y: 610, w: 1000, h: 110, fill: C.orangeL, stroke: C.orange, size: 36, weight: 600 });
    const ffns = XS.map((x) => S.box('前馈网络', { x, y: 380, w: 200, h: 96, fill: C.purpleL, stroke: C.purple, size: 30 }));
    const up1 = XS.map((x) => S.arrow({ x1: x, y1: 785, x2: x, y2: 670, stroke: C.ink2, sw: 3, head: 14 }));
    const up2 = XS.map((x) => S.arrow({ x1: x, y1: 552, x2: x, y2: 432, stroke: C.ink2, sw: 3, head: 14 }));
    const up3 = XS.map((x) => S.arrow({ x1: x, y1: 328, x2: x, y2: 230, stroke: C.ink2, sw: 3, head: 14 }));
    const layerT = S.text('Transformer 的一层（第 6 集）', { x: 950, y: 180, size: 34, color: C.ink2 });
    const solo = S.text('各算各的\n互不来往', { x: 1590, y: 380, size: 30, color: C.purple });
    const only = S.text('唯一的\n“交流通道”', { x: 1590, y: 610, size: 30, color: C.orange, weight: 600 });

    S.beat('上一集我们看过，Transformer 的每一层有两块：注意力和前馈网络。前馈网络对每个 token 单独加工，词和词之间互不来往。', (b) => {
      b.clear();
      b.play(A.fadeIn(toks), A.fadeIn(layerT));
      b.play(...up1.map((a) => A.create(a)), A.fadeIn(attn));
      b.play(...up2.map((a) => A.create(a)), ...ffns.map((f) => A.fadeIn(f)), ...up3.map((a) => A.create(a)));
      b.cue('前馈网络对').play(...ffns.map((f) => A.indicate(f, { scale: 1.08 })), A.fadeIn(solo));
    }, { show: '一层的示意：每个 token 一个独立的前馈网络框；中间横跨所有 token 的橙色“注意力”带' });

    S.beat('所以，词与词之间交换信息的唯一地方，就是注意力。这一集，我们把它一步一步拆开，亲手算一遍。', (b) => {
      b.cue('唯一').play(A.circumscribe(attn, { color: C.orange, dur: 1.6 }), A.fadeIn(only));
    });
  },
};

export const ideaScene = {
  id: 'idea',
  title: '加权平均，以及 q、k、v',
  build(S) {
    const { C, A } = S;
    const XS = [560, 820, 1080, 1340];
    const words = ['他', '咬了', '一口', '苹果'];
    const chips = words.map((w, i) => S.box(w, { x: XS[i], y: 230, size: 40, fill: C.blueL, stroke: C.blue, padX: 18, padY: 8 }));
    const bars = S.bars({ x0: 430, y0: 640, w: 1040, h: 300, values: [0.25, 0.25, 0.25, 0.25], labels: ['', '', '', ''], colors: [C.orange, C.orange, C.orange, C.orange], valueSize: 30, max: 0.7 });
    const avg = S.text('苹果的新信息 = $\\tfrac14$他 + $\\tfrac14$咬了 + $\\tfrac14$一口 + $\\tfrac14$苹果', { x: 950, y: 760, size: 38 });
    const wavg = S.text('苹果的新信息 = 0.1·他 + {orange:0.6·咬了} + 0.2·一口 + 0.1·苹果', { x: 950, y: 760, size: 38 });
    const tagAvg = S.text('平均：人人一样重', { x: 1650, y: 400, size: 32, color: C.muted });
    const tagW = S.text('加权平均：\n有关的词权重大', { x: 1650, y: 400, size: 32, color: C.orange });

    S.beat('怎么把信息拿过来？先试一个最朴素的办法：把这几个词的向量取个平均，当作苹果的新信息。', (b) => {
      b.play(...chips.map((c) => A.fadeIn(c, { shift: [0, 16] })));
      b.cue('取个平均').play(A.fadeIn(bars), A.fadeIn(tagAvg));
      b.write(avg);
    }, { show: '四个词下面四根一样高的柱子（各 25%）' });

    S.beat('可这样一来，每个词的分量都一样，“他”和“咬了”同样重要。这显然不对。', (b) => {
      b.cue('“他”').indicate(chips[0], { scale: 1.15 });
      b.cue('“咬了”').indicate(chips[1], { scale: 1.15 });
    });

    S.beat('我们要的是加权平均：有关的词权重大，无关的词权重小。比如在这里，“咬了”最重要。', (b) => {
      b.play(A.to(bars, { values: [0.1, 0.6, 0.2, 0.1] }, { dur: 1.4 }), A.transformTo(tagAvg, tagW, { dur: 0.8 }));
      b.play(A.transformTo(avg, wavg, { dur: 0.8 }));
      b.cue('最重要').play(A.to(chips[1].rect, { fill: C.orangeL, stroke: C.orange }, { dur: 0.4 }), A.indicate(chips[1], { scale: 1.15 }));
    }, { show: '柱子变成 10% / 60% / 20% / 10%' });

    const q1 = S.text('① 权重从哪儿来？', { x: 660, y: 420, size: 48, weight: 600, anchor: 'left' });
    const q2 = S.text('② 每个词该交出什么信息？', { x: 660, y: 540, size: 48, weight: 600, anchor: 'left' });
    S.beat('问题就变成了两个：权重从哪儿来？每个词又该交出什么信息？', (b) => {
      b.clear();
      b.cue('权重').write(q1);
      b.cue('每个词').write(q2);
    }, { hold: 0.6 });

    const card = (x, color, title, desc, analog) => {
      const bg = S.rect({ x, y: 480, w: 500, h: 330, rx: 22, fill: S.util.mixColor(color, '#ffffff', 0.85), stroke: color, sw: 3 });
      const t = S.text(title, { x, y: 380, size: 42, weight: 700, color });
      const d = S.text(desc, { x, y: 500, size: 36, color: C.ink, lh: 1.5 });
      const an = S.text(analog, { x, y: 710, size: 32, color: C.ink2 });
      return { box: S.group([bg, t, d]), an };
    };
    const cards = [
      card(400, C.pink, '查询 query  $q$', '我在找什么？', '你心里的问题'),
      card(960, C.yellow, '键 key  $k$', '我身上有什么，\n能被怎样找到？', '书脊上的标签'),
      card(1520, C.green, '值 value  $v$', '如果你关注我，\n我交给你什么？', '书里的内容'),
    ];
    const rule = S.text('{pink:问题}和{yellow:标签}越匹配 → 权重越大 → 读走越多{green:内容}', { x: 960, y: 840, size: 38 });

    S.beat('注意力的回答是：让每个 token 都准备三个向量，分别叫查询、键和值。', (b) => {
      b.clear();
      b.play(A.lag(cards.map((c) => A.fadeIn(c.box, { shift: [0, 30] })), { lag: 0.35 }));
    }, { show: '三张卡片：查询 q（粉）、键 k（黄）、值 v（绿）' });

    S.beat('这很像在图书馆找书：你心里的问题是查询，书脊上的标签是键，书里的内容是值。', (b) => {
      b.cue('你心里').fadeIn(cards[0].an, { shift: [0, 12] });
      b.cue('书脊').fadeIn(cards[1].an, { shift: [0, 12] });
      b.cue('书里').fadeIn(cards[2].an, { shift: [0, 12] });
    });

    S.beat('问题和标签越匹配，你就从那本书里读走越多的内容。', (b) => {
      b.write(rule, { dur: 1.6 });
    });

    const XS2 = [420, 780, 1140, 1500];
    const small = TOK.map((t, i) => S.box(t, { x: XS2[i], y: 230, size: 44, fill: C.blueL, stroke: C.blue, padX: 20, padY: 8 }));
    const bq = S.box('$q$：前面有形容我的词吗？', { x: 1440, y: 430, size: 32, fill: C.pinkL, stroke: C.pink, padX: 20, padY: 12 });
    const bk = S.box('$k$：我是一个形容词', { x: 640, y: 430, size: 32, fill: C.yellowL, stroke: C.yellow, padX: 20, padY: 12 });
    const bv = S.box('$v$：毛茸茸、软乎乎', { x: 640, y: 560, size: 32, fill: C.greenL, stroke: C.green, padX: 20, padY: 12 });
    const lq = S.line({ x1: 1500, y1: 270, x2: 1470, y2: 392, stroke: C.pink, sw: 3 });
    const lk = S.line({ x1: 780, y1: 270, x2: 700, y2: 392, stroke: C.yellow, sw: 3 });
    const match = S.arrow({ x1: 1180, y1: 430, x2: 870, y2: 430, stroke: C.orange, sw: 5, head: 20 });
    const matchT = S.text('匹配！', { x: 1025, y: 390, size: 32, color: C.orange, weight: 600 });
    const carry = S.arrow({ x1: 800, y1: 575, x2: 1420, y2: 478, bend: 0.12, stroke: C.green, sw: 4, head: 18, dash: '10 8' });
    const demo = S.text('示意：真实模型里，q、k、v 的含义是训练中自己学出来的，远没有这么整齐', { x: 960, y: 820, size: 30, color: C.muted });

    S.beat('为了方便手算，我们换一个更短的句子：一只、毛茸茸、的、猫。', (b) => {
      b.clear();
      b.play(A.lag(small.map((c) => A.fadeIn(c, { shift: [0, 16] })), { lag: 0.3 }));
    });

    S.beat('比如，“猫”的查询可能在问：前面有形容我的词吗？而“毛茸茸”的键回答：我就是一个形容词。', (b) => {
      b.cue('查询').play(A.create(lq, { dur: 0.4 }), A.fadeIn(bq, { shift: [0, -14] }));
      b.cue('键回答').play(A.create(lk, { dur: 0.4 }), A.fadeIn(bk, { shift: [0, -14] }));
      b.play(A.create(match, { dur: 0.6 }), A.fadeIn(matchT));
    }, { show: '猫的 q 气泡指向毛茸茸的 k 气泡：匹配' });

    S.beat('于是猫会重点关注毛茸茸，把它的值，也就是“毛茸茸、软乎乎”这层意思，拿到自己身上。', (b) => {
      b.cue('它的值').fadeIn(bv, { shift: [0, -14] });
      b.create(carry, { dur: 1 });
    });

    S.beat('当然，这只是帮助理解的比喻。真实模型里，q、k、v 各代表什么，是训练中自己学出来的，远没有这么整齐。', (b) => {
      b.write(demo);
    });
  },
};

export const qkvScene = {
  id: 'qkv',
  title: '算出 q、k、v',
  build(S) {
    const { C, A } = S;
    const XS = [300, 480, 660, 840];
    const chips = TOK.map((t, i) => S.box(t, { x: XS[i], y: 250, size: 34, fill: C.blueL, stroke: C.blue, padX: 14, padY: 6 }));
    const xs = X.map((x, i) => vec(S, x, { x: XS[i], y: 480, color: C.blue, cell: 52, size: 26, vertical: true }));
    const xLab = S.text('每个 token 的向量 $x$（这里只有 4 维）', { x: 570, y: 660, size: 30, color: C.blue });

    // stacked projection: [W_Q; W_K; W_V] · x_猫 = [q; k; v]
    const MX = 1180;
    const wq = tintMatrix(S, WQ, { x: MX, y: 300, color: C.purple, cell: 56 });
    const wk = tintMatrix(S, WK, { x: MX, y: 470, color: C.purple, cell: 56 });
    const wv = tintMatrix(S, WV, { x: MX, y: 640, color: C.purple, cell: 56 });
    const wLabs = [['W_Q', 300], ['W_K', 470], ['W_V', 640]].map(([n, y]) => S.tex(`\\purple{${n}}`, { x: 990, y, size: 40 }));
    const times = S.tex('\\times', { x: 1345, y: 470, size: 44 });
    const xc = vec(S, X[3], { x: 1420, y: 470, color: C.blue, cell: 56, size: 26, vertical: true });
    const xcLab = S.text('$x_{\\text{猫}}$', { x: 1420, y: 300, size: 34, color: C.blue });
    const eq = S.tex('=', { x: 1500, y: 470, size: 44 });
    const outs = [[Q[3], C.pink, 300, 'q'], [K[3], C.yellow, 470, 'k'], [V[3], C.green, 640, 'v']].map(([v, col, y]) => vec(S, v, { x: 1580, y, color: col, cell: 56, size: 26, vertical: true, show: false }));
    const oLabs = [['q', C.pink, 300], ['k', C.yellow, 470], ['v', C.green, 640]].map(([n, col, y]) => S.text(`$${n}_{\\text{猫}}$`, { x: 1680, y, size: 36, color: col }));
    const qCells = outs[0].cells.map((r) => r[0]);
    outs[0].set({ opacity: 1 });
    qCells.forEach((c) => c.set({ opacity: 0 }));
    outs[0].children.slice(-2).forEach((c) => c.set({ opacity: 0 }));
    const calc1 = S.text('$1\\times1 + (-1)\\times1 + 1\\times1 + (-1)\\times(-1) = \\pink{2}$', { x: 1300, y: 800, size: 36 });
    const calc2 = S.text('$1\\times1 + 1\\times1 + (-1)\\times1 + 0\\times(-1) = \\pink{1}$', { x: 1300, y: 800, size: 36 });

    S.beat('q、k、v 从哪儿来？很简单：每个 token 的向量 x，分别乘以三个矩阵。', (b) => {
      b.play(A.lag(chips.map((c) => A.fadeIn(c)), { lag: 0.2 }));
      b.play(...xs.map((v) => A.fadeIn(v, { shift: [0, 16] })), A.fadeIn(xLab));
    }, { show: '左：四个 token 和各自的 4 维向量 x（蓝）' });

    S.beat('这三个矩阵叫 W Q、W K、W V，是模型的参数，靠训练学出来；而且所有 token 共用同一套。', (b) => {
      b.play(A.fadeIn(wq), A.fadeIn(wk), A.fadeIn(wv), ...wLabs.map((l) => A.fadeIn(l)));
      b.cue('所有 token').play(...xs.map((v) => A.indicate(v, { scale: 1.06 })));
    }, { show: '右：三个 2×4 的紫色参数矩阵叠在一起' });

    S.beat('我们用小数字算一遍。这里 x 是四维，q、k、v 只取两维。以“猫”为例，把它的 x 拿过来。', (b) => {
      b.cue('以“猫”').play(A.indicate(chips[3], { scale: 1.15 }));
      const ghost = vec(S, X[3], { x: XS[3], y: 480, color: C.blue, cell: 52, size: 26, vertical: true });
      b.play(A.add(ghost), A.transformTo(ghost, xc, { dur: 1 }), A.fadeIn(xcLab), A.fadeIn(times), A.fadeIn(eq));
      b.play(A.to(wk, { opacity: 0.25 }, { dur: 0.4 }), A.to(wv, { opacity: 0.25 }, { dur: 0.4 }), A.to(wLabs[1], { opacity: 0.25 }, { dur: 0.4 }), A.to(wLabs[2], { opacity: 0.25 }, { dur: 0.4 }));
    });

    const row1 = wq.rangeBox(0, 0, 0, 3);
    const row2 = wq.rangeBox(1, 0, 1, 3);
    const xBox = xc.rangeBox(0, 0, 3, 0);
    S.beat('W Q 的第一行和 x 对应位置相乘，再加起来，得到二。这就是 q 的第一个数。', (b) => {
      b.play(A.circumscribe(row1, { scene: S.scene, color: C.purple, dur: 1.8 }), A.circumscribe(xBox, { scene: S.scene, color: C.blue, dur: 1.8 }), A.write(calc1, { dur: 1.6 }));
      b.cue('得到二').play(A.fadeIn(qCells[0], { scale: 0.5 }), A.fadeIn(oLabs[0]), ...outs[0].children.slice(-2).map((c) => A.fadeIn(c)));
    }, { show: '1×1 + (−1)×1 + 1×1 + (−1)×(−1) = 2' });

    S.beat('第二行同样算，得到一。所以猫的查询向量 q，就是二、一。', (b) => {
      b.play(A.fadeOut(calc1, { dur: 0.3 }), A.circumscribe(row2, { scene: S.scene, color: C.purple, dur: 1.8 }), A.circumscribe(xBox, { scene: S.scene, color: C.blue, dur: 1.8 }), A.write(calc2, { dur: 1.4 }));
      b.cue('得到一').fadeIn(qCells[1], { scale: 0.5 });
      b.cue('二、一').indicate(outs[0], { scale: 1.12 });
    });

    S.beat('用 W K 和 W V 去乘同一个 x，就得到猫的键 k，等于一、一；值 v，等于零、二。', (b) => {
      b.play(A.fadeOut(calc2, { dur: 0.3 }), A.to(wk, { opacity: 1 }, { dur: 0.4 }), A.to(wLabs[1], { opacity: 1 }, { dur: 0.4 }));
      b.play(A.fadeIn(outs[1], { scale: 0.6 }), A.fadeIn(oLabs[1]));
      b.cue('值 v').play(A.to(wv, { opacity: 1 }, { dur: 0.4 }), A.to(wLabs[2], { opacity: 1 }, { dur: 0.4 }));
      b.play(A.fadeIn(outs[2], { scale: 0.6 }), A.fadeIn(oLabs[2]));
    });

    // the full table
    const ROWS = [400, 505, 610, 715];
    const tChips = TOK.map((t, i) => chip(S, t, { x: 640, y: ROWS[i], color: C.blue, size: 34, anchor: 'right' }));
    const cols = [[Q, C.pink, 820], [K, C.yellow, 1080], [V, C.green, 1340]];
    const tv = cols.map(([M, col, x]) => M.map((v, i) => vec(S, v, { x, y: ROWS[i], color: col, cell: 64, size: 30 })));
    const heads = [['查询 $q$', C.pink, 820], ['键 $k$', C.yellow, 1080], ['值 $v$', C.green, 1340]].map(([t, col, x]) => S.text(t, { x, y: 300, size: 36, color: col, weight: 600 }));
    const demo = S.text('（示意数字）', { x: 1620, y: 300, size: 28, color: C.muted });

    S.beat('对每个 token 都做同样的事，就得到这张表：每个词都有自己的 q、k、v。', (b) => {
      b.clear();
      b.play(...tChips.map((c) => A.fadeIn(c)), ...heads.map((h) => A.fadeIn(h)), A.fadeIn(demo));
      b.play(A.lag(tv.flat().map((v) => A.fadeIn(v, { shift: [0, 10] })), { lag: 0.08, dur: 2 }));
    }, { show: '表：四个 token 的 q（粉）、k（黄）、v（绿）' });

    const asym = S.text('猫的 $q$ · 毛茸茸的 $k$ = {orange:4}    毛茸茸的 $q$ · 猫的 $k$ = 1', { x: 960, y: 840, size: 34 });
    S.beat('为什么不直接拿 x 和 x 比，而要分出 q 和 k？因为“我在找什么”和“我是什么”是两回事。', (b) => {
      b.cue('“我在找什么”').play(...tv[0].map((v) => A.indicate(v, { scale: 1.08 })));
      b.cue('“我是什么”').play(...tv[1].map((v) => A.indicate(v, { scale: 1.08 })));
    });

    S.beat('猫要找毛茸茸，可毛茸茸并不需要找猫。分开以后，这两个方向的匹配程度就可以不一样。', (b) => {
      b.play(A.circumscribe(tv[0][3], { color: C.pink, dur: 1.4 }), A.circumscribe(tv[1][1], { color: C.yellow, dur: 1.4 }));
      b.cue('分开以后').write(asym, { dur: 1.6 });
    });
  },
};

