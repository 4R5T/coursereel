import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clamp, lerp, ease, getEase, parseColor, mixColor, interpolate, smoothPath, polyPath, fmtSrtTime, rng, softmax, withAlpha } from '../engine/util.js';

test('clamp and lerp', () => {
  assert.equal(clamp(2), 1);
  assert.equal(clamp(-1), 0);
  assert.equal(clamp(5, 0, 10), 5);
  assert.equal(lerp(0, 10, 0.25), 2.5);
});

test('easings hit endpoints', () => {
  for (const [name, f] of Object.entries(ease)) {
    if (name === 'thereAndBack') {
      assert.ok(Math.abs(f(0)) < 1e-9 && Math.abs(f(1)) < 1e-9 && Math.abs(f(0.5) - 1) < 1e-9);
      continue;
    }
    assert.ok(Math.abs(f(0)) < 1e-9, `${name}(0)`);
    assert.ok(Math.abs(f(1) - 1) < 1e-9, `${name}(1)`);
  }
  assert.throws(() => getEase('nope'), /unknown ease/);
  assert.equal(getEase(undefined), ease.smooth);
});

test('parseColor handles hex, short hex, rgb(a), names, invalid', () => {
  assert.deepEqual(parseColor('#ff0000'), [255, 0, 0, 1]);
  assert.deepEqual(parseColor('#0f0'), [0, 255, 0, 1]);
  assert.deepEqual(parseColor('rgba(1,2,3,0.5)'), [1, 2, 3, 0.5]);
  assert.deepEqual(parseColor('none'), [0, 0, 0, 0]);
  assert.equal(parseColor('#12'), null);
  assert.equal(parseColor('banana'), null);
  assert.equal(parseColor(42), null);
});

test('mixColor interpolates and keeps rgb when fading from transparent', () => {
  assert.equal(mixColor('#000000', '#ffffff', 0.5), 'rgb(128,128,128)');
  assert.equal(mixColor('none', '#ff0000', 0.5), 'rgba(255,0,0,0.5)');
  assert.equal(mixColor('foo', '#fff', 0.3), 'foo');
  assert.equal(withAlpha('#ff0000', 0.25), 'rgba(255,0,0,0.25)');
});

test('interpolate numbers, arrays, colors, paths, and steps others', () => {
  assert.equal(interpolate(0, 10, 0.5), 5);
  assert.deepEqual(interpolate([0, 0], [10, 20], 0.5), [5, 10]);
  assert.equal(interpolate('#000', '#fff', 1), '#fff');
  assert.equal(interpolate('M0 0 L10 10', 'M10 10 L20 20', 0.5), 'M5 5 L15 15');
  assert.equal(interpolate('M0 0', 'M0 0 L1 1', 0.5), 'M0 0');
  assert.equal(interpolate('abc', 'xyz', 0.5), 'abc');
  assert.equal(interpolate('abc', 'xyz', 1), 'xyz');
  assert.equal(interpolate(1, 2, 0), 1);
});

test('path builders', () => {
  assert.equal(polyPath([[0, 0], [1, 2]]), 'M0 0 L1 2');
  assert.equal(polyPath([[0, 0], [1, 2]], true), 'M0 0 L1 2 Z');
  assert.equal(polyPath([]), '');
  assert.match(smoothPath([[0, 0], [10, 0], [20, 10]]), /^M0 0 C/);
  assert.equal(smoothPath([[0, 0]]), '');
});

test('fmtSrtTime, rng determinism, softmax', () => {
  assert.equal(fmtSrtTime(3723.5), '01:02:03,500');
  const a = rng(7);
  const b = rng(7);
  assert.equal(a(), b());
  const p = softmax([1, 2, 3]);
  assert.ok(Math.abs(p.reduce((x, y) => x + y, 0) - 1) < 1e-12);
  assert.ok(p[2] > p[1] && p[1] > p[0]);
  const hot = softmax([1, 2, 3], 100);
  assert.ok(Math.abs(hot[0] - hot[2]) < 0.01);
});
