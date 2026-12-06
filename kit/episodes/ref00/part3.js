// ep00 part 3: 训练 → 为什么有效 → 预训练 vs 助手 → 系列地图 → 小结
const PAIRS = [
  ['我', '爱'],
  ['我爱', '吃'],
  ['我爱吃', '苹'],
  ['我爱吃苹', '果'],
];

export const trainScene = {
  id: 'train',
  title: '模型是怎么学会的：训练',
  build(S) {
    const { C, A } = S;
    const sent = S.text('我爱吃苹果', { x: 960, y: 180, size: 60, weight: 500, spacing: 0.15 });
    const rows = PAIRS.map(([ctx, nxt], i) => {
      const y = 320 + i * 100;
      const c = S.text(ctx, { x: 860, y, size: 44, anchor: 'right' });
      const ar = S.arrow({ x1: 900, y1: y, x2: 1010, y2: y, stroke: C.ink2, sw: 3, head: 14 });
      const n = S.box(nxt, { x: 1080, y, size: 40, fill: C.greenL, stroke: C.green, padX: 18, padY: 6 });
      return S.group([c, ar, n]);
    });
    const hdrL = S.text('上文（输入）', { x: 760, y: 250, size: 28, color: C.muted });
    const hdrR = S.text('正确的下一个字', { x: 1080, y: 250, size: 28, color: C.muted });
    const note = S.text('一句话，就能拆出好几道“猜下一个字”的练习题', { x: 960, y: 760, size: 36, color: C.ink2 });

    S.beat('那模型是怎么学会猜得这么准的？答案是：拿海量的文字，让它一遍又一遍地做“猜下一个字”的练习题。', (b) => {
      b.write(sent);
    });

    S.beat('比如“我爱吃苹果”这一句话，就能拆出好几道题：看到“我”，要猜出“爱”；看到“我爱”，要猜出“吃”；以此类推。', (b) => {
      b.play(A.fadeIn(hdrL), A.fadeIn(hdrR));
      rows.forEach((r, i) => b.cue(['看到“我”', '看到“我爱”', '以此类推', '以此类推'][i], { offset: i === 3 ? 0.8 : 0 }).with(A.fadeIn(r, { shift: [0, 16] })));
      b.afterSay(-0.5).write(note);
    }, { show: '一句话拆成四组：上文 → 正确的下一个字' });

    S.beat('网上的书、文章、网页、代码，每一段文字都可以这样拆。这里面有取之不尽的练习题，而且答案是现成的，不需要人来标注。', (b) => {
      b.cue('答案是现成的').play(...rows.map((r) => A.indicate(r.children[2], { scale: 1.12 })));
    });

    // one exercise in detail
    const ctx = S.text('我爱吃', { x: 300, y: 200, size: 56, anchor: 'left' });
    const blank = S.box('？', { x: 300 + ctx.w + 60, y: 200, size: 44, fill: C.orangeL, stroke: C.orange, padX: 20, padY: 4, dash: '8 6' });
    const labels = ['饭', '面', '糖', '苹', '肉'];
    const before = [0.32, 0.22, 0.16, 0.05, 0.12];
    const P = S.tracker(0.05);
    const valuesFor = (p) => {
      const rest = before.reduce((a, v, i) => (i === 3 ? a : a + v), 0);
      return before.map((v, i) => (i === 3 ? p : (v * (1 - p)) / rest));
    };
    const bars = S.bars({ x0: 330, y0: 760, w: 600, h: 400, labels, values: before, horizontal: true, labelSize: 40, valueSize: 30, colors: [C.blue, C.blue, C.blue, C.green, C.blue] });
    const ax = S.axes({ x0: 1150, y0: 760, w: 600, h: 460, xr: [0, 1], yr: [0, 5], xTicks: 0.25, yTicks: 1, xLabel: '$p$', yLabel: '损失 $= -\\log p$', labelSize: 30 });
    const curve = ax.plot((p) => -Math.log(p), { from: 0.006, to: 1, stroke: C.red });
    const dot = S.dot({ x: ax.toX(0.05), y: ax.toY(-Math.log(0.05)), r: 12, fill: C.green });
    const lossT = S.text('', { x: 1500, y: 260, size: 36, color: C.ink2 });
    lossT.fmt = (p) => `$p = ${p.toFixed(2)}$，损失 $= ${(-Math.log(p)).toFixed(2)}$`;

    S.beat('我们放大其中一道题。给模型看“我爱吃”，正确答案是“苹”。', (b) => {
      b.clear();
      b.write(ctx);
      b.fadeIn(blank);
    });

    S.beat('刚开始训练时，模型几乎是在瞎猜。它给“苹”的概率只有百分之五，反而觉得“饭”和“面”更可能。', (b) => {
      b.fadeIn(bars);
      b.cue('百分之五').to(bars, { colors: [C.blue, C.blue, C.blue, C.green, C.blue] }, { dur: 0.3 });
    }, { show: '柱状图里“苹”是绿色但很短，只有 5%' });

    S.beat('我们用一个数来衡量它错得有多离谱，叫做损失。最常用的损失，是正确答案概率的负对数。', (b) => {
      b.create(ax);
      b.cue('负对数').create(curve, { dur: 1.5 });
    }, { show: '右侧坐标图：损失 = −log p 的曲线，p 越小，损失越大' });

    S.beat('它的形状是这样的：概率越接近一，损失越接近零；概率越小，损失就越大。现在“苹”只有百分之五，损失大约是三。', (b) => {
      b.cue('现在').play(A.fadeIn(dot, { scale: 0.3 }), A.add(lossT), A.countTo(lossT, 0.05, { from: 0.05, fmt: lossT.fmt, dur: 0.01 }));
    });

    S.always(() => {
      const p = P.v;
      dot.put({ x: ax.toX(p), y: ax.toY(-Math.log(p)) });
      bars.put({ values: valuesFor(p) });
    });

    S.beat('训练要做的，就是一点一点地调整模型内部的参数，让正确答案的概率变高，让损失变小。', (b) => {
      b.cue('一点一点').to(P, { v: 0.62 }, { dur: 3.2, ease: 'inOut' });
      b.at(b.cursor - 3.2).countTo(lossT, 0.62, { from: 0.05, fmt: lossT.fmt, dur: 3.2 });
    }, { show: '绿柱“苹”变长到 62%，曲线上的点滑向右下方' });

    S.beat('具体怎么调？要用到导数、梯度和反向传播，这是第二到第四集的内容。', (b) => {
      b.cue('导数').play(A.circumscribe(curve, { color: C.teal, dur: 1.6 }));
    });

    const scale = S.text('在几万亿个 token 上，重复这个过程', { x: 960, y: 880, size: 40, weight: 600 });
    S.beat('然后，把这个过程在几万亿个 token 上重复下去。比如 Llama 3，训练时用了超过十五万亿个 token。这个阶段叫做预训练。', (b) => {
      b.write(scale);
    });
  },
};

