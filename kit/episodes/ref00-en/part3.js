// ep00-en part 3: training → why it works → pretraining vs assistant → series map → recap
const PAIRS = [
  ['I', 'like'],
  ['I like', 'to'],
  ['I like to', 'eat'],
  ['I like to eat', 'apples'],
];

export const trainScene = {
  id: 'train',
  title: 'How the model learns: training',
  build(S) {
    const { C, A } = S;
    const sent = S.text('I like to eat apples', { x: 960, y: 180, size: 60, weight: 500, spacing: 0.04 });
    const rows = PAIRS.map(([ctx, nxt], i) => {
      const y = 320 + i * 100;
      const c = S.text(ctx, { x: 860, y, size: 44, anchor: 'right' });
      const ar = S.arrow({ x1: 900, y1: y, x2: 1010, y2: y, stroke: C.ink2, sw: 3, head: 14 });
      const n = S.box(nxt, { x: 1040, y, size: 40, fill: C.greenL, stroke: C.green, padX: 18, padY: 6 });
      n.set({ x: n.w / 2 }); // left-align the answer chips just after the arrow
      return S.group([c, ar, n]);
    });
    const hdrL = S.text('Context (input)', { x: 740, y: 250, size: 28, color: C.muted });
    const hdrR = S.text('Correct next word', { x: 1130, y: 250, size: 28, color: C.muted });
    const note = S.text('One sentence gives you several "guess the next word" exercises', { x: 960, y: 760, size: 36, color: C.ink2 });

    S.beat('So how does the model learn to guess so well? The answer: feed it a mountain of text, and have it do "guess the next word" exercises over and over again.', (b) => {
      b.write(sent);
    });

    S.beat('Take the sentence "I like to eat apples". It gives us several exercises: seeing "I", guess "like". Seeing "I like", guess "to". And so on.', (b) => {
      b.play(A.fadeIn(hdrL), A.fadeIn(hdrR));
      rows.forEach((r, i) => b.cue(['seeing "I"', 'Seeing "I like"', 'And so on', 'And so on'][i], { offset: i === 3 ? 0.8 : 0 }).with(A.fadeIn(r, { shift: [0, 16] })));
      b.afterSay(-0.5).write(note);
    }, { show: 'One sentence split into four rows: context → correct next word' });

    S.beat("Books, articles, web pages, code: any piece of text can be cut up like this. That's an endless supply of exercises, and the answers come for free. No one has to label anything by hand.", (b) => {
      b.cue('the answers come').play(...rows.map((r) => A.indicate(r.children[2], { scale: 1.12 })));
    });

    // one exercise in detail
    const ctx = S.text('I like to eat', { x: 300, y: 200, size: 56, anchor: 'left' });
    const blank = S.box('?', { x: 300 + ctx.w + 70, y: 200, size: 44, fill: C.orangeL, stroke: C.orange, padX: 24, padY: 4, dash: '8 6' });
    const labels = ['pizza', 'rice', 'candy', 'apples', 'meat'];
    const before = [0.32, 0.22, 0.16, 0.05, 0.12];
    const P = S.tracker(0.05);
    const valuesFor = (p) => {
      const rest = before.reduce((a, v, i) => (i === 3 ? a : a + v), 0);
      return before.map((v, i) => (i === 3 ? p : (v * (1 - p)) / rest));
    };
    const bars = S.bars({ x0: 380, y0: 760, w: 560, h: 400, labels, values: before, horizontal: true, labelSize: 38, valueSize: 30, colors: [C.blue, C.blue, C.blue, C.green, C.blue] });
    const ax = S.axes({ x0: 1150, y0: 760, w: 600, h: 460, xr: [0, 1], yr: [0, 5], xTicks: 0.25, yTicks: 1, xLabel: '$p$', yLabel: 'loss $= -\\log p$', labelSize: 30 });
    const curve = ax.plot((p) => -Math.log(p), { from: 0.006, to: 1, stroke: C.red });
    const dot = S.dot({ x: ax.toX(0.05), y: ax.toY(-Math.log(0.05)), r: 12, fill: C.green });
    const lossT = S.text('', { x: 1500, y: 260, size: 36, color: C.ink2 });
    lossT.fmt = (p) => `$p = ${p.toFixed(2)}$,  loss $= ${(-Math.log(p)).toFixed(2)}$`;

    S.beat('Let\'s zoom in on one exercise. The model sees "I like to eat", and the right answer is "apples".', (b) => {
      b.clear();
      b.write(ctx);
      b.fadeIn(blank);
    });

    S.beat('At the start of training, the model is basically guessing blindly. It gives "apples" only a five percent chance, and thinks "pizza" and "rice" are more likely.', (b) => {
      b.fadeIn(bars);
      b.cue('five percent').to(bars, { colors: [C.blue, C.blue, C.blue, C.green, C.blue] }, { dur: 0.3 });
    }, { show: 'In the bar chart, "apples" is green but tiny: only 5%' });

    S.beat('We measure how wrong it is with a single number, called the loss. The most common loss is the negative log of the probability of the right answer.', (b) => {
      b.create(ax);
      b.cue('negative log').create(curve, { dur: 1.5 });
    }, { show: 'On the right, a plot of loss = −log p: the smaller p, the bigger the loss' });

    S.beat('Here\'s its shape: as the probability gets close to one, the loss goes to zero. The smaller the probability, the bigger the loss. Right now "apples" is at five percent, so the loss is about three.', (b) => {
      b.cue('Right now').play(A.fadeIn(dot, { scale: 0.3 }), A.add(lossT), A.countTo(lossT, 0.05, { from: 0.05, fmt: lossT.fmt, dur: 0.01 }));
    });

    S.always(() => {
      const p = P.v;
      dot.put({ x: ax.toX(p), y: ax.toY(-Math.log(p)) });
      bars.put({ values: valuesFor(p) });
    });

    S.beat("Training means nudging the model's internal parameters, little by little, so the right answer's probability goes up and the loss goes down.", (b) => {
      b.cue('little by little').to(P, { v: 0.62 }, { dur: 3.2, ease: 'inOut' });
      b.at(b.cursor - 3.2).countTo(lossT, 0.62, { from: 0.05, fmt: lossT.fmt, dur: 3.2 });
    }, { show: 'The green "apples" bar grows to 62%; the dot slides down the curve' });

    S.beat('How exactly do we nudge them? That takes derivatives, gradients and backpropagation, which is what episodes two through four are about.', (b) => {
      b.cue('derivatives').play(A.circumscribe(curve, { color: C.teal, dur: 1.6 }));
    });

    const scale = S.text('Repeat this over trillions of tokens', { x: 960, y: 880, size: 40, weight: 600 });
    S.beat('Then repeat this over trillions of tokens. Llama 3, for example, was trained on more than fifteen trillion tokens. This stage is called pretraining.', (b) => {
      b.write(scale);
    });
  },
};

