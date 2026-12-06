#!/usr/bin/env node
// Render an episode to MP4: deterministic frame stepping in headless Chromium -> ffmpeg.
//   node tools/render.mjs ep00 [--fps 30] [--workers 4] [--crf 20] [--from 0 --to 60] [--out file.mp4]
// Frames whose DOM did not change are reused (static holds cost nothing).
// If episodes/<ep>/audio/narration.wav exists (see tools/align-audio.mjs) it is muxed in.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { ROOT, startServer, launch, openEpisode, episodeDir, parseArgs, fmt, safeName } from './lib.mjs';

function ffmpegSink(file, fps, crf) {
  const p = spawn('ffmpeg', [
    '-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', String(crf), '-pix_fmt', 'yuv420p', '-r', String(fps), '-g', String(fps * 4), file,
  ], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((res, rej) => p.on('close', (c) => (c === 0 ? res() : rej(new Error(`ffmpeg exited ${c} for ${file}`)))));
  const write = (buf) => (p.stdin.write(buf) ? Promise.resolve() : new Promise((r) => p.stdin.once('drain', r)));
  return { write, end: () => (p.stdin.end(), done) };
}

async function renderChunk({ port, ep, f0, f1, fps, crf, file, estimate, progress }) {
  const browser = await launch();
  try {
    const { page, errors } = await openEpisode(browser, port, ep, { estimate });
    const sink = ffmpegSink(file, fps, crf);
    let last = null;
    let shots = 0;
    for (let f = f0; f < f1; f++) {
      const dirty = await page.evaluate((t) => window.__ENGINE.seek(t), f / fps);
      if (dirty || !last) {
        last = await page.screenshot({ type: 'jpeg', quality: 93 });
        shots++;
      }
      await sink.write(last);
      progress(1);
    }
    await sink.end();
    if (errors.length) console.log(`\n  worker ${f0}-${f1} browser messages:\n   ${[...new Set(errors)].join('\n   ')}`);
    return shots;
  } finally {
    await browser.close();
  }
}

function run(cmd, args) {
  return new Promise((res, rej) => {
    const p = spawn(cmd, args, { stdio: ['ignore', 'inherit', 'inherit'] });
    p.on('close', (c) => (c === 0 ? res() : rej(new Error(`${cmd} exited ${c}`))));
  });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const ep = args._[0];
  if (!ep) throw new Error('usage: node tools/render.mjs <ep> [--fps 30] [--workers 4] [--from s] [--to s] [--out file]');
  const dir = episodeDir(ep);
  const fps = Number(args.fps || 30);
  const workers = Math.max(1, Number(args.workers || 4));
  const crf = Number(args.crf || 20);
  const audio = path.join(dir, 'audio', 'narration.wav');
  const estimate = !fs.existsSync(path.join(dir, 'audio', 'timings.json'));
  const { server, port } = await startServer();
  const t0 = Date.now();
  try {
    const probe = await launch();
    let meta;
    try {
      const { page } = await openEpisode(probe, port, ep, { estimate });
      meta = await page.evaluate(() => window.__ENGINE.meta());
    } finally {
      await probe.close();
    }
    const from = Number(args.from || 0);
    const to = Math.min(Number(args.to || meta.duration), meta.duration);
    const F0 = Math.floor(from * fps);
    const F1 = Math.ceil(to * fps);
    const total = F1 - F0;
    const tmp = path.join(ROOT, 'out', 'tmp', `${ep}_${Date.now()}`);
    fs.mkdirSync(tmp, { recursive: true });
    const outDir = meta.outDir ? path.join(ROOT, meta.outDir) : meta.lang === 'en' ? path.join(ROOT, 'out', 'en') : path.join(ROOT, 'out');
    const stem = `EP${String(meta.num).padStart(2, '0')}-${safeName(meta.title)}`;
    const outFile = args.out ? path.resolve(args.out) : path.join(outDir, `${stem}${from || args.to ? `_${from}-${to}` : ''}.mp4`);
    console.log(`${ep} 「${meta.title}」 ${fmt(to - from)} → ${total} frames @${fps}fps, ${workers} workers${estimate ? ' (estimated timing)' : ' (audio timing)'}`);
    let doneFrames = 0;
    let lastPct = -1;
    const progress = (n) => {
      doneFrames += n;
      const pct = Math.floor((doneFrames / total) * 100);
      if (pct !== lastPct && pct % 5 === 0) {
        lastPct = pct;
        const el = (Date.now() - t0) / 1000;
        process.stdout.write(`\r  ${String(pct).padStart(3)}%  ${doneFrames}/${total} frames  ${el.toFixed(0)}s elapsed   `);
      }
    };
    const per = Math.ceil(total / workers);
    const chunks = [];
    for (let w = 0; w < workers; w++) {
      const a = F0 + w * per;
      const b = Math.min(F1, a + per);
      if (a < b) chunks.push({ a, b, file: path.join(tmp, `part_${String(w).padStart(2, '0')}.mp4`) });
    }
    const shots = await Promise.all(chunks.map((c) => renderChunk({ port, ep, f0: c.a, f1: c.b, fps, crf, file: c.file, estimate, progress })));
    const list = path.join(tmp, 'list.txt');
    fs.writeFileSync(list, chunks.map((c) => `file '${c.file}'`).join('\n'));
    const video = path.join(tmp, 'video.mp4');
    await run('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', video]);
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    if (fs.existsSync(audio) && !from && !args.to) {
      await run('ffmpeg', ['-y', '-loglevel', 'error', '-i', video, '-i', audio, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', outFile]);
    } else {
      await run('ffmpeg', ['-y', '-loglevel', 'error', '-i', video, '-c', 'copy', '-movflags', '+faststart', outFile]);
    }
    fs.rmSync(tmp, { recursive: true, force: true });
    const sec = (Date.now() - t0) / 1000;
    const uniq = shots.reduce((a, b) => a + b, 0);
    console.log(`\n✓ ${path.relative(ROOT, outFile)}  (${uniq}/${total} unique frames, ${sec.toFixed(0)}s)`);
    if (!from && !args.to) {
      const info = { file: path.relative(ROOT, outFile), duration: +meta.duration.toFixed(2), withAudio: fs.existsSync(audio), renderedAt: new Date().toISOString() };
      fs.writeFileSync(path.join(dir, 'render.json'), JSON.stringify(info, null, 2));
    }
  } finally {
    server.close();
  }
}

main().catch((e) => {
  console.error(`\n✗ ${e.message}`);
  process.exit(1);
});