const CARDS = [
  { q: '法国的首都是', a: '巴黎', need: '知识' },
  { q: '3 + 5 =', a: '8', need: '计算' },
  { q: '他把钥匙忘在家里了，所以进不了', a: '家门', need: '推理' },
];

export const whyScene = {
  id: 'why',
  title: '为什么“猜下一个词”这么厉害',
  build(S) {
    const { C, A } = S;
    const q = S.text('“猜下一个词”听起来很简单，为什么能变得这么聪明？', { x: 960, y: 190, size: 46, weight: 600 });
    const cards = CARDS.map((c, i) => {
      const y = 360 + i * 170;
      const bg = S.rect({ x: 960, y, w: 1500, h: 130, rx: 18, fill: '#FFFFFF', stroke: C.faint, sw: 2 });
      const qt = S.text(c.q, { x: 300, y, size: 44, anchor: 'left' });
      const at = S.text(c.a, { x: 300 + qt.w + 30, y, size: 44, anchor: 'left', color: C.green, weight: 700 });
      const tag = S.box(`需要：${c.need}`, { x: 1560, y, size: 32, fill: C.orangeL, stroke: C.orange, padX: 18, padY: 6 });
      return { all: S.group([bg, qt]), at, tag };
    });

    S.beat('你可能会想：只是猜下一个词，听起来这么简单，为什么能变得这么聪明？', (b) => {
      b.write(q);
    });

    const says = [
      '想把这道题猜对，模型得知道法国的首都是巴黎。这需要知识。',
      '想猜对这道题，模型得会算加法。这需要计算。',
      '而这一道，模型得理解因果关系：钥匙在家里，人在外面，所以进不了家门。这需要推理。',
    ];
    CARDS.forEach((c, i) => {
      S.beat(says[i], (b) => {
        b.fadeIn(cards[i].all, { shift: [0, 20] });
        b.cue(i === 2 ? '进不了家门' : i === 0 ? '巴黎' : '加法').write(cards[i].at);
        b.cue('这需要').fadeIn(cards[i].tag, { scale: 0.7 });
      });
    });

    const punch = S.text('要把“下一个词”猜准，就得逼着自己理解世界', { x: 960, y: 880, size: 42, weight: 600, color: C.purple });
    S.beat('所以，要在海量的文本上把下一个词猜得足够准，模型就被逼着学会语法、学会知识、甚至学会一些推理。简单的目标，加上巨大的规模，带来了意想不到的能力。', (b) => {
      b.write(punch, { dur: 1.6 });
    });
  },
};