const CARDS = [
  { q: 'The capital of France is', a: 'Paris', need: 'knowledge' },
  { q: '3 + 5 =', a: '8', need: 'arithmetic' },
  { q: "He left his keys at home, so he's locked", a: 'out', need: 'reasoning' },
];

export const whyScene = {
  id: 'why',
  title: 'Why "guess the next word" is so powerful',
  build(S) {
    const { C, A } = S;
    const q = S.text('Guessing the next word sounds simple. Why does it get so smart?', { x: 960, y: 190, size: 44, weight: 600 });
    const cards = CARDS.map((c, i) => {
      const y = 360 + i * 170;
      const bg = S.rect({ x: 960, y, w: 1500, h: 130, rx: 18, fill: '#FFFFFF', stroke: C.faint, sw: 2 });
      const qt = S.text(c.q, { x: 290, y, size: 42, anchor: 'left' });
      const at = S.text(c.a, { x: 290 + qt.w + 16, y, size: 42, anchor: 'left', color: C.green, weight: 700 });
      const tag = S.box(`needs ${c.need}`, { x: 1530, y, size: 30, fill: C.orangeL, stroke: C.orange, padX: 18, padY: 6 });
      return { all: S.group([bg, qt]), at, tag };
    });

    S.beat("You might be thinking: it's just guessing the next word. That sounds so simple. Why would it make a model so smart?", (b) => {
      b.write(q);
    });

    const says = [
      'To get this one right, the model has to know that the capital of France is Paris. That takes knowledge.',
      'To get this one right, the model has to be able to add. That takes arithmetic.',
      "And for this one, the model has to understand cause and effect: the keys are inside, he's outside, so he's locked out. That takes reasoning.",
    ];
    CARDS.forEach((c, i) => {
      S.beat(says[i], (b) => {
        b.fadeIn(cards[i].all, { shift: [0, 20] });
        b.cue(i === 2 ? 'locked out' : i === 0 ? 'Paris' : 'able to add').write(cards[i].at);
        b.cue('That takes').fadeIn(cards[i].tag, { scale: 0.7 });
      });
    });

    const punch = S.text('To predict the next word well, it has to understand the world', { x: 960, y: 880, size: 42, weight: 600, color: C.purple });
    S.beat('So to predict the next word well across a huge amount of text, the model is forced to learn grammar, learn facts, and even learn some reasoning. A simple goal plus enormous scale leads to surprising abilities.', (b) => {
      b.write(punch, { dur: 1.6 });
    });
  },
};

