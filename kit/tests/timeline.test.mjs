import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Timeline, rel, evalTweens } from '../engine/timeline.js';
import { El } from '../engine/element.js';

// Fake element without DOM: records applied props.
function fakeEl(init = {}) {
  const el = new El({ scene: null, node: null, init });
  el.applied = [];
  el._applyChanged = (ch) => el.applied.push(ch);
  return el;
}

test('tween interpolates and holds after end; initial before start', () => {
  const tl = new Timeline();
  const el = fakeEl({ x: 10 });
  tl.tween(el, 'x', { to: 110, start: 1, dur: 2, ease: 'linear' });
  assert.equal(tl.valueAt(el, 'x', 0), 10);
  assert.equal(tl.valueAt(el, 'x', 2), 60);
  assert.equal(tl.valueAt(el, 'x', 5), 110);
  assert.equal(tl.end, 3);
});

test('later tweens continue from the value at their start (even if added out of order)', () => {
  const tl = new Timeline();
  const el = fakeEl({ x: 0 });
  tl.tween(el, 'x', { to: 50, start: 4, dur: 1, ease: 'linear' });
  tl.tween(el, 'x', { to: 100, start: 0, dur: 2, ease: 'linear' });
  assert.equal(tl.valueAt(el, 'x', 4.5), 75);
  assert.equal(tl.valueAt(el, 'x', 1), 50);
});

test('overlapping tween starts from interpolated value', () => {
  const tl = new Timeline();
  const el = fakeEl({ x: 0 });
  tl.tween(el, 'x', { to: 100, start: 0, dur: 2, ease: 'linear' });
  tl.tween(el, 'x', { to: 0, start: 1, dur: 1, ease: 'linear' });
  assert.equal(tl.valueAt(el, 'x', 1), 50);
  assert.equal(tl.valueAt(el, 'x', 1.5), 25);
});

test('relative specs resolve against current value', () => {
  const tl = new Timeline();
  const el = fakeEl({ y: 100 });
  tl.tween(el, 'y', { to: rel(20), start: 0, dur: 1, ease: 'linear' });
  tl.tween(el, 'y', { from: rel(-50), to: rel(0), start: 2, dur: 1, ease: 'linear' });
  assert.equal(tl.valueAt(el, 'y', 1), 120);
  assert.equal(tl.valueAt(el, 'y', 2), 70);
  assert.equal(tl.valueAt(el, 'y', 3), 120);
});

test('defaults: opacity 0 before any tween, draw 1, alias sw', () => {
  const tl = new Timeline();
  const el = fakeEl();
  assert.equal(tl.valueAt(el, 'opacity', 0), 0);
  assert.equal(tl.valueAt(el, 'draw', 0), 1);
  tl.tween(el, 'sw', { to: 5, start: 0, dur: 0 });
  assert.equal(tl.valueAt(el, 'stroke-width', 0), 5);
});

test('seek applies only changes and reports dirtiness; customs & updaters run', () => {
  const tl = new Timeline();
  const el = fakeEl({ x: 0, opacity: 1 });
  tl.tween(el, 'x', { to: 10, start: 0, dur: 1, ease: 'linear' });
  const seen = [];
  tl.custom(0.5, 1, (p) => seen.push(p));
  let ticks = 0;
  tl.updater(() => {
    ticks++;
    return false;
  }, 0, 0.75);
  assert.equal(tl.seek(0.5, [el]), true);
  assert.equal(tl.seek(2, [el]), true);
  assert.equal(tl.seek(2, [el]), false); // nothing changed, updater inactive
  assert.deepEqual(seen, [0, 1]);
  assert.equal(ticks, 1);
  // seeking back before the custom start resets it with p=0
  tl.seek(0, [el]);
  assert.equal(seen[seen.length - 1], 0);
  tl.invalidate([el]);
  assert.deepEqual(el.cur, {});
});

test('stateAt merges init and tracks; activeBetween', () => {
  const tl = new Timeline();
  const el = fakeEl({ x: 1, y: 2 });
  tl.tween(el, 'x', { to: 5, start: 1, dur: 1 });
  const s = tl.stateAt(el, 3);
  assert.equal(s.x, 5);
  assert.equal(s.y, 2);
  assert.equal(tl.activeBetween(0, 0.5), false);
  assert.equal(tl.activeBetween(0.5, 1.5), true);
});

test('invalid tweens throw', () => {
  const tl = new Timeline();
  assert.throws(() => tl.tween(null, 'x', { to: 1, start: 0 }), /invalid element/);
  assert.throws(() => tl.tween(fakeEl(), 'x', { to: 1, start: NaN }), /start must be a number/);
  const el = fakeEl({ html: 'a' });
  tl.tween(el, 'html', { to: rel(1), start: 0, dur: 1 });
  assert.throws(() => tl.valueAt(el, 'html', 0.5), /relative tween/);
});

test('evalTweens with zero-duration set', () => {
  const tws = [{ start: 1, dur: 0, f: 0, t: 7, ease: (p) => p }];
  assert.equal(evalTweens(tws, 1, 0.5, 3), 3);
  assert.equal(evalTweens(tws, 1, 1, 3), 7);
});

test('thereAndBack tweens return to the start value after they end', () => {
  const tl = new Timeline();
  const el = fakeEl({ scale: 1 });
  tl.tween(el, 'scale', { to: 1.5, start: 0, dur: 1, ease: 'thereAndBack' });
  assert.ok(Math.abs(tl.valueAt(el, 'scale', 0.5) - 1.5) < 1e-9);
  assert.equal(tl.valueAt(el, 'scale', 2), 1);
});
