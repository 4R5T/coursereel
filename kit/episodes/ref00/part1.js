// ep00 part 1: 输入法联想 → 概率分布 → 自回归生成
export const hookScene = {
  id: 'hook',
  title: '你每天都在用的语言模型',
  build(S) {
    const { C, A } = S;
    const phone = S.rect({ x: 560, y: 520, w: 440, h: 700, rx: 52, fill: '#FFFFFF', stroke: C.ink2, sw: 4 });
    const notch = S.rect({ x: 560, y: 196, w: 120, h: 18, rx: 9, fill: C.faint, stroke: 'none', sw: 0 });
    const field = S.rect({ x: 560, y: 330, w: 360, h: 80, rx: 14, fill: C.greyL, stroke: 'none', sw: 0 });
    const typed = S.text('今天天气真', { x: 400, y: 330, size: 40, anchor: 'left' });
    const caret = S.line({ x1: 608, y1: 308, x2: 608, y2: 352, stroke: C.blue, sw: 3 });
    const sugg = S.tokens(['好', '不错', '冷', '热'], { x: 560, y: 440, size: 36, childrenHidden: true, colors: [C.blue, C.blue, C.blue, C.blue] });
    const phoneG = S.group([phone, notch, field, typed, caret, sugg]);

    const q = S.text('它是怎么猜到的？', { x: 1330, y: 380, size: 56, weight: 600 });
    const ans = S.text('它在估计：\n下一个字最可能是什么', { x: 1330, y: 520, size: 44, color: C.ink2 });

    S.beat('你一定见过这样的场景：在手机上打字，刚打出“今天天气真”，输入法就在上面给你推荐下一个字。', (b) => {
      b.fadeIn(phoneG, { shift: [0, 30] });
      b.cue('推荐').play(A.lag(sugg.chips.map((c) => A.fadeIn(c, { shift: [0, 14] })), { lag: 0.35 }));
    }, { show: '手机输入框“今天天气真”，下方弹出候选：好 / 不错 / 冷 / 热' });

    S.beat('好、不错、冷、热。它是怎么猜到的？', (b) => {
      sugg.chips.forEach((c, i) => b.at(i * 0.45).with(A.indicate(c, { scale: 1.2 })));
      b.cue('它是').play(A.write(q));
    });

    S.beat('其实它在做一件事：根据你已经打出来的字，估计下一个字最可能是什么。', (b) => {
      b.cue('根据').fadeIn(ans, { shift: [0, 20] });
    });

    const big = S.text('大语言模型', { x: 960, y: 330, size: 84, weight: 700, font: 'serif' });
    const core = S.text('做的事情只有一件：{orange:预测下一个词}', { x: 960, y: 520, size: 64, weight: 600 });
    const sub = S.text('ChatGPT · Claude · DeepSeek · Qwen ……', { x: 960, y: 680, size: 38, color: C.muted });

    S.beat('今天这些能写文章、能写代码、能跟你聊天的大语言模型，本质上做的也是同一件事。', (b) => {
      b.play(A.fadeOut(phoneG, { shift: [-60, 0] }), A.fadeOut(q), A.fadeOut(ans));
      b.write(big);
      b.cue('能跟你').fadeIn(sub);
    });

    S.beat('它们只做一件事：预测下一个词。只不过，它们猜得非常非常准。', (b) => {
      b.write(core, { dur: 1.4 });
      b.cue('只不过').indicate(core, { scale: 1.06 });
    });

    S.beat('这一集，我们就从这句话出发，把语言模型的全貌先过一遍。后面每一集，再把其中的一块拆开来细讲。', (b) => {
      b.cue('后面').play(A.to(core, { y: 470 }), A.fadeOut(sub), A.to(big, { y: 300 }));
    });
  },
};

const DIST = {
  labels: ['上', '旁边', '里', '下面', '边上'],
  values: [0.62, 0.14, 0.08, 0.05, 0.03],
};
const DIST_DOG = {
  ctx: '狗躺在沙发',
  values: [0.71, 0.09, 0.04, 0.06, 0.03],
};

