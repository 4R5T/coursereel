// ep00-en part 1: keyboard suggestions → probability distribution → autoregressive generation
export const hookScene = {
  id: 'hook',
  title: 'The language model you use every day',
  build(S) {
    const { C, A } = S;
    const phone = S.rect({ x: 560, y: 520, w: 440, h: 700, rx: 52, fill: '#FFFFFF', stroke: C.ink2, sw: 4 });
    const notch = S.rect({ x: 560, y: 196, w: 120, h: 18, rx: 9, fill: C.faint, stroke: 'none', sw: 0 });
    const field = S.rect({ x: 560, y: 330, w: 380, h: 80, rx: 14, fill: C.greyL, stroke: 'none', sw: 0 });
    const typed = S.text('The weather is so', { x: 390, y: 330, size: 34, anchor: 'left' });
    const cx = 390 + typed.w + 6;
    const caret = S.line({ x1: cx, y1: 308, x2: cx, y2: 352, stroke: C.blue, sw: 3 });
    const sugg = S.tokens(['nice', 'good', 'cold', 'hot'], { x: 560, y: 440, size: 30, gap: 10, childrenHidden: true, colors: [C.blue, C.blue, C.blue, C.blue] });
    const phoneG = S.group([phone, notch, field, typed, caret, sugg]);

    const q = S.text('How did it guess?', { x: 1330, y: 380, size: 56, weight: 600 });
    const ans = S.text("It's estimating\nwhich word most likely comes next", { x: 1330, y: 520, size: 42, color: C.ink2 });

    S.beat("You've definitely seen this. You're typing on your phone, you get as far as \"The weather is so\", and the keyboard is already suggesting the next word.", (b) => {
      b.fadeIn(phoneG, { shift: [0, 30] });
      b.cue('suggesting').play(A.lag(sugg.chips.map((c) => A.fadeIn(c, { shift: [0, 14] })), { lag: 0.35 }));
    }, { show: 'A phone text field reading "The weather is so", with suggestions: nice / good / cold / hot' });

    S.beat('Nice, good, cold, hot. How did it guess?', (b) => {
      sugg.chips.forEach((c, i) => b.at(i * 0.45).with(A.indicate(c, { scale: 1.2 })));
      b.cue('How did').play(A.write(q));
    });

    S.beat("Really, it's doing just one thing: based on what you've typed so far, it estimates which word is most likely to come next.", (b) => {
      b.cue('based on').fadeIn(ans, { shift: [0, 20] });
    });

    const big = S.text('Large language models', { x: 960, y: 330, size: 84, weight: 700, font: 'serif' });
    const core = S.text('do just one thing: {orange:predict the next word}', { x: 960, y: 520, size: 62, weight: 600 });
    const sub = S.text('ChatGPT · Claude · DeepSeek · Qwen …', { x: 960, y: 680, size: 38, color: C.muted });

    S.beat("And today's large language models, the ones that write essays, write code and chat with you, are doing exactly the same thing under the hood.", (b) => {
      b.play(A.fadeOut(phoneG, { shift: [-60, 0] }), A.fadeOut(q), A.fadeOut(ans));
      b.write(big);
      b.cue('chat with you').fadeIn(sub);
    });

    S.beat("They do one thing: predict the next word. They're just extremely, extremely good at it.", (b) => {
      b.write(core, { dur: 1.4 });
      b.cue("They're just").indicate(core, { scale: 1.06 });
    });

    S.beat("In this episode, we'll start from that one sentence and take a quick tour of the whole picture. Then each later episode takes one piece apart in detail.", (b) => {
      b.cue('Then each').play(A.to(core, { y: 470 }), A.fadeOut(sub), A.to(big, { y: 300 }));
    });
  },
};

const DIST = {
  labels: ['on', 'down', 'there', 'by', 'in'],
  values: [0.62, 0.14, 0.08, 0.05, 0.03],
};
const DIST_DOG = {
  ctx: 'The dog lay',
  values: [0.3, 0.52, 0.05, 0.04, 0.03],
};

