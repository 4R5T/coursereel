// 第 0 集 · 语言模型在做什么 —— 系列序章（笔记里没有，补充的入门集）
import { hookScene, distScene, loopScene } from './part1.js';
import { tokenScene, bpeScene, numbersScene } from './part2.js';
import { trainScene, whyScene, baseChatScene, mapScene, recapScene } from './part3.js';

export default {
  id: 'ref00',
  num: 0,
  title: '语言模型在做什么',
  en: 'What does a language model do?',
  intro: '第零集，语言模型到底在做什么。',
  next: '神经元与多层感知机',
  scenes: [hookScene, distScene, loopScene, tokenScene, bpeScene, numbersScene, trainScene, whyScene, baseChatScene, mapScene, recapScene],
};
