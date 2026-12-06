// ep07 part 5: 代价 O(T²) → 滑动窗口 / 稀疏 / 局部-全局交替 → MQA 与 GQA → 小结
import { TOK } from './helpers.js';

/** n×n grid of small cells; on(i, j) decides the highlighted ones. */
function patGrid(S, n, { x, y, cell, gap = 3, on = (i, j) => j <= i, onColor, offColor }) {
  const vals = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (on(i, j) ? 1 : 0)));
  return S.matrix({ x, y, rows: n, cols: n, values: vals, cell, gap, numbers: false, bracket: false, colorFn: (v) => (v ? onColor : offColor) });
}

const fmtBig = (v) => Math.round(v).toLocaleString('en-US');

export const costScene = {
  id: 'cost',
  title: '代价：O(T²)',
  build(S) {
    const { C, A } = S;
    const on = C.orangeL;
    const g4 = patGrid(S, 4, { x: 330, y: 520, cell: 26, on: () => true, onColor: on, offColor: on });
    const g8 = patGrid(S, 8, { x: 720, y: 520, cell: 26, on: () => true, onColor: on, offColor: on });
    const g16 = patGrid(S, 16, { x: 1330, y: 520, cell: 26, on: () => true, onColor: on, offColor: on });
    const labs = [[330, 'T = 4', '16 格'], [720, 'T = 8', '64 格'], [1330, 'T = 16', '256 格']].map(([x, t, n], k) => S.text(`**${t}**　{orange:${n}}`, { x, y: k === 2 ? 820 : 700, size: 34 }));

    S.beat('注意力很强大，但它有一个代价：分数表是 T 乘 T 的，每个词都要和每个词比一比。', (b) => {
      b.play(A.fadeIn(g4), A.fadeIn(labs[0]));
    }, { show: '4×4 的小方阵' });

    S.beat('句子长度翻一倍，格子数就翻四倍；再翻一倍，又是四倍。', (b) => {
      b.play(A.fadeIn(g8, { scale: 0.6 }), A.fadeIn(labs[1]));
      b.cue('再翻一倍').play(A.fadeIn(g16, { scale: 0.6 }), A.fadeIn(labs[2]));
    }, { show: '4×4 → 8×8 → 16×16' });

    const ax = S.axes({ x0: 260, y0: 820, w: 760, h: 500, xr: [0, 10], yr: [0, 100], xLabel: '长度 $T$', yLabel: '计算量', labelSize: 32 });
    const lin = ax.plot((t) => 3 * t, { stroke: C.blue, sw: 5 });
    const quad = ax.plot((t) => t * t, { stroke: C.red, sw: 6 });
    const linL = S.text('其他部分：$O(T)$', { x: 1040, y: ax.toY(30), size: 34, color: C.blue, anchor: 'left' });
    const quadL = S.text('注意力分数表：$O(T^2)$', { x: 860, y: 270, size: 34, color: C.red, anchor: 'left' });
    const note = S.text('（曲线只示意增长的快慢）', { x: 640, y: 890, size: 26, color: C.muted });

    S.beat('用大 O 记号来写，就是 O 括号 T 的平方：计算量和存储都随长度的平方增长。而前馈网络这些部分，只随 T 线性增长。', (b) => {
      b.clear();
      b.create(ax, { dur: 0.8 });
      b.cue('平方').play(A.create(quad, { dur: 1.2 }), A.fadeIn(quadL));
      b.cue('前馈网络').play(A.create(lin, { dur: 1 }), A.fadeIn(linL), A.fadeIn(note));
    }, { show: '红色抛物线 O(T²)，蓝色直线 O(T)' });

    const n1 = S.text('0', { x: 1590, y: 460, size: 64, weight: 700, color: C.orange });
    const n1L = S.text('$T = 8192$：一个头、一层', { x: 1590, y: 380, size: 32, color: C.ink2 });
    const n2 = S.text('0', { x: 1590, y: 700, size: 64, weight: 700, color: C.red });
    const n2L = S.text('$T = 128{,}000$', { x: 1590, y: 620, size: 32, color: C.ink2 });
    const n2N = S.text('格（还要乘头数 × 层数）', { x: 1590, y: 780, size: 30, color: C.muted });

    S.beat('具体有多大？上下文是八千一百九十二个 token 时，一个头、一层的分数表，就有六千七百多万个格子。', (b) => {
      b.play(A.fadeIn(n1L), A.add(n1));
      b.cue('六千七百').countTo(n1, 8192 * 8192, { fmt: fmtBig, dur: 1.6 });
    });

    S.beat('到了十二万八千个 token，就是一百六十多亿个格子，而且还要再乘上头数和层数。', (b) => {
      b.play(A.fadeIn(n2L), A.add(n2));
      b.cue('一百六十多亿').countTo(n2, 128000 * 128000, { fmt: fmtBig, dur: 1.6 });
      b.cue('还要').fadeIn(n2N);
    });

    const fa = S.text('第 14 集 · FlashAttention：不必把整张表存进显存，但计算量仍是平方级', { x: 960, y: 890, size: 30, color: C.purple });
    S.beat('所以长上下文非常昂贵。第十四集的 FlashAttention，可以不把整张表存进显存，但计算量仍然是平方级的。', (b) => {
      b.play(A.fadeOut(note, { dur: 0.3 }));
      b.cue('FlashAttention').write(fa);
    });
  },
};