export const baseChatScene = {
  id: 'base-chat',
  title: 'From autocomplete to assistant',
  build(S) {
    const { C, A } = S;
    const prompt = S.text('Input: {blue:How do I make scrambled eggs?}', { x: 960, y: 190, size: 44 });
    const lTitle = S.text('A model with only pretraining', { x: 520, y: 300, size: 36, weight: 600, color: C.ink2 });
    const rTitle = S.text('An assistant after post-training', { x: 1400, y: 300, size: 36, weight: 600, color: C.ink2 });
    const lBox = S.rect({ x: 520, y: 560, w: 760, h: 420, rx: 18, fill: '#FFFFFF', stroke: C.faint, sw: 2 });
    const rBox = S.rect({ x: 1400, y: 560, w: 760, h: 420, rx: 18, fill: '#FFFFFF', stroke: C.green, sw: 2 });
    const lTxt = S.text('How do I make scrambled eggs?\nHow do I make pancakes?\nHow do I make French toast?\n…\n(continuing a FAQ list from some web page)', { x: 520, y: 560, size: 32, color: C.ink2, lh: 1.6 });
    const rTxt = S.text('1. Whisk the eggs with a pinch of salt.\n2. Melt butter in a pan over low heat.\n3. Stir gently until just set,\n    then serve right away.', { x: 1400, y: 560, size: 32, color: C.ink, lh: 1.6, align: 'left' });

    S.beat("But a model that has only been pretrained isn't a helpful assistant yet. What it has learned is to continue text, not to answer.", (b) => {
      b.write(prompt);
    });

    S.beat('Ask it "How do I make scrambled eggs?", and it might carry on with "How do I make pancakes? How do I make French toast?", because lots of web pages look exactly like that.', (b) => {
      b.play(A.fadeIn(lTitle), A.fadeIn(lBox));
      b.cue('it might').write(lTxt, { dur: 3 });
    }, { show: 'Left box: the base model continues the question into a list of more questions' });

    S.beat('To turn it into an assistant that actually answers your questions, you need a second stage: post-training. Using demonstrations written by people, plus human preferences, it learns to talk the way an assistant should.', (b) => {
      b.play(A.fadeIn(rTitle), A.fadeIn(rBox));
      b.cue('Using demonstrations').write(rTxt, { dur: 3 });
    });

    S.beat('Post-training methods like RLHF, PPO, GRPO and DPO are covered in episodes eighteen through twenty.', (b) => {
      b.cue('RLHF').indicate(rTitle);
    });
  },
};

