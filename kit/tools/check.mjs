#!/usr/bin/env node
// Validate an episode and export its script / subtitles / TTS segments.
//   node tools/check.mjs ep00            # build + lint + export
//   node tools/check.mjs ep00 --snap     # also screenshot the end of every beat + contact sheets
//   node tools/check.mjs ep00 --at 12.5,40  # screenshot specific times
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, startServer, launch, openEpisode, episodeDir, parseArgs, fmt } from './lib.mjs';
import { writeExports } from './export.mjs';

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const ep = args._[0];
  if (!ep) throw new Error('usage: node tools/check.mjs <ep> [--snap] [--at t1,t2] [--scene id]');
  const dir = episodeDir(ep);
  const { server, port } = await startServer();
  const browser = await launch();
  try {
    const { page, errors } = await openEpisode(browser, port, ep, { estimate: !args.timings });
    const meta = await page.evaluate(() => window.__ENGINE.meta());
    printTable(meta);
    // lint at the end of every beat
    const warns = [];
    for (const sc of meta.scenes) {
      for (const b of sc.beats) {
        const t = b.start + b.dur - 0.08;
        const r = await page.evaluate((tt) => window.__ENGINE.lint(tt), t);
        for (const w of r.warns) warns.push(`[${b.id} @${fmt(t)}] ${w}`);
      }
    }
    const longSay = meta.scenes.flatMap((s) => s.beats).filter((b) => b.sayDur > 22);
    if (meta.lang === 'en') {
      for (const b of meta.scenes.flatMap((s) => s.beats)) {
        if (/[\u3400-\u9fff\u3000-\u303f\uff01-\uff5e]/.test(b.say)) warns.push(`[${b.id}] Chinese characters in English narration: "${b.say.slice(0, 60)}"`);
      }
    }
    for (const b of longSay) warns.push(`[${b.id}] narration is long (${b.sayDur.toFixed(1)}s) — split the beat so visuals keep pace`);
    writeExports(dir, meta);
    if (args.snap || args.at) await snapshots(page, ep, meta, { ...args, __port: port, __browser: browser });
    if (errors.length) {
      console.log(`\n✗ ${errors.length} browser error(s):`);
      for (const e of [...new Set(errors)]) console.log('  ' + e);
    }
    console.log(warns.length ? `\n⚠ ${warns.length} layout warning(s):` : '\n✓ no layout warnings');
    for (const w of [...new Set(warns)]) console.log('  ' + w);
    console.log(`\nexported: episodes/${ep}/script.md, subtitles.srt, tts_segments.json, tts_script.txt`);
    process.exitCode = errors.length ? 1 : 0;
  } finally {
    await browser.close();
    server.close();
  }
}

function printTable(meta) {
  console.log(`\n${meta.id} · #${meta.num} ${meta.title} — total ${fmt(meta.duration)} (${meta.duration.toFixed(1)}s)`);
  for (const sc of meta.scenes) {
    const chars = sc.beats.reduce((a, b) => a + b.say.length, 0);
    console.log(`  ${fmt(sc.start)}  ${sc.id.padEnd(18)} ${sc.duration.toFixed(1).padStart(6)}s  ${String(sc.beats.length).padStart(3)} beats  ${String(chars).padStart(5)} chars  ${sc.title}`);
  }
}

async function snapshots(page, ep, meta, args) {
  const out = path.join(ROOT, 'out', 'snapshots', ep);
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  let times = [];
  if (args.at) times = String(args.at).split(',').map(Number).map((t) => ({ t, label: `t${t}` }));
  else {
    for (const sc of meta.scenes) {
      if (args.scene && sc.id !== args.scene) continue;
      for (const b of sc.beats) times.push({ t: b.start + b.dur - 0.08, label: b.id });
    }
  }
  let i = 0;
  for (const { t, label } of times) {
    await page.evaluate((tt) => window.__ENGINE.seek(tt), t);
    const f = path.join(out, `${String(++i).padStart(3, '0')}_${label.replace(/[^\w.-]/g, '_')}.jpg`);
    await page.screenshot({ path: f, type: 'jpeg', quality: 82 });
  }
  // contact sheets: 3x3 thumbnails per image, composed in the browser
  const files = fs.readdirSync(out).filter((f) => /^\d{3}_.*\.jpg$/.test(f)).sort();
  const sheetPage = await args.__browser.newPage();
  await sheetPage.setViewportSize({ width: 1920, height: 1080 });
  for (let s = 0; s * 9 < files.length; s++) {
    const list = files.slice(s * 9, s * 9 + 9);
    const cells = list
      .map((f) => `<div class="c"><img src="/out/snapshots/${ep}/${f}"/><span>${f.slice(4, -4)}</span></div>`)
      .join('');
    await sheetPage.goto(`http://127.0.0.1:${args.__port}/out/snapshots/${ep}/`).catch(() => {});
    await sheetPage.setContent(`<html><body style="margin:0;background:#fff"><style>.g{display:grid;grid-template-columns:repeat(3,640px);grid-auto-rows:360px}.c{position:relative;outline:1px solid #888}.c img{width:640px;height:360px;display:block}.c span{position:absolute;left:6px;top:4px;background:#d00;color:#fff;font:16px monospace;padding:1px 5px}</style><div class="g">${cells}</div></body></html>`, { waitUntil: 'load' });
    await sheetPage.screenshot({ path: path.join(out, `sheet_${String(s + 1).padStart(2, '0')}.jpg`), type: 'jpeg', quality: 85 });
  }
  await sheetPage.close();
  console.log(`\nsnapshots: ${i} frames → out/snapshots/${ep}/ (contact sheets: sheet_XX.jpg)`);
}


main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