const N8 = 8;
const PX = [380, 960, 1540];

export const windowScene = {
  id: 'window',
  title: '滑动窗口与稀疏注意力',
  build(S) {
    const { C, A } = S;
    const off = C.greyL;
    const mk = (x, on, col) => patGrid(S, N8, { x, y: 470, cell: 34, gap: 4, on, onColor: col, offColor: off });
    const full = mk(PX[0], (i, j) => j <= i, S.util.mixColor(C.orange, '#ffffff', 0.4));
    const win = mk(PX[1], (i, j) => j <= i && i - j < 3, C.orange);
    const sparse = mk(PX[2], (i, j) => j <= i && ((i - j) % 3 === 0 || i - j === 1), C.pink);
    const caps = [
      ['完整因果注意力', '$O(T^2)$'],
      ['滑动窗口 $W = 3$', '$O(T\\cdot W)$'],
      ['跨步稀疏（示意）', '只算一部分位置'],
    ].map(([t, s], k) => [S.text(t, { x: PX[k], y: 240, size: 34, weight: 600 }), S.text(s, { x: PX[k], y: 700, size: 34, color: C.ink2 })]);
    const drop = S.text('生成时：掉出窗口的 $k$、$v$ 可以直接扔掉 → 缓存大小固定', { x: 960, y: 800, size: 34, color: C.teal });
    const mis = S.text('例：Mistral 7B 使用窗口 $W = 4096$ 的滑动窗口注意力', { x: 960, y: 870, size: 32, color: C.ink2 });

    S.beat('第一种思路叫滑动窗口注意力：每个词只看自己和最近的几个词，比如最近的 W 个。', (b) => {
      b.play(A.fadeIn(full), ...caps[0].map((c) => A.fadeIn(c)));
      b.cue('滑动窗口').play(A.fadeIn(win), A.fadeIn(caps[1][0]));
    }, { show: '左：完整的下三角；中：一条宽度为 3 的斜带' });

    S.beat('这样，每个词最多只比较 W 次，总计算量是 T 乘 W，只随长度线性增长。', (b) => {
      b.cue('总计算量').fadeIn(caps[1][1]);
    });

    S.beat('还有一个好处：生成的时候，掉出窗口的词，它的 k 和 v 可以直接扔掉，缓存的大小就不再随长度增长。', (b) => {
      b.cue('掉出窗口').write(drop);
    });

    S.beat('比如 Mistral 7B，用的就是窗口大小为 4096 的滑动窗口注意力。', (b) => {
      b.write(mis);
    });

    S.beat('另一种是稀疏注意力：只在挑选出来的一部分位置上计算，比如每隔几个词看一个，再加上相邻的词。', (b) => {
      b.play(A.fadeIn(sparse), ...caps[2].map((c) => A.fadeIn(c)));
    });

    // receptive field growth
    const XS = Array.from({ length: 12 }, (_, i) => 480 + i * 90);
    const LY = [800, 620, 440, 260];
    const dots = LY.map((y) => XS.map((x) => S.dot({ x, y, r: 12, fill: C.faint })));
    const layerL = LY.map((y, l) => S.text(l === 0 ? '输入' : `第 ${l} 层`, { x: 400, y, size: 30, color: C.ink2, anchor: 'right' }));
    const minAt = (L) => 11 - 2 * (3 - L); // leftmost token the top token can reach at layer L
    const lines = [];
    for (let l = 1; l <= 3; l++) {
      for (let i = minAt(l); i <= 11; i++) {
        for (let w = 0; w < 3; w++) {
          const j = i - w;
          if (j < minAt(l - 1)) continue;
          lines.push({ l, el: S.line({ x1: XS[j], y1: LY[l - 1] - 12, x2: XS[i], y2: LY[l] + 12, stroke: C.orange, sw: 3 }) });
        }
      }
    }
    const fixReach = (l) => lines.filter((o) => o.l === l).map((o) => o.el);
    const span = S.brace({ x1: XS[5] - 14, y1: 832, x2: XS[11] + 14, y2: 832, label: '视野：层层扩大（约 $L \\times W$）', size: 30 });

    S.beat('那窗口外的信息就彻底丢了吗？不完全是。看最上面这个词：它只看下一层窗口里的三个词，而那三个词，又各自看过更早的词。', (b) => {
      b.clear();
      b.play(...dots.flat().map((d) => A.fadeIn(d, { dur: 0.5 })), ...layerL.map((l) => A.fadeIn(l)));
      b.play(A.to(dots[3][11], { fill: C.orange, r: 16 }, { dur: 0.4 }));
      b.cue('三个词').play(...fixReach(3).map((e) => A.create(e, { dur: 0.6 })), ...[9, 10, 11].map((i) => A.to(dots[2][i], { fill: C.orange }, { dur: 0.4 })));
      b.cue('更早的词').play(...fixReach(2).map((e) => A.create(e, { dur: 0.6 })), ...[7, 8, 9, 10, 11].map((i) => A.to(dots[1][i], { fill: C.orange }, { dur: 0.4 })));
      b.play(...fixReach(1).map((e) => A.create(e, { dur: 0.6 })), ...[5, 6, 7, 8, 9, 10, 11].map((i) => A.to(dots[0][i], { fill: C.orange }, { dur: 0.4 })));
    }, { show: '四排小圆点：最上面一个橙点的视野一层层向下扩大' });

    S.beat('层层叠起来，视野就一层层扩大。L 层叠下来，信息最远大约能传过 L 乘 W 个词。', (b) => {
      b.fadeIn(span);
    });

    const stack = Array.from({ length: 6 }, (_, l) => {
      const loc = l % 2 === 0;
      return S.box(loc ? '局部：滑动窗口' : '全局：看全部', { x: 960, y: 820 - l * 108, w: 520, h: 84, size: 32, fill: loc ? C.orangeL : C.purpleL, stroke: loc ? C.orange : C.purple });
    });
    const stackT = S.text('局部层与全局层交替\n（如 Gemma 2）', { x: 1500, y: 550, size: 34, color: C.ink2 });
    S.beat('实践中，常把几种做法搭配起来：一些层只看局部窗口，另一些层看全局，交替排列。比如 Gemma 2，就是局部层和全局层一层隔一层。', (b) => {
      b.clear();
      b.play(A.lag(stack.map((s) => A.fadeIn(s, { shift: [0, 20] })), { lag: 0.25, dur: 2 }));
      b.cue('Gemma 2').fadeIn(stackT);
    });
  },
};

