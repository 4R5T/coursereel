// End-to-end: build the smoke episode in headless Chromium and check exports.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

test('smoke episode builds without browser errors or layout warnings', { timeout: 180000 }, () => {
  const out = execFileSync('node', ['tools/check.mjs', 'smoke'], { encoding: 'utf8' });
  assert.match(out, /no layout warnings/);
  assert.doesNotMatch(out, /browser error/);
  const seg = JSON.parse(fs.readFileSync('episodes/smoke/tts_segments.json', 'utf8'));
  assert.ok(seg.segments.length >= 8);
  assert.ok(fs.readFileSync('episodes/smoke/subtitles.srt', 'utf8').includes('-->'));
});