export const baseChatScene = {
  id: 'base-chat',
  title: '从“续写”到“助手”',
  build(S) {
    const { C, A } = S;
    const prompt = S.text('输入：{blue:番茄炒蛋怎么做？}', { x: 960, y: 190, size: 44 });
    const lTitle = S.text('只做过预训练的模型', { x: 520, y: 300, size: 36, weight: 600, color: C.ink2 });
    const rTitle = S.text('再经过后训练的助手', { x: 1400, y: 300, size: 36, weight: 600, color: C.ink2 });
    const lBox = S.rect({ x: 520, y: 560, w: 760, h: 420, rx: 18, fill: '#FFFFFF', stroke: C.faint, sw: 2 });
    const rBox = S.rect({ x: 1400, y: 560, w: 760, h: 420, rx: 18, fill: '#FFFFFF', stroke: C.green, sw: 2 });
    const lTxt = S.text('番茄炒蛋怎么做？\n红烧肉怎么做？\n可乐鸡翅怎么做？\n……\n（像在续写一个网页上的问题列表）', { x: 520, y: 560, size: 32, color: C.ink2, lh: 1.6 });
    const rTxt = S.text('1. 鸡蛋打散，加一点盐。\n2. 番茄切块。\n3. 先炒蛋盛出，再炒番茄，\n    最后把蛋倒回去翻炒。', { x: 1400, y: 560, size: 32, color: C.ink, lh: 1.6, align: 'left' });

    S.beat('不过，只做过预训练的模型，还不是一个好用的助手。它学会的是“续写”，而不是“回答”。', (b) => {
      b.write(prompt);
    });

    S.beat('比如你问它“番茄炒蛋怎么做”，它可能会接着写“红烧肉怎么做，可乐鸡翅怎么做”，因为网上很多页面就长这样。', (b) => {
      b.play(A.fadeIn(lTitle), A.fadeIn(lBox));
      b.cue('它可能').write(lTxt, { dur: 3 });
    }, { show: '左框：基座模型把问题续写成一串问题列表' });

    S.beat('要让它变成一个会好好回答问题的助手，还需要第二个阶段：后训练。用人写的示范和人类的偏好，教它按照助手的方式说话。', (b) => {
      b.play(A.fadeIn(rTitle), A.fadeIn(rBox));
      b.cue('用人写的').write(rTxt, { dur: 3 });
    });

    S.beat('后训练里的 RLHF、PPO、GRPO、DPO 这些方法，会在第十八到第二十集里讲。', (b) => {
      b.cue('RLHF').indicate(rTitle);
    });
  },
};

const PARTS = [
  { name: '基础', eps: '1–5', desc: '神经网络如何学习', color: 'blue' },
  { name: 'Transformer', eps: '6–10', desc: '模型内部长什么样', color: 'purple' },
  { name: '推理', eps: '11–14', desc: '怎样又快又好地生成', color: 'orange' },
  { name: '规模化', eps: '15–17', desc: '怎样把模型做大', color: 'teal' },
  { name: '后训练', eps: '18–20', desc: '从续写到助手', color: 'green' },
  { name: '拓展', eps: '21–23', desc: '其他架构、多模态、统计', color: 'pink' },
];