export const distScene = {
  id: 'dist',
  title: 'Not one answer, but a table of probabilities',
  build(S) {
    const { C, A } = S;
    const ctx = S.text('The cat sat', { x: 300, y: 250, size: 64, anchor: 'left', weight: 500 });
    const widest = Math.max(ctx.w, S.text(DIST_DOG.ctx, { size: 64, weight: 500 }).w);
    const blank = S.rect({ x: 300 + widest + 90, y: 252, w: 130, h: 84, rx: 12, fill: C.orangeL, stroke: C.orange, sw: 3, dash: '10 8' });
    const qm = S.text('?', { x: blank.x, y: 250, size: 56, color: C.orange, weight: 700 });
    const top = [C.orange, C.blue, C.blue, C.blue, C.blue];
    const bars = S.bars({ x0: 640, y0: 830, w: 760, h: 400, labels: DIST.labels, values: [0, 0, 0, 0, 0], horizontal: true, labelSize: 40, valueSize: 32, colors: top });
    const more = S.text('… plus tens of thousands of other words, each with its own (tiny) probability', { x: 960, y: 885, size: 32, color: C.muted });

    S.beat('Let\'s look at a concrete example. We give the model the start of a sentence, "The cat sat", and ask it to guess the next word.', (b) => {
      b.write(ctx);
      b.cue('ask it').play(A.create(blank), A.fadeIn(qm, { scale: 0.5 }));
    }, { show: 'The phrase "The cat sat ___" with a question mark in the blank' });

    S.beat("The model doesn't give just one answer. What it gives is a table: every possible next word, each paired with a probability.", (b) => {
      b.cue('What it gives').fadeIn(bars, { dur: 0.6 });
      b.to(bars, { values: DIST.values }, { dur: 1.8, ease: 'out' });
    }, { show: 'Horizontal bar chart: on 62%, down 14%, there 8%, by 5%, in 3%' });

    S.beat('"On" has the highest probability, about sixty-two percent. "Down" and "there" are possible too, just less likely.', (b) => {
      b.with(A.circumscribe({ x: 556, y: 432, w: 660, h: 76 }, { scene: S.scene, dur: 1.8 }));
      b.cue('"Down"').to(bars, { colors: [C.orange, C.teal, C.teal, C.blue, C.blue] }, { dur: 0.5 });
      b.afterSay(-0.2).to(bars, { colors: top }, { dur: 0.5 });
    });

    S.beat("And the table doesn't stop at these five rows. Every word the model knows is in it, tens of thousands of them, and almost all of them have a probability close to zero.", (b) => {
      b.cue('Every word').write(more);
    });

    const sum = S.text('The probabilities\nadd up to $1$', { x: 1620, y: 500, size: 38, color: C.ink2 });
    const name = S.text('This is a\n{blue:probability distribution}', { x: 1620, y: 640, size: 38, color: C.ink2 });
    S.beat('All these probabilities add up to exactly one, that is, a hundred percent. In math, a table like this is called a probability distribution.', (b) => {
      b.write(sum);
      b.cue('In math').write(name);
    });

    S.beat('Here\'s the key point: this table is completely determined by the text that came before. Change the start to "The dog lay", and the whole table changes.', (b) => {
      b.cue('Change the start').play(A.fadeOut(more), A.fadeOut(sum), A.fadeOut(name));
      b.setText(ctx, DIST_DOG.ctx);
      b.to(bars, { values: DIST_DOG.values, colors: [C.blue, C.orange, C.blue, C.blue, C.blue] }, { dur: 1.5 });
    }, { show: 'The phrase becomes "The dog lay"; the bars rearrange and "down" takes the lead' });

    S.beat('So you can think of a language model as a function: the input is the text so far, and the output is a probability distribution over the next word.', (b) => {
      b.clear();
      const f = S.tex('\\text{text so far} \\;\\longrightarrow\\; \\boxed{\\text{language model}} \\;\\longrightarrow\\; \\text{next-word probabilities}', { x: 960, y: 480, size: 54 });
      b.write(f, { dur: 2 });
    });
  },
};

// autoregressive generation: three rounds
const ROUNDS = [
  { ctx: 'The cat sat', labels: ['on', 'down', 'there', 'by'], values: [0.62, 0.14, 0.09, 0.05], pick: 0 },
  { ctx: 'The cat sat on', labels: ['the', 'a', 'my', 'her'], values: [0.48, 0.22, 0.08, 0.06], pick: 0 },
  { ctx: 'The cat sat on the', labels: ['mat', 'warm', 'floor', 'sofa'], values: [0.24, 0.19, 0.12, 0.08], pick: 1 },
];