// q heads → kv heads wiring
function headsPanel(S, cx, nkv, title, sub) {
  const { C } = S;
  const QW = 42;
  const GAP = 10;
  const qx = Array.from({ length: 8 }, (_, i) => cx + (i - 3.5) * (QW + GAP));
  const qs = qx.map((x) => S.rect({ x, y: 380, w: QW, h: 56, rx: 8, fill: C.pinkL, stroke: C.pink, sw: 2.5 }));
  const g = 8 / nkv;
  const kx = Array.from({ length: nkv }, (_, k) => (qx[k * g] + qx[k * g + g - 1]) / 2);
  const kvs = kx.flatMap((x) => [S.rect({ x: x - 11, y: 620, w: 20, h: 56, rx: 5, fill: C.yellowL, stroke: C.yellow, sw: 2.5 }), S.rect({ x: x + 11, y: 620, w: 20, h: 56, rx: 5, fill: C.greenL, stroke: C.green, sw: 2.5 })]);
  const wires = qx.map((x, i) => S.line({ x1: x, y1: 410, x2: kx[Math.floor(i / g)], y2: 590, stroke: C.faint, sw: 2.5 }));
  const t = S.text(title, { x: cx, y: 250, size: 36, weight: 600 });
  const s = S.text(sub, { x: cx, y: 740, size: 30, color: C.ink2 });
  const ql = S.text('查询头', { x: cx, y: 320, size: 26, color: C.pink });
  const kl = S.text(`${nkv} 组 $k$、$v$`, { x: cx, y: 680 + 0, size: 26, color: C.ink2 });
  return S.group([...wires, ...qs, ...kvs, t, s, ql, kl]);
}

