import { test } from 'node:test';
import assert from 'node:assert/strict';
import { speechWeight, estimateSpeech, chunkSubtitle, cueFraction, displayLen } from '../engine/narration.js';

test('speechWeight counts CJK, latin words, digits and pauses', () => {
  assert.equal(speechWeight('你好'), 2);
  assert.ok(Math.abs(speechWeight('softmax') - 2.7) < 1e-9);
  assert.ok(speechWeight('你好，世界。') > 4);
  assert.ok(speechWeight('12') > 1.5);
  assert.equal(speechWeight(''), 0);
});

test('estimateSpeech is zero for empty text and grows with length', () => {
  assert.equal(estimateSpeech(''), 0);
  assert.equal(estimateSpeech('   '), 0);
  assert.ok(estimateSpeech('一二三四五六七八九十') > estimateSpeech('一二三'));
});

test('chunkSubtitle splits long narration and covers [0,1]', () => {
  const s = '语言模型做的事情其实非常简单，就是根据前面的文字，预测下一个词是什么。听起来简单，但要做好，需要模型理解语法、事实和推理。';
  const ch = chunkSubtitle(s, 20);
  assert.ok(ch.length >= 3);
  assert.equal(ch[0].f0, 0);
  assert.ok(Math.abs(ch[ch.length - 1].f1 - 1) < 1e-9);
  for (let i = 1; i < ch.length; i++) assert.ok(Math.abs(ch[i].f0 - ch[i - 1].f1) < 1e-9);
  for (const c of ch) {
    assert.ok(displayLen(c.text) <= 21, c.text);
    assert.ok(!/[，。]$/.test(c.text));
  }
  assert.deepEqual(chunkSubtitle(''), []);
});

test('chunkSubtitle hard-splits a clause without punctuation, keeping latin words whole', () => {
  const s = '这是一个没有任何标点符号但是非常非常长的句子里面还有 attention 这个词';
  const ch = chunkSubtitle(s, 12);
  assert.ok(ch.length >= 3);
  assert.ok(ch.some((c) => c.text.includes('attention')));
});

test('cueFraction locates substrings', () => {
  const s = '先看左边，再看右边。';
  assert.equal(cueFraction(s, '先'), 0);
  const f = cueFraction(s, '右边');
  assert.ok(f > 0.5 && f < 1);
  assert.ok(cueFraction(s, '看', 1) > cueFraction(s, '看', 0));
  assert.throws(() => cueFraction(s, '不存在'), /not found/);
});

test('English mode: sentences split on ". " but not inside numbers; subtitles stay word-whole', async () => {
  const { setLang } = await import('../engine/lang.js');
  setLang('en');
  try {
    const s = 'A language model does one simple thing. It predicts the next token, given everything before it. Pi is about 3.14, and a learning rate of 0.001 is common.';
    const ch = chunkSubtitle(s, 30);
    assert.ok(ch.length >= 3);
    assert.ok(ch.every((c) => !/\s$/.test(c.text) && !/^\s/.test(c.text)));
    assert.ok(ch.some((c) => c.text.includes('3.14')), 'decimal must not be split');
    assert.ok(ch.every((c) => !/[,.]$/.test(c.text)), 'trailing comma/period trimmed');
    assert.ok(Math.abs(ch[ch.length - 1].f1 - 1) < 1e-9);
    for (const c of ch) assert.ok(displayLen(c.text) <= 31, c.text);
    // a sentence-final period counts as a long pause; a decimal point does not
    assert.ok(speechWeight('Done. Next') > speechWeight('Done.Next'));
    assert.equal(speechWeight('3.14'), speechWeight('314'));
    // question marks are kept on screen
    assert.ok(chunkSubtitle('Why does this work so well? Let us find out together.', 14).some((c) => c.text.endsWith('?')));
  } finally {
    setLang('zh');
  }
});

test('Chinese mode is unchanged by the English rules', () => {
  const s = '学习率是 0.001。然后呢？我们继续——看下一步。';
  const ch = chunkSubtitle(s, 12);
  assert.ok(ch.length >= 2);
  assert.ok(ch.some((c) => c.text.includes('0.001')));
});