export const mapScene = {
  id: 'map',
  title: '这个系列的地图',
  build(S) {
    const { C, A } = S;
    const nodes = PARTS.map((p, i) => {
      const x = i < 3 ? 380 + i * 580 : 380 + (5 - i) * 580;
      const y = i < 3 ? 360 : 680;
      const card = S.rect({ x, y, w: 520, h: 210, rx: 20, fill: C[`${p.color}L`], stroke: C[p.color], sw: 3 });
      const t = S.text(`**${p.name}**`, { x: x - 220, y: y - 50, size: 44, anchor: 'left', color: C[p.color] });
      const e = S.text(`第 ${p.eps} 集`, { x: x + 220, y: y - 50, size: 30, anchor: 'right', color: C.ink2 });
      const d = S.text(p.desc, { x: x - 220, y: y + 40, size: 34, anchor: 'left', color: C.ink });
      return S.group([card, t, e, d]);
    });
    const links = [
      [645, 360, 695, 360],
      [1225, 360, 1275, 360],
      [1540, 470, 1540, 570],
      [1275, 680, 1225, 680],
      [695, 680, 645, 680],
    ].map(([x1, y1, x2, y2]) => S.arrow({ x1, y1, x2, y2, stroke: C.faint, sw: 4, head: 16 }));

    S.beat('最后，我们来看看整个系列的地图。', (b) => {
      b.play(A.fadeIn(nodes[0], { shift: [0, 20] }));
    });

    const says = [
      '第一部分是基础：神经网络是什么，它怎么通过梯度和反向传播来学习。',
      '第二部分打开 Transformer 这个黑箱：注意力、位置编码、归一化，以及模型到底有多少参数、要多少算力。',
      '第三部分讲推理：怎么从概率表里挑词，怎么用缓存和推测解码让生成变快，以及 GPU 和 FlashAttention。',
      '第四部分讲规模化：缩放定律、数值精度，以及怎么把一个模型拆到成百上千张显卡上去训练。',
      '第五部分是后训练：从策略梯度讲到 PPO、RLHF、GRPO 和 DPO，看模型怎样从续写变成助手。',
      '最后是拓展：Transformer 之前的 RNN、之后的状态空间模型，能看图的多模态模型，以及一集统计学的番外。',
    ];
    PARTS.forEach((p, i) => {
      S.beat(says[i], (b) => {
        if (i > 0) {
          b.create(links[i - 1], { dur: 0.6 });
          b.fadeIn(nodes[i], { shift: [0, 20] });
        } else b.play(A.indicate(nodes[0], { scale: 1.04 }));
      });
    });
  },
};

export const recapScene = {
  id: 'recap',
  title: '这一集的要点',
  build(S) {
    const { C, A } = S;
    const pts = [
      '语言模型做的事：根据上文，给出{orange:下一个 token 的概率分布}',
      '一个 token 一个 token 地接上去，就能写出整段话（{blue:自回归}）',
      '文字先切成 token（BPE），再变成{purple:向量}，模型只和数字打交道',
      '训练 = 在海量文本上，{green:把正确答案的概率推高}（损失 $-\\log p$ 变小）',
    ];
    const items = pts.map((p, i) => S.text(`${i + 1}.  ${p}`, { x: 220, y: 280 + i * 130, size: 40, anchor: 'left' }));
    S.beat('最后总结一下这一集的四个要点。', () => {});
    const says = [
      '第一，语言模型做的事，就是根据上文，给出下一个 token 的概率分布。',
      '第二，把挑出来的 token 一个个接上去，就能写出整段话，这叫自回归。',
      '第三，文字要先切成 token，再变成向量，模型只和数字打交道。',
      '第四，训练就是在海量文本上，不断把正确答案的概率推高，让损失变小。下一集，我们从最小的积木，一个神经元开始。',
    ];
    items.forEach((it, i) => S.beat(says[i], (b) => b.fadeIn(it, { shift: [30, 0] })));
  },
};