export const distScene = {
  id: 'dist',
  title: '不是一个答案，而是一张概率表',
  build(S) {
    const { C, A } = S;
    const ctx = S.text('猫坐在垫子', { x: 300, y: 250, size: 64, anchor: 'left', weight: 500 });
    const blank = S.rect({ x: 300 + ctx.w + 70, y: 252, w: 110, h: 84, rx: 12, fill: C.orangeL, stroke: C.orange, sw: 3, dash: '10 8' });
    const qm = S.text('？', { x: blank.x, y: 250, size: 56, color: C.orange, weight: 700 });
    const bars = S.bars({ x0: 640, y0: 830, w: 760, h: 400, labels: DIST.labels, values: [0, 0, 0, 0, 0], horizontal: true, labelSize: 40, valueSize: 32, colors: [C.orange, C.blue, C.blue, C.blue, C.blue] });
    const more = S.text('…… 以及其他几万个词，每个都有一个（很小的）概率', { x: 960, y: 885, size: 32, color: C.muted });

    S.beat('我们来看一个具体的例子。给模型一句话的开头：“猫坐在垫子”，让它猜下一个字。', (b) => {
      b.write(ctx);
      b.cue('让它猜').play(A.create(blank), A.fadeIn(qm, { scale: 0.5 }));
    }, { show: '句子“猫坐在垫子＿”，空格处一个问号' });

    S.beat('模型并不会只给出一个答案。它给出的，是一张表：每一个可能的下一个字，都配上一个概率。', (b) => {
      b.cue('它给出的').fadeIn(bars, { dur: 0.6 });
      b.to(bars, { values: DIST.values }, { dur: 1.8, ease: 'out' });
    }, { show: '横向柱状图：上 62%、旁边 14%、里 8%、下面 5%、边上 3%' });

    S.beat('“上”的概率最高，大约百分之六十二；“旁边”、“里”也有可能，只是概率小一些。', (b) => {
      b.with(A.circumscribe({ x: 556, y: 432, w: 660, h: 76 }, { scene: S.scene, dur: 1.8 }));
      b.cue('旁边').to(bars, { colors: [C.orange, C.teal, C.teal, C.blue, C.blue] }, { dur: 0.5 });
      b.afterSay(-0.2).to(bars, { colors: [C.orange, C.blue, C.blue, C.blue, C.blue] }, { dur: 0.5 });
    });

    S.beat('而且这张表不止这五行。模型认识的每一个词都在表里，加起来有好几万个，绝大多数的概率都接近零。', (b) => {
      b.cue('模型认识').write(more);
    });

    const sum = S.text('所有概率加起来 $= 1$', { x: 1560, y: 520, size: 40, color: C.ink2 });
    const name = S.text('这叫一个{blue:概率分布}', { x: 1560, y: 600, size: 40, color: C.ink2 });
    S.beat('所有这些概率加起来正好等于一，也就是百分之百。数学上，这样一张表叫做一个概率分布。', (b) => {
      b.write(sum);
      b.cue('数学上').write(name);
    });

    S.beat('关键在于：这张表完全由前面的文字决定。把开头换成“狗躺在沙发”，整张表就变了。', (b) => {
      b.cue('把开头').play(A.fadeOut(more), A.fadeOut(sum), A.fadeOut(name));
      b.setText(ctx, DIST_DOG.ctx);
      b.to(bars, { values: DIST_DOG.values }, { dur: 1.5 });
    }, { show: '句子换成“狗躺在沙发”，柱子重新分配' });

    S.beat('所以，一个语言模型可以看成一个函数：输入是前面的文字，输出是下一个词的概率分布。', (b) => {
      b.clear();
      const f = S.tex('\\text{前面的文字} \\;\\longrightarrow\\; \\boxed{\\text{语言模型}} \\;\\longrightarrow\\; \\text{下一个词的概率分布}', { x: 960, y: 480, size: 54 });
      b.write(f, { dur: 2 });
    });
  },
};

// 自回归生成：三轮迭代
const ROUNDS = [
  { ctx: '猫坐在垫子', labels: ['上', '旁边', '里', '下'], values: [0.62, 0.14, 0.09, 0.05], pick: 0 },
  { ctx: '猫坐在垫子上', labels: ['，', '。', '睡', '发'], values: [0.48, 0.22, 0.08, 0.06], pick: 0 },
  { ctx: '猫坐在垫子上，', labels: ['一', '眯', '看', '懒'], values: [0.24, 0.19, 0.12, 0.08], pick: 1 },
];

