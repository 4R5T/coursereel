// ep00-en part 2: tokens → BPE → everything becomes numbers
export const tokenScene = {
  id: 'tokens',
  title: 'What counts as a "word"? Tokens',
  build(S) {
    const { C, A } = S;
    const q = S.text('Wait, what exactly is "a word"?', { x: 960, y: 170, size: 50, weight: 600 });
    const en = S.text('Language models are unbelievable', { x: 960, y: 300, size: 56, font: 'serif' });
    const enT = S.tokens(['Language', 'models', 'are', 'un', 'believ', 'able'], { x: 960, y: 430, size: 42, childrenHidden: true });
    const ids = [14126, 4981, 389, 555, 6667, 540];
    const idTexts = enT.chips.map((c, i) => S.text(String(ids[i]), { x: c.boxAt(0).cx, y: 520, size: 30, color: C.muted, font: 'mono' }));
    const idNote = S.text('(IDs are just for illustration; every model has its own vocabulary)', { x: 960, y: 580, size: 28, color: C.muted });

    S.beat('But hold on. We keep saying "the next word". What exactly counts as a word here?', (b) => {
      b.write(q);
    });

    S.beat("Language models don't work with letters or whole words directly. They work with little chunks of text called tokens.", (b) => {
      b.write(en);
      b.cue('tokens').play(A.lag(enT.chips.map((c) => A.fadeIn(c, { shift: [0, 18] })), { lag: 0.25 }));
    }, { show: 'The English sentence is cut into 6 colored chips' });

    S.beat('In this sentence, common words like "models" and "are" get one token each, while a rarer, longer word like "unbelievable" is split into three pieces: un, believ, and able.', (b) => {
      b.cue('"models"').with(A.indicate(enT.chips[1], { scale: 1.15 }));
      b.cue('"are"').with(A.indicate(enT.chips[2], { scale: 1.15 }));
      b.cue('"unbelievable"').play(A.lag([3, 4, 5].map((i) => A.indicate(enT.chips[i], { scale: 1.18 })), { lag: 0.4 }));
    });

    S.beat('Every token has a fixed ID number in the vocabulary. What the model actually sees is this sequence of numbers.', (b) => {
      b.play(A.lag(idTexts.map((t) => A.fadeIn(t, { shift: [0, -12] })), { lag: 0.2 }));
      b.fadeIn(idNote);
    });

    const zh = S.text('我喜欢大语言模型', { x: 960, y: 690, size: 52, cjkOk: true });
    const zhT = S.tokens(['我', '喜欢', '大', '语言', '模型'], { x: 960, y: 800, size: 42, childrenHidden: true, colors: [1, 2, 3, 4, 0], cjkOk: true });
    const gloss = S.text('"I like large language models"', { x: 960, y: 880, size: 28, color: C.muted, italic: true });
    S.beat('Other languages work the same way. In Chinese, for example, a token can be a single character, or a common word, like the words for "like", "language", and "model".', (b) => {
      b.write(zh);
      b.play(A.lag(zhT.chips.map((c) => A.fadeIn(c, { shift: [0, 18] })), { lag: 0.25 }), A.fadeIn(gloss));
    });

    S.beat("Exactly how text gets split up depends on each model's own tokenizer.", (b) => {
      b.cue('tokenizer').play(A.circumscribe(zhT, { dur: 1.4 }));
    });

    const vocabT = S.text('Vocabulary size', { x: 960, y: 270, size: 46, weight: 600 });
    const g2 = S.text('GPT-2', { x: 700, y: 400, size: 40, color: C.ink2 });
    const g2n = S.text('0', { x: 700, y: 480, size: 64, weight: 700, color: C.blue });
    const l3 = S.text('Llama 3', { x: 1220, y: 400, size: 40, color: C.ink2 });
    const l3n = S.text('0', { x: 1220, y: 480, size: 64, weight: 700, color: C.purple });
    const vocabNote = S.text('The model\'s "dictionary" is fixed: it can only choose from these tokens', { x: 960, y: 640, size: 36, color: C.ink2 });
    const fmt = (v) => Math.round(v).toLocaleString('en-US');
    S.beat('All the tokens together make up the vocabulary. The early GPT-2 had a vocabulary of 50,257 tokens. The later Llama 3 has more than 128,000.', (b) => {
      b.clear();
      b.write(vocabT);
      b.play(A.fadeIn(g2), A.fadeIn(l3), A.add(g2n), A.add(l3n));
      b.cue('50,257').countTo(g2n, 50257, { fmt, dur: 1.6 });
      b.cue('128,000').countTo(l3n, 128256, { fmt, dur: 1.6 });
    }, { show: 'Two counters roll up: 50,257 and 128,256' });

    S.beat('So that probability table from before, to be precise, gives a probability to every single token in the vocabulary.', (b) => {
      b.write(vocabNote);
    });
  },
};

