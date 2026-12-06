import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forTTS } from '../tools/pronounce.mjs';

test('English respellings apply to whole words only', () => {
  assert.equal(forTTS('The KV cache, GPT-2 and ChatGPT.', 'en'), 'The K V cache, G-P-T-2 and ChatGPT.');
  assert.equal(forTTS('tanh, SwiGLU and GELU', 'en'), 'tanch, Swish G L U and G E L U');
  assert.equal(forTTS('With μP or mu P', 'en'), 'With mew pee or mew pee');
  assert.equal(forTTS('KVs and GRPOx stay', 'en'), 'KVs and GRPOx stay');
  assert.equal(forTTS('Qwen2-VL and Qwen2.5-VL use M-RoPE', 'en'), 'Qwen 2 V L and Qwen 2.5 V L use em-rope');
  assert.equal(forTTS('GPipe, well, ell', 'en'), 'Gee-pipe, well, L');
});

test('Chinese text is passed through unchanged', () => {
  assert.equal(forTTS('KV 缓存和 GPT-2', 'zh'), 'KV 缓存和 GPT-2');
});