const PARTS = [
  { name: 'Foundations', eps: 'Ep 1–5', desc: 'How neural networks learn', color: 'blue' },
  { name: 'Transformer', eps: 'Ep 6–10', desc: "What's inside the model", color: 'purple' },
  { name: 'Inference', eps: 'Ep 11–14', desc: 'Generating fast and well', color: 'orange' },
  { name: 'Scaling', eps: 'Ep 15–17', desc: 'Making models bigger', color: 'teal' },
  { name: 'Post-training', eps: 'Ep 18–20', desc: 'From autocomplete to assistant', color: 'green' },
  { name: 'Beyond', eps: 'Ep 21–23', desc: 'RNNs, SSMs, multimodal, stats', color: 'pink' },
];

export const mapScene = {
  id: 'map',
  title: 'A map of the series',
  build(S) {
    const { C, A } = S;
    const nodes = PARTS.map((p, i) => {
      const x = i < 3 ? 380 + i * 580 : 380 + (5 - i) * 580;
      const y = i < 3 ? 360 : 680;
      const card = S.rect({ x, y, w: 520, h: 210, rx: 20, fill: C[`${p.color}L`], stroke: C[p.color], sw: 3 });
      const t = S.text(`**${p.name}**`, { x: x - 225, y: y - 50, size: 40, anchor: 'left', color: C[p.color] });
      const e = S.text(p.eps, { x: x + 225, y: y - 50, size: 28, anchor: 'right', color: C.ink2 });
      const d = S.text(p.desc, { x: x - 225, y: y + 40, size: 31, anchor: 'left', color: C.ink });
      return S.group([card, t, e, d]);
    });
    const links = [
      [645, 360, 695, 360],
      [1225, 360, 1275, 360],
      [1540, 470, 1540, 570],
      [1275, 680, 1225, 680],
      [695, 680, 645, 680],
    ].map(([x1, y1, x2, y2]) => S.arrow({ x1, y1, x2, y2, stroke: C.faint, sw: 4, head: 16 }));

    S.beat("Finally, let's look at a map of the whole series.", (b) => {
      b.play(A.fadeIn(nodes[0], { shift: [0, 20] }));
    });

    const says = [
      'Part one is the foundations: what a neural network is, and how it learns through gradients and backpropagation.',
      'Part two opens up the black box of the Transformer: attention, position encodings, normalization, and how many parameters and how much compute a model really needs.',
      'Part three is about inference: how to pick words from the probability table, how caching and speculative decoding make generation faster, plus GPUs and FlashAttention.',
      'Part four is about scale: scaling laws, numerical precision, and how to split one model across hundreds or even thousands of GPUs for training.',
      'Part five is post-training: from policy gradients to PPO, RLHF, GRPO and DPO, and how a model goes from autocomplete to assistant.',
      'And finally, going further: RNNs from before the Transformer, state space models from after it, multimodal models that can see images, and a bonus episode on statistics.',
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
  title: 'Key points',
  build(S) {
    const { C, A } = S;
    const pts = [
      'A language model maps the context to {orange:next-token probabilities}',
      'Append tokens one at a time to write a whole passage ({blue:autoregressive})',
      'Text → tokens (BPE) → {purple:vectors}: the model only sees numbers',
      "Training = {green:pushing up the right answer's probability} (lower loss $-\\log p$)",
    ];
    const items = pts.map((p, i) => S.text(`${i + 1}.  ${p}`, { x: 220, y: 280 + i * 130, size: 40, anchor: 'left' }));
    S.beat('To wrap up, here are the four key points from this episode.', () => {});
    const says = [
      'One: what a language model does is take the context and produce a probability distribution over the next token.',
      'Two: append the chosen tokens one by one, and you can write a whole passage. This is called autoregression.',
      'Three: text is first cut into tokens, then turned into vectors. The model only ever deals with numbers.',
      'Four: training means pushing up the probability of the right answer, again and again, over a huge amount of text, so the loss gets smaller. Next time, we start from the smallest building block of all: a single neuron.',
    ];
    items.forEach((it, i) => S.beat(says[i], (b) => b.fadeIn(it, { shift: [30, 0] })));
  },
};