// BPE toy example (Sennrich et al.): low×5, lower×2, newest×6, widest×3
const WORDS = [
  { n: 5, steps: [['l', 'o', 'w'], ['l', 'o', 'w'], ['l', 'o', 'w'], ['lo', 'w'], ['low']] },
  { n: 2, steps: [['l', 'o', 'w', 'e', 'r'], ['l', 'o', 'w', 'e', 'r'], ['l', 'o', 'w', 'e', 'r'], ['lo', 'w', 'e', 'r'], ['low', 'e', 'r']] },
  { n: 6, steps: [['n', 'e', 'w', 'e', 's', 't'], ['n', 'e', 'w', 'es', 't'], ['n', 'e', 'w', 'est'], ['n', 'e', 'w', 'est'], ['n', 'e', 'w', 'est']] },
  { n: 3, steps: [['w', 'i', 'd', 'e', 's', 't'], ['w', 'i', 'd', 'es', 't'], ['w', 'i', 'd', 'est'], ['w', 'i', 'd', 'est'], ['w', 'i', 'd', 'est']] },
];
const MERGES = [
  { rule: 'e + s → es', count: '6 + 3 = 9 times', pair: ['e', 's'] },
  { rule: 'es + t → est', count: '6 + 3 = 9 times', pair: ['es', 't'] },
  { rule: 'l + o → lo', count: '5 + 2 = 7 times', pair: ['l', 'o'] },
  { rule: 'lo + w → low', count: '5 + 2 = 7 times', pair: ['lo', 'w'] },
];

function pairIndex(toks, pair) {
  for (let i = 0; i < toks.length - 1; i++) if (toks[i] === pair[0] && toks[i + 1] === pair[1]) return i;
  return -1;
}

export const bpeScene = {
  id: 'bpe',
  title: 'Where the vocabulary comes from: BPE',
  build(S) {
    const { C, A } = S;
    const ROW_Y = [300, 420, 540, 660];
    const ROW_X = 620;
    const mkRow = (toks, y, hi = -1) =>
      S.tokens(toks, { x: ROW_X, y, size: 40, mono: true, colors: toks.map((_, i) => (hi >= 0 && (i === hi || i === hi + 1) ? C.orange : C.blue)) });
    const plain = WORDS.map((w, i) => w.steps.map((st) => mkRow(st, ROW_Y[i])));
    const hl = WORDS.map((w, i) => MERGES.map((m, k) => mkRow(w.steps[k], ROW_Y[i], pairIndex(w.steps[k], m.pair))));
    const counts = WORDS.map((w, i) => S.text(`× ${w.n}`, { x: 1010, y: ROW_Y[i], size: 36, color: C.muted, anchor: 'left' }));
    const title = S.text('A tiny corpus: how often each word appears', { x: 620, y: 180, size: 34, color: C.ink2 });
    const mTitle = S.text('Merge rules learned', { x: 1500, y: 180, size: 36, color: C.ink2, weight: 600 });
    const panel = S.rect({ x: 1500, y: 480, w: 520, h: 520, rx: 18, fill: '#FFFFFF', stroke: C.faint, sw: 2 });
    const rules = MERGES.map((m, i) => S.text(`${i + 1}.  \`${m.rule}\``, { x: 1290, y: 285 + i * 112, size: 36, anchor: 'left' }));
    const ruleCounts = MERGES.map((m, i) => S.text(`side by side ${m.count}`, { x: 1340, y: 285 + i * 112 + 44, size: 26, color: C.muted, anchor: 'left' }));

    S.beat('So where does the vocabulary come from? The most common method is called BPE, byte pair encoding. The idea is simple: chunks that often show up side by side get merged into a new token.', (b) => {
      b.write(title);
      b.play(...plain.map((r) => A.fadeIn(r[0])), ...counts.map((c) => A.fadeIn(c)));
      b.cue('chunks that often').play(A.fadeIn(panel), A.write(mTitle));
    }, { show: 'Four words split into single letters on the left; an empty "merge rules" panel on the right' });

    S.beat('Here\'s a tiny example. In our corpus, "low" appears five times, "lower" twice, "newest" six times, and "widest" three times. To start, every word is split into single letters.', (b) => {
      counts.forEach((c, i) => b.cue(['five times', 'twice', 'six times', 'three times'][i]).with(A.indicate(c, { scale: 1.2 })));
    });

    const says = [
      'Now we count which two neighboring pieces appear together most often. E and S: six times in "newest", three in "widest", nine in total. That\'s the most. So we merge E and S into "es", and write down our first rule.',
      'Count again. Now "es" and T sit side by side nine times, so they merge into "est".',
      'Next come L and O: seven times across "low" and "lower". They merge into "lo".',
      'Then "lo" and W merge into "low". Look: "low", a common word, has become a single, complete token.',
    ];
    MERGES.forEach((m, k) => {
      S.beat(says[k], (b) => {
        const all = WORDS.map((_, i) => i);
        const changed = all.filter((i) => WORDS[i].steps[k].join('|') !== WORDS[i].steps[k + 1].join('|'));
        // 1) colour the pair in every row, 2) circle each occurrence, 3) merge
        b.play(...all.flatMap((i) => [A.remove(plain[i][k]), A.add(hl[i][k])]));
        const boxes = all
          .map((i) => ({ row: hl[i][k], j: pairIndex(WORDS[i].steps[k], m.pair) }))
          .filter((o) => o.j >= 0)
          .map((o) => S.unionBox([o.row.chips[o.j].boxAt(b.now), o.row.chips[o.j + 1].boxAt(b.now)]));
        b.play(...boxes.map((bx) => A.circumscribe(bx, { scene: S.scene, color: C.orange, dur: 1.3, pad: 8 })));
        b.play(
          ...changed.map((i) => A.transformTo(hl[i][k], plain[i][k + 1], { dur: 0.9 })),
          ...all.filter((i) => !changed.includes(i)).flatMap((i) => [A.remove(hl[i][k]), A.add(plain[i][k + 1])]),
          { dur: 0.9 }
        );
        b.play(A.write(rules[k]), A.fadeIn(ruleCounts[k]));
      });
    });

    const big = S.text('Real tokenizers repeat this tens of thousands of times over huge amounts of text', { x: 960, y: 860, size: 34, color: C.ink2 });
    S.beat('A real tokenizer does exactly this, counting and merging, tens of thousands of times over a mountain of text, until the vocabulary reaches the size it wants.', (b) => {
      b.write(big);
    });

    S.beat('This way, common words become whole tokens, while rare words get split into a few common pieces. No matter how strange a word is, the model can always spell it out from these pieces.', (b) => {
      b.cue('rare words').play(A.indicate(plain[1][4], { scale: 1.1 }));
    });
  },
};