export const gqaScene = {
  id: 'gqa',
  title: 'MQA 与 GQA：给 KV cache 瘦身',
  build(S) {
    const { C, A } = S;
    // KV cache intuition
    const XS = [360, 560, 760, 960, 1160];
    const words = ['一只', '毛茸茸', '的', '猫', '在'];
    const chips = words.map((w, i) => S.box(w, { x: XS[i], y: 300, size: 32, fill: i === 4 ? C.orangeL : C.blueL, stroke: i === 4 ? C.orange : C.blue, padX: 12, padY: 6 }));
    const kv = XS.slice(0, 4).map((x) => S.group([S.rect({ x: x - 22, y: 470, w: 40, h: 90, rx: 6, fill: C.yellowL, stroke: C.yellow, sw: 2.5 }), S.rect({ x: x + 22, y: 470, w: 40, h: 90, rx: 6, fill: C.greenL, stroke: C.green, sw: 2.5 })]));
    const kvNew = S.group([S.rect({ x: XS[4] - 22, y: 470, w: 40, h: 90, rx: 6, fill: C.yellowL, stroke: C.yellow, sw: 2.5 }), S.rect({ x: XS[4] + 22, y: 470, w: 40, h: 90, rx: 6, fill: C.greenL, stroke: C.green, sw: 2.5 })]);
    const cacheBox = S.rect({ x: 660, y: 470, w: 760, h: 140, rx: 16, fill: 'none', stroke: C.teal, sw: 3, dash: '10 8' });
    const cacheL = S.text('KV cache：存下每个词的 $k$、$v$', { x: 660, y: 580, size: 32, color: C.teal });
    const qNew = S.box('$q$', { x: XS[4], y: 180, size: 34, fill: C.pinkL, stroke: C.pink, padX: 14, padY: 4 });
    const look = XS.slice(0, 4).map((x) => S.arrow({ x1: XS[4] - 20, y1: 200, x2: x, y2: 420, bend: 0.08, stroke: C.pink, sw: 2.5, head: 12 }));
    const per = S.text('每个头都要存一份，长文本时可能比模型权重还占显存', { x: 960, y: 820, size: 34, color: C.red });

    S.beat('最后一类变体，针对的是生成文字时的显存。', (b) => {
      b.play(...chips.slice(0, 4).map((c) => A.fadeIn(c)), ...kv.map((k) => A.fadeIn(k)));
    });

    S.beat('生成时，每来一个新词，它的 q 都要和前面所有词的 k、v 做注意力。为了不重复计算，算过的 k 和 v 会存起来，这叫 KV cache。', (b) => {
      b.cue('新词').play(A.fadeIn(chips[4]), A.fadeIn(qNew));
      b.cue('前面所有词').play(...look.map((a) => A.create(a, { dur: 0.7 })));
      b.cue('存起来').play(A.fadeIn(kvNew, { shift: [0, -20] }), A.create(cacheBox), A.fadeIn(cacheL));
    }, { show: '新词的 q 看向前面所有词缓存下来的 k、v' });

    S.beat('多头注意力里，每个头都有自己的 k 和 v。头越多、上下文越长，这份缓存就越大，长文本时甚至比模型权重本身还大。', (b) => {
      b.cue('这份缓存').write(per);
    });

    const pan = [headsPanel(S, 380, 8, '多头 MHA', '缓存 ×1'), headsPanel(S, 960, 2, '分组查询 GQA', '缓存 ×1/4'), headsPanel(S, 1540, 1, '多查询 MQA', '缓存 ×1/8')];
    S.beat('多查询注意力，简称 MQA：所有查询头共用同一组 k、v。缓存一下子缩小到 N 分之一，但模型效果可能会变差。', (b) => {
      b.clear();
      b.play(A.fadeIn(pan[0]));
      b.cue('MQA').fadeIn(pan[2]);
    }, { show: '左：8 个查询头各连一组 kv；右：8 个查询头都连到同一组 kv' });

    S.beat('分组查询注意力，简称 GQA，是一种折中：把查询头分成几组，每组共用一组 k、v。', (b) => {
      b.cue('GQA').fadeIn(pan[1]);
    });

    const ll = S.text('例：Llama 2 70B：64 个查询头，8 组 $k$、$v$ → 缓存缩小到 1/8，效果接近多头', { x: 960, y: 840, size: 32, color: C.ink2 });
    S.beat('比如 Llama 2 的 700 亿参数版：64 个查询头，只有 8 组 k、v，缓存缩小到八分之一，效果却和多头注意力很接近。', (b) => {
      b.write(ll, { dur: 2 });
    });

    const code = S.code('k = k.repeat_interleave(G, dim=1)   # G = 每组的查询头数\nv = v.repeat_interleave(G, dim=1)', { x: 960, y: 500, size: 32 });
    const wkv = S.text('参数：$\\purple{W_K}$、$\\purple{W_V}$ 从 $D\\times D$ 缩小为 $D\\times(\\text{组数}\\times d)$', { x: 960, y: 680, size: 34 });
    S.beat('实现也很简单：把每组的 k、v 复制几份，凑够查询头的个数，再按普通的多头注意力来算。W K 和 W V 也相应变小了。', (b) => {
      b.clear();
      b.write(code, { dur: 1.6 });
      b.cue('W K').write(wkv);
    });

    const nxt = S.text('KV cache 的大小怎么算、更激进的压缩（如 MLA）→ 第 12 集', { x: 960, y: 830, size: 32, color: C.teal });
    S.beat('KV cache 到底有多大、怎么算，还有更激进的压缩方法，我们在第十二集展开。', (b) => {
      b.write(nxt);
    });
  },
};

