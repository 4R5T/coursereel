// Episode 0 · What Does a Language Model Do? — English version of ep00 (series prologue)
import { hookScene, distScene, loopScene } from './part1.js';
import { tokenScene, bpeScene, numbersScene } from './part2.js';
import { trainScene, whyScene, baseChatScene, mapScene, recapScene } from './part3.js';

export default {
  id: 'ref00-en',
  lang: 'en',
  num: 0,
  title: 'What Does a Language Model Do?',
  intro: 'Episode zero: what does a language model actually do?',
  next: 'Neurons & MLPs',
  scenes: [hookScene, distScene, loopScene, tokenScene, bpeScene, numbersScene, trainScene, whyScene, baseChatScene, mapScene, recapScene],
};
