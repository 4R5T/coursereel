// 第 7 集 · 注意力机制
import { hookScene, ideaScene, qkvScene } from './part1.js';
import { dotScene, scoresScene, scaleScene } from './part2.js';
import { maskScene, softmaxScene, valuesScene } from './part3.js';
import { formulaScene, headsScene, codeScene } from './part4.js';
import { costScene, windowScene, gqaScene, recapScene } from './part5.js';

export default {
  id: 'ref07',
  num: 7,
  title: '注意力机制',
  en: 'Attention',
  intro: '第七集，注意力机制。',
  next: '旋转位置编码 RoPE',
  scenes: [hookScene, ideaScene, qkvScene, dotScene, scoresScene, scaleScene, maskScene, softmaxScene, valuesScene, formulaScene, headsScene, codeScene, costScene, windowScene, gqaScene, recapScene],
};