export const loopScene = {
  id: 'loop',
  title: 'One word at a time: autoregressive generation',
  build(S) {
    const { C, A } = S;
    const LEFT = 240;
    const CY = 210;
    const SIZE = 60;
    const ctx = S.text(ROUNDS[0].ctx, { x: LEFT, y: CY, size: SIZE, anchor: 'left', weight: 500 });
    const model = S.box('Language model', { x: 560, y: 520, w: 400, h: 150, fill: C.purpleL, stroke: C.purple, size: 44, weight: 600 });
    const a1 = S.arrow({ x1: 560, y1: 270, x2: 560, y2: 430, stroke: C.ink2 });
    const a2 = S.arrow({ x1: 780, y1: 520, x2: 1000, y2: 520, stroke: C.ink2 });
    const counter = S.text('Round 1', { x: 1700, y: 210, size: 36, color: C.muted });
    const roundBars = ROUNDS.map((r) => S.bars({ x0: 1180, y0: 680, w: 480, h: 320, labels: r.labels, values: r.values, horizontal: true, labelSize: 40, valueSize: 30, colors: r.labels.map((_, i) => (i === r.pick ? C.orange : C.blue)) }));
    // where the next word lands: after the current context plus one space
    const widths = ROUNDS.map((r) => S.text(`${r.ctx} x`, { size: SIZE, weight: 500 }).w - S.text('x', { size: SIZE, weight: 500 }).w);

    S.beat("Once we have a function like this, how do we get it to write a whole passage? The method is surprisingly simple.", (b) => {
      b.write(ctx);
      b.play(A.fadeIn(model), A.create(a1));
    });

    S.beat('Step one: hand the beginning to the model, and get a probability distribution for the next word.', (b) => {
      b.play(A.indicate(model, { scale: 1.06 }));
      b.play(A.create(a2), A.fadeIn(counter));
      b.fadeIn(roundBars[0]);
    });

    ROUNDS.forEach((r, k) => {
      const word = r.labels[r.pick];
      const tok = S.text(word, { x: 1164, y: 680 - 320 + (320 / 4) * (r.pick + 0.5), size: SIZE, color: C.orange, weight: 600, anchor: 'right' });
      const say = [
        'Step two: pick one word from this table, say the most likely one, "on", and stick it onto the end of the sentence.',
        'Then hand the longer sentence back to the model and get a new distribution. This time the favorite is "the".',
        'One more round. Notice that this time we didn\'t take the top choice, "mat". We took "warm" instead. In practice, models often draw a word at random according to these probabilities, so that what they write doesn\'t come out the same every time.',
      ][k];
      S.beat(say, (b) => {
        if (k > 0) {
          b.with(A.fadeOut(roundBars[k - 1], { dur: 0.4 }));
          b.setText(counter, `Round ${k + 1}`);
          b.play(A.indicate(a1), A.indicate(model, { scale: 1.05 }));
          b.fadeIn(roundBars[k], { dur: 0.6 });
        }
        b.cue(k === 2 ? 'We took' : k === 0 ? 'pick one' : 'favorite').play(A.fadeIn(tok, { scale: 0.6 }));
        b.play(A.moveTo(tok, { x: LEFT + widths[k] + tok.w, y: CY }, { dur: 1.1 }));
        b.play(A.remove(tok), A.setText(ctx, ROUNDS[k + 1] ? ROUNDS[k + 1].ctx : `${r.ctx} ${word}`));
      });
    });

    const final = 'The cat sat on the warm rug and fell asleep.';
    S.beat('And so it goes, round after round: predict, pick a word, append it, predict again. Little by little, a complete sentence grows.', (b) => {
      b.with(A.fadeOut(roundBars[2], { dur: 0.4 }));
      const steps = ['The cat sat on the warm rug', 'The cat sat on the warm rug and', 'The cat sat on the warm rug and fell', 'The cat sat on the warm rug and fell asleep', final];
      steps.forEach((s, i) => b.at(0.8 + i * 0.6).with(A.setText(ctx, s)));
      b.at(0.8).with(A.setText(counter, '…'));
    });

    const loopArrow = S.arrow({ x1: 1440, y1: 380, x2: 1250, y2: 250, bend: -0.3, stroke: C.orange, sw: 5 });
    const loopLabel = S.text('append, then go again', { x: 1600, y: 420, size: 32, color: C.orange });
    const term = S.text('Feeding the output back in as the next input is called {blue:autoregressive} generation', { x: 960, y: 860, size: 38, color: C.ink2 });
    S.beat('Feeding what you just generated back in as the next input like this is called autoregressive generation. When you chat with a chatbot and watch the words pop out one by one, this is exactly what\'s happening.', (b) => {
      b.play(A.create(loopArrow), A.fadeIn(loopLabel), A.fadeOut(counter));
      b.cue('is called').write(term);
    }, { show: 'An orange loop arrow from the probability table back to the end of the sentence' });

    S.beat("As for how exactly to pick a word from the table, always the top one or a random draw, there's quite a lot to it. Episode eleven is all about that.", (b) => {
      b.cue('Episode eleven').indicate(loopLabel);
    });
  },
};
