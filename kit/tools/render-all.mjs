#!/usr/bin/env node
// Render every episode whose sources changed since its MP4 was made (sequentially).
//   node tools/render-all.mjs [--force] [--only ep01,ep02] [--workers 4] [--lang en]
// Voiced episodes are checked with --timings so their exported script/subtitles keep real timing.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, parseArgs, listEpisodes, readCourse } from './lib.mjs';
import { moduleOf, configureCourse } from '../engine/theme.js';

const args = parseArgs(process.argv.slice(2));
const only = args.only ? String(args.only).split(',') : null;
const lang = String(args.lang || 'zh');
configureCourse(readCourse());
const defaultOut = lang === 'en' ? path.join(ROOT, 'out', 'en') : path.join(ROOT, 'out');
const outRootOf = (ep) => (moduleOf(ep) ? path.join(ROOT, moduleOf(ep).outDir) : defaultOut);
const eps = listEpisodes(lang).filter((d) => !only || only.includes(d));

const newest = (dir) =>
  Math.max(
    ...fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.js') || f === 'audio')
      .map((f) => fs.statSync(path.join(dir, f)).mtimeMs),
    ...['engine'].flatMap((d) => fs.readdirSync(path.join(ROOT, d)).map((f) => fs.statSync(path.join(ROOT, d, f)).mtimeMs))
  );

const results = [];
for (const ep of eps) {
  const dir = path.join(ROOT, 'episodes', ep);
  const prefix = `EP${ep.slice(2, 4)}-`;
  const outRoot = outRootOf(ep);
  const mp4 = fs.existsSync(outRoot) && fs.readdirSync(outRoot).find((f) => f.startsWith(prefix) && f.endsWith('.mp4') && !/_\d/.test(f));
  if (!args.force && mp4 && fs.statSync(path.join(outRoot, mp4)).mtimeMs > newest(dir)) {
    results.push(`${ep}: up to date (${mp4})`);
    continue;
  }
  console.log(`\n=== ${ep} ===`);
  const voiced = fs.existsSync(path.join(dir, 'audio', 'timings.json'));
  const chk = spawnSync('node', ['tools/check.mjs', ep, ...(voiced ? ['--timings'] : [])], { cwd: ROOT, encoding: 'utf8' });
  if (chk.status !== 0) {
    results.push(`${ep}: CHECK FAILED\n${chk.stdout.slice(-800)}${chk.stderr.slice(-800)}`);
    continue;
  }
  const r = spawnSync('node', ['tools/render.mjs', ep, '--workers', String(args.workers || 4)], { cwd: ROOT, stdio: 'inherit' });
  results.push(`${ep}: ${r.status === 0 ? 'rendered' : 'RENDER FAILED'}`);
}
console.log(`\n${results.join('\n')}`);
