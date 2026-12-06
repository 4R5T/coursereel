// ep00 part 2: token → BPE → 一切都变成数字
export const tokenScene = {
  id: 'tokens',
  title: '“词”到底是什么：token',
  build(S) {
    const { C, A } = S;
    const q = S.text('等等，“一个词”到底是什么？', { x: 960, y: 170, size: 50, weight: 600 });
    const en = S.text('Language models are unbelievable', { x: 960, y: 300, size: 56, font: 'serif' });
    const enT = S.tokens(['Language', 'models', 'are', 'un', 'believ', 'able'], { x: 960, y: 430, size: 42, childrenHidden: true });
    const ids = [14126, 4981, 389, 555, 6667, 540];
    const idTexts = enT.chips.map((c, i) => S.text(String(ids[i]), { x: c.boxAt(0).cx, y: 520, size: 30, color: C.muted, font: 'mono' }));
    const idNote = S.text('（编号仅为示意，不同模型的词表不同）', { x: 960, y: 580, size: 28, color: C.muted });

    S.beat('不过，我们一直说“下一个词”，这里的“词”到底是什么？', (b) => {
      b.write(q);
    });

    S.beat('语言模型并不直接处理字或单词，而是处理一种叫 token 的小片段，中文常叫“词元”。', (b) => {
      b.write(en);
      b.cue('token').play(A.lag(enT.chips.map((c) => A.fadeIn(c, { shift: [0, 18] })), { lag: 0.25 }));
    }, { show: '英文句子被切成 6 个彩色小块' });

    S.beat('比如这句英文，常见的词像 models、are 各自是一个 token；而不常见的长词 unbelievable，会被拆成 un、believ、able 三块。', (b) => {
      b.cue('models').with(A.indicate(enT.chips[1], { scale: 1.15 }));
      b.cue('are').with(A.indicate(enT.chips[2], { scale: 1.15 }));
      b.cue('unbelievable').play(A.lag([3, 4, 5].map((i) => A.indicate(enT.chips[i], { scale: 1.18 })), { lag: 0.4 }));
    });

    S.beat('每个 token 在词表里都有一个固定的编号。模型真正看到的，其实是这串数字。', (b) => {
      b.play(A.lag(idTexts.map((t) => A.fadeIn(t, { shift: [0, -12] })), { lag: 0.2 }));
      b.fadeIn(idNote);
    });

    const zh = S.text('我喜欢大语言模型', { x: 960, y: 690, size: 52 });
    const zhT = S.tokens(['我', '喜欢', '大', '语言', '模型'], { x: 960, y: 800, size: 42, childrenHidden: true, colors: [1, 2, 3, 4, 0] });
    S.beat('中文也一样。一个 token 可能是一个字，也可能是一个常见的词，比如“喜欢”、“语言”、“模型”。', (b) => {
      b.write(zh);
      b.play(A.lag(zhT.chips.map((c) => A.fadeIn(c, { shift: [0, 18] })), { lag: 0.25 }));
    });

    S.beat('具体怎么切，取决于每个模型自己的分词器，英文里叫 tokenizer。', (b) => {
      b.cue('tokenizer').play(A.circumscribe(zhT, { dur: 1.4 }));
    });

    const vocabT = S.text('词表大小', { x: 960, y: 270, size: 46, weight: 600 });
    const g2 = S.text('GPT-2', { x: 700, y: 400, size: 40, color: C.ink2 });
    const g2n = S.text('0', { x: 700, y: 480, size: 64, weight: 700, color: C.blue });
    const l3 = S.text('Llama 3', { x: 1220, y: 400, size: 40, color: C.ink2 });
    const l3n = S.text('0', { x: 1220, y: 480, size: 64, weight: 700, color: C.purple });
    const vocabNote = S.text('模型的“字典”是固定的：它只能从这几万到十几万个 token 里挑', { x: 960, y: 640, size: 36, color: C.ink2 });
    const fmt = (v) => Math.round(v).toLocaleString('en-US');
    S.beat('所有 token 合在一起，叫做词表。早期的 GPT-2，词表有五万零二百五十七个 token；后来的 Llama 3，有十二万八千多个。', (b) => {
      b.clear();
      b.write(vocabT);
      b.play(A.fadeIn(g2), A.fadeIn(l3), A.add(g2n), A.add(l3n));
      b.cue('五万').countTo(g2n, 50257, { fmt, dur: 1.6 });
      b.cue('十二万').countTo(l3n, 128256, { fmt, dur: 1.6 });
    }, { show: '两个数字滚动：50,257 和 128,256' });

    S.beat('所以前面那张概率表，准确地说，是给词表里的每一个 token 都配一个概率。', (b) => {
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
  { rule: 'e + s → es', count: '6 + 3 = 9 次', pair: ['e', 's'] },
  { rule: 'es + t → est', count: '6 + 3 = 9 次', pair: ['es', 't'] },
  { rule: 'l + o → lo', count: '5 + 2 = 7 次', pair: ['l', 'o'] },
  { rule: 'lo + w → low', count: '5 + 2 = 7 次', pair: ['lo', 'w'] },
];

function pairIndex(toks, pair) {
  for (let i = 0; i < toks.length - 1; i++) if (toks[i] === pair[0] && toks[i + 1] === pair[1]) return i;
  return -1;
}

export const bpeScene = {
  id: 'bpe',
  title: '词表是怎么来的：BPE',
  build(S) {
    const { C, A } = S;
    const ROW_Y = [300, 420, 540, 660];
    const ROW_X = 620;
    const mkRow = (toks, y, hi = -1) =>
      S.tokens(toks, { x: ROW_X, y, size: 40, mono: true, colors: toks.map((_, i) => (hi >= 0 && (i === hi || i === hi + 1) ? C.orange : C.blue)) });
    const plain = WORDS.map((w, i) => w.steps.map((st) => mkRow(st, ROW_Y[i])));
    const hl = WORDS.map((w, i) => MERGES.map((m, k) => mkRow(w.steps[k], ROW_Y[i], pairIndex(w.steps[k], m.pair))));
    const counts = WORDS.map((w, i) => S.text(`× ${w.n}`, { x: 1010, y: ROW_Y[i], size: 36, color: C.muted, anchor: 'left' }));
    const title = S.text('一个小语料：每个词出现了几次', { x: 620, y: 180, size: 36, color: C.ink2 });
    const mTitle = S.text('学到的合并规则', { x: 1500, y: 180, size: 36, color: C.ink2, weight: 600 });
    const panel = S.rect({ x: 1500, y: 480, w: 520, h: 520, rx: 18, fill: '#FFFFFF', stroke: C.faint, sw: 2 });
    const rules = MERGES.map((m, i) => S.text(`${i + 1}.  \`${m.rule}\``, { x: 1290, y: 285 + i * 112, size: 36, anchor: 'left' }));
    const ruleCounts = MERGES.map((m, i) => S.text(`相邻出现 ${m.count}`, { x: 1340, y: 285 + i * 112 + 44, size: 26, color: C.muted, anchor: 'left' }));

    S.beat('那词表又是怎么来的？最常用的方法叫 BPE，字节对编码。它的想法很朴素：经常挨在一起出现的片段，就把它们合并成一个新 token。', (b) => {
      b.write(title);
      b.play(...plain.map((r) => A.fadeIn(r[0])), ...counts.map((c) => A.fadeIn(c)));
      b.cue('经常').play(A.fadeIn(panel), A.write(mTitle));
    }, { show: '左边四个词被拆成单个字母，右边是空的“合并规则”面板' });

    S.beat('看这个小例子：语料里有 low 出现五次，lower 两次，newest 六次，widest 三次。一开始，每个词都被拆成单个字母。', (b) => {
      counts.forEach((c, i) => b.cue(['五次', '两次', '六次', '三次'][i]).with(A.indicate(c, { scale: 1.2 })));
    });

    const says = [
      '我们数一数哪两个相邻的片段一起出现得最多。e 和 s：newest 里出现六次，widest 里三次，一共九次，最多。于是把 e s 合并成 es，记下第一条规则。',
      '再数一遍。现在 es 和 t 一共挨在一起九次，合并成 est。',
      '接着是 l 和 o，在 low 和 lower 里一共七次，合并成 lo。',
      '然后 lo 和 w 合并成 low。你看，low 这个常见的词，已经变成了一个完整的 token。',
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

    const big = S.text('真实的分词器：在海量文本上重复几万次，直到词表达到想要的大小', { x: 960, y: 860, size: 34, color: C.ink2 });
    S.beat('真实的分词器就是在海量文本上，把这个“数一数、合并一下”重复几万次，直到词表达到想要的大小。', (b) => {
      b.write(big);
    });

    S.beat('这样一来，常见的词会变成完整的 token，生僻的词则被拆成几块常见的片段。无论遇到多奇怪的词，模型都能用这些片段把它拼出来。', (b) => {
      b.cue('生僻').play(A.indicate(plain[1][4], { scale: 1.1 }));
    });
  },
};

export const numbersScene = {
  id: 'numbers',
  title: '在模型眼里，一切都是数字',
  build(S) {
    const { C, A } = S;
    const tok = S.box('猫', { x: 150, y: 480, size: 48, fill: C.blueL, stroke: C.blue });
    const id = S.text('编号 3797', { x: 150, y: 590, size: 28, color: C.muted, font: 'mono' });
    const vecVals = [[0.8], [-1.2], [0.3], [2.1], [-0.4], [0.9]];
    const vec = S.matrix({ x: 360, y: 480, rows: 6, cols: 1, values: vecVals, cell: 52, size: 22 });
    const vecLab = S.text('一串数字\n（向量）', { x: 360, y: 720, size: 28, color: C.ink2 });
    const net = S.box('Transformer\n（第 6–10 集）', { x: 700, y: 480, w: 310, h: 230, fill: C.purpleL, stroke: C.purple, size: 38, weight: 600 });
    const logitVals = [[3.1], [0.2], [-1.0], [1.7], [0.4], [-2.2]];
    const logits = S.matrix({ x: 1040, y: 480, rows: 6, cols: 1, values: logitVals, cell: 52, size: 22 });
    const logLab = S.text('每个 token\n一个分数', { x: 1040, y: 720, size: 28, color: C.ink2 });
    const sm = S.box('softmax', { x: 1240, y: 480, size: 32, fill: C.orangeL, stroke: C.orange });
    const probs = S.bars({ x0: 1450, y0: 640, w: 330, h: 320, labels: ['上', '里', '下', '旁', '边', '前'], values: S.util.softmax([3.1, 0.2, -1.0, 1.7, 0.4, -2.2]), horizontal: true, labelSize: 26, valueSize: 22, colors: [C.orange, C.blue, C.blue, C.blue, C.blue, C.blue] });
    const arrows = [
      [215, 480, 310, 480],
      [410, 480, 540, 480],
      [860, 480, 990, 480],
      [1090, 480, 1165, 480],
      [1318, 480, 1390, 480],
    ].map(([x1, y1, x2, y2]) => S.arrow({ x1, y1, x2, y2, stroke: C.ink2, sw: 3, head: 14 }));

    S.beat('最后还有一个关键点：模型其实只会做数学运算，它处理的全都是数字。', (b) => {
      b.fadeIn(tok);
      b.fadeIn(id);
    });

    S.beat('每个 token 的编号，会先被换成一长串数字，叫做向量。你可以把它想成这个 token 在一个高维空间里的坐标。', (b) => {
      b.create(arrows[0]);
      b.write(vec);
      b.fadeIn(vecLab);
    }, { show: '“猫”→ 一列彩色数字格子' });

    S.beat('这些向量经过一个巨大的数学函数，也就是 Transformer，最后对词表里的每一个 token 都算出一个分数。', (b) => {
      b.create(arrows[1]);
      b.fadeIn(net, { scale: 0.8 });
      b.create(arrows[2]);
      b.write(logits);
      b.fadeIn(logLab);
    });

    S.beat('再用一个叫 softmax 的操作，把这些分数变成加起来等于一的概率。就得到了我们前面看到的那张概率表。', (b) => {
      b.create(arrows[3]);
      b.fadeIn(sm);
      b.create(arrows[4]);
      b.fadeIn(probs);
    });

    S.beat('这条流水线里的每一个环节，都是这个系列要拆开讲的内容。今天先记住整体的样子就好。', (b) => {
      b.play(A.circumscribe({ x: 90, y: 290, w: 1760, h: 480 }, { scene: S.scene, dur: 2, color: C.purple }));
    });
  },
};