export const loopScene = {
  id: 'loop',
  title: '一个字一个字地写：自回归生成',
  build(S) {
    const { C, A } = S;
    const LEFT = 240;
    const CY = 210;
    const ctx = S.text(ROUNDS[0].ctx, { x: LEFT, y: CY, size: 60, anchor: 'left', weight: 500 });
    const model = S.box('语言模型', { x: 560, y: 520, w: 340, h: 150, fill: C.purpleL, stroke: C.purple, size: 46, weight: 600 });
    const a1 = S.arrow({ x1: 560, y1: 270, x2: 560, y2: 430, stroke: C.ink2 });
    const a2 = S.arrow({ x1: 750, y1: 520, x2: 1000, y2: 520, stroke: C.ink2 });
    const counter = S.text('第 1 轮', { x: 1700, y: 210, size: 36, color: C.muted });
    const roundBars = ROUNDS.map((r) => S.bars({ x0: 1150, y0: 680, w: 480, h: 320, labels: r.labels, values: r.values, horizontal: true, labelSize: 40, valueSize: 30, colors: r.labels.map((_, i) => (i === r.pick ? C.orange : C.blue)) }));

    S.beat('有了这样一个函数，怎么让它写出一整段话呢？方法出奇地简单。', (b) => {
      b.write(ctx);
      b.play(A.fadeIn(model), A.create(a1));
    });

    S.beat('第一步，把开头交给模型，得到下一个字的概率分布。', (b) => {
      b.play(A.indicate(model, { scale: 1.06 }));
      b.play(A.create(a2), A.fadeIn(counter));
      b.fadeIn(roundBars[0]);
    });

    const widths = ROUNDS.map((r) => S.text(r.ctx, { size: 60, weight: 500 }).w);
    ROUNDS.forEach((r, k) => {
      const tok = S.text(r.labels[r.pick], { x: 1134, y: 680 - 320 + (320 / 4) * (r.pick + 0.5), size: 60, color: C.orange, weight: 600, anchor: 'right' });
      const say = [
        '第二步，从这张表里选出一个字，比如概率最高的“上”，把它接到句子的末尾。',
        '然后，把变长了的句子再交给模型，得到新的概率分布。这次最可能的是一个逗号。',
        '再来一轮。注意这一次，我们没有选概率最高的“一”，而是选了“眯”。实际使用时，模型经常是按概率随机抽一个，这样写出来的东西才不会千篇一律。',
      ][k];
      S.beat(say, (b) => {
        if (k > 0) {
          b.with(A.fadeOut(roundBars[k - 1], { dur: 0.4 }));
          b.setText(counter, `第 ${k + 1} 轮`);
          b.play(A.indicate(a1), A.indicate(model, { scale: 1.05 }));
          b.fadeIn(roundBars[k], { dur: 0.6 });
        }
        b.cue(k === 2 ? '而是选了' : k === 0 ? '选出' : '逗号').play(A.fadeIn(tok, { scale: 0.6 }));
        b.play(A.moveTo(tok, { x: LEFT + widths[k] + tok.w + 4, y: CY }, { dur: 1.1 }));
        b.play(A.remove(tok), A.setText(ctx, ROUNDS[k + 1] ? ROUNDS[k + 1].ctx : `${r.ctx}${r.labels[r.pick]}`));
      });
    });

    const final = '猫坐在垫子上，眯着眼睛晒太阳。';
    S.beat('就这样一轮接一轮：预测、选一个字、接上去、再预测。一句完整的话就慢慢长出来了。', (b) => {
      b.with(A.fadeOut(roundBars[2], { dur: 0.4 }));
      const steps = ['猫坐在垫子上，眯着', '猫坐在垫子上，眯着眼', '猫坐在垫子上，眯着眼睛', '猫坐在垫子上，眯着眼睛晒', '猫坐在垫子上，眯着眼睛晒太阳', final];
      steps.forEach((s, i) => b.at(0.8 + i * 0.55).with(A.setText(ctx, s)));
      b.at(0.8).with(A.setText(counter, '……'));
    });

    const loopArrow = S.arrow({ x1: 1420, y1: 380, x2: 1230, y2: 250, bend: -0.3, stroke: C.orange, sw: 5 });
    const loopLabel = S.text('接到末尾，再来一轮', { x: 1560, y: 420, size: 32, color: C.orange });
    const term = S.text('这种“用自己的输出当下一步的输入”的方式，叫做{blue:自回归}（autoregressive）', { x: 960, y: 860, size: 38, color: C.ink2 });
    S.beat('这种把自己刚生成的内容，当作下一步输入的方式，叫做自回归生成。你和聊天机器人对话时，看到文字一个一个蹦出来，就是这个过程。', (b) => {
      b.play(A.create(loopArrow), A.fadeIn(loopLabel), A.fadeOut(counter));
      b.cue('叫做').write(term);
    }, { show: '一条橙色的回环箭头，从概率表指回句子末尾' });

    S.beat('至于到底怎么从概率表里挑字，是只挑最高的、还是随机抽，里面有不少门道，我们在第十一集专门讲。', (b) => {
      b.cue('第十一集').indicate(loopLabel);
    });
  },
};