export const numbersScene = {
  id: 'numbers',
  title: 'To the model, everything is numbers',
  build(S) {
    const { C, A } = S;
    const tok = S.box('cat', { x: 150, y: 480, size: 44, fill: C.blueL, stroke: C.blue });
    const id = S.text('ID 9246', { x: 150, y: 590, size: 28, color: C.muted, font: 'mono' });
    const vecVals = [[0.8], [-1.2], [0.3], [2.1], [-0.4], [0.9]];
    const vec = S.matrix({ x: 360, y: 480, rows: 6, cols: 1, values: vecVals, cell: 52, size: 22 });
    const vecLab = S.text('a list of numbers\n(a vector)', { x: 360, y: 720, size: 26, color: C.ink2 });
    const net = S.box('Transformer\n(episodes 6–10)', { x: 700, y: 480, w: 310, h: 230, fill: C.purpleL, stroke: C.purple, size: 36, weight: 600 });
    const logitVals = [[3.1], [0.2], [-1.0], [1.7], [0.4], [-2.2]];
    const logits = S.matrix({ x: 1040, y: 480, rows: 6, cols: 1, values: logitVals, cell: 52, size: 22 });
    const logLab = S.text('one score\nper token', { x: 1040, y: 720, size: 26, color: C.ink2 });
    const sm = S.box('softmax', { x: 1240, y: 480, size: 32, fill: C.orangeL, stroke: C.orange });
    const probs = S.bars({ x0: 1480, y0: 640, w: 300, h: 320, labels: ['on', 'in', 'by', 'up', 'at', 'to'], values: S.util.softmax([3.1, 0.2, -1.0, 1.7, 0.4, -2.2]), horizontal: true, labelSize: 26, valueSize: 22, colors: [C.orange, C.blue, C.blue, C.blue, C.blue, C.blue] });
    const arrows = [
      [215, 480, 310, 480],
      [410, 480, 540, 480],
      [860, 480, 990, 480],
      [1090, 480, 1165, 480],
      [1318, 480, 1400, 480],
    ].map(([x1, y1, x2, y2]) => S.arrow({ x1, y1, x2, y2, stroke: C.ink2, sw: 3, head: 14 }));

    S.beat('One last key point: the model can really only do math. Everything it handles is numbers.', (b) => {
      b.fadeIn(tok);
      b.fadeIn(id);
    });

    S.beat("Each token's ID is first turned into a long list of numbers, called a vector. You can think of it as that token's coordinates in a high-dimensional space.", (b) => {
      b.create(arrows[0]);
      b.write(vec);
      b.fadeIn(vecLab);
    }, { show: '"cat" → a column of colored number cells' });

    S.beat('These vectors go through one giant mathematical function, the Transformer, which in the end computes a score for every token in the vocabulary.', (b) => {
      b.create(arrows[1]);
      b.fadeIn(net, { scale: 0.8 });
      b.create(arrows[2]);
      b.write(logits);
      b.fadeIn(logLab);
    });

    S.beat('Then an operation called softmax turns those scores into probabilities that add up to one. And that gives us the probability table we saw earlier.', (b) => {
      b.create(arrows[3]);
      b.fadeIn(sm);
      b.create(arrows[4]);
      b.fadeIn(probs);
    });

    S.beat('Every step of this pipeline is something this series will take apart. For today, just remember the overall shape.', (b) => {
      b.play(A.circumscribe({ x: 90, y: 290, w: 1760, h: 480 }, { scene: S.scene, dur: 2, color: C.purple }));
    });
  },
};