export const recapScene = {
  id: 'recap',
  title: '这一集的要点',
  build(S) {
    const { C, A } = S;
    const pts = [
      '注意力是词与词交换信息的通道：{pink:查询 q} 比对 {yellow:键 k}，取走 {green:值 v}',
      '打分 = 点积；除以 $\\sqrt d$ 稳住尺度；{red:因果遮罩}挡住未来',
      '逐行 softmax 得到{orange:权重}，再对 $v$ 加权求和：$\\softmax(QK^{\\top}/\\sqrt d + M)\\,V$',
      '多头：$N$ 个头各看各的关系，拼接后用 $W_O$ 混合',
      '代价是 $O(T^2)$；滑动窗口、稀疏、MQA / GQA 帮忙省算力和显存',
    ];
    const items = pts.map((p, i) => S.text(`${i + 1}.  ${p}`, { x: 190, y: 240 + i * 120, size: 38, anchor: 'left' }));
    const says = [
      '最后总结一下。第一，注意力是词与词交换信息的通道：每个词用查询去比对别人的键，再按匹配程度取走它们的值。',
      '第二，打分用点积；除以根号 d，让分数的尺度保持稳定；因果遮罩挡住未来。',
      '第三，每一行做 softmax 得到权重，再对值向量加权求和。整个过程就是一个公式。',
      '第四，多头注意力让好几个头各自关注不同的关系，拼接以后用 W O 混合。',
      '第五，它的代价是长度的平方。滑动窗口、稀疏注意力、MQA 和 GQA，都是为了省算力和显存。',
    ];
    items.forEach((it, i) => S.beat(says[i], (b) => b.fadeIn(it, { shift: [30, 0] })));

    const row = (y, gapText) => {
      const XS = gapText ? [330, 530, 1290, 1450] : [600, 780, 940, 1060];
      const cs = TOK.map((t, i) => S.box(t, { x: XS[i], y, size: 38, fill: C.blueL, stroke: C.blue, padX: 16, padY: 6 }));
      const mid = gapText ? S.text(gapText, { x: 960, y, size: 30, color: C.muted }) : null;
      const arc = S.arrow({ x1: XS[3], y1: y - 36, x2: XS[1], y2: y - 36, bend: Math.min(0.3, 80 / (XS[3] - XS[1])), stroke: C.orange, sw: 4, head: 16 });
      const sc = S.text('$\\pink{q_{\\text{猫}}}\\cdot\\yellow{k_{\\text{毛茸茸}}} = \\orange{4}$', { x: 1650, y, size: 36 });
      return { all: S.group([...cs, ...(mid ? [mid] : []), arc, sc]) };
    };
    const r1 = row(380, '');
    const r2 = row(620, '……（中间插进 100 个词）……');
    const q = S.text('点积只看内容，不看距离', { x: 960, y: 780, size: 44, weight: 600, color: C.red });
    const nx = S.text('下一集：旋转位置编码 RoPE——按位置把 $q$、$k$ 转一个角度', { x: 960, y: 870, size: 36, color: C.purple });

    S.beat('最后留一个问题。如果不加位置信息，点积只看两个向量的内容，不管它们在句子里隔了多远。', (b) => {
      b.clear();
      b.fadeIn(r1.all);
      b.cue('不管').write(q);
    });

    S.beat('在毛茸茸和猫之间插进一百个词，它们的点积还是四，一模一样。可词序明明很重要。', (b) => {
      b.fadeIn(r2.all, { shift: [0, 20] });
      b.cue('一模一样').indicate(q, { scale: 1.06 });
    });

    S.beat('真实的模型会在做点积之前，先把 q 和 k 按各自的位置转一个角度。这就是下一集的主角：旋转位置编码，RoPE。', (b) => {
      b.cue('转一个角度').write(nx, { dur: 1.6 });
      b.cue('RoPE').indicate(nx, { scale: 1.05 });
    });
  },
};
