#!/usr/bin/env node
// Align per-beat TTS audio with an episode, then re-render with real timing.
//
//   1. Generate one audio file per segment in episodes/<ep>/tts_segments.json,
//      named <segment id>.mp3 (or .wav/.m4a), into episodes/<ep>/audio/
//   2. node tools/align-audio.mjs ep07
//        -> episodes/<ep>/audio/timings.json  (beat id -> spoken seconds)
//        -> episodes/<ep>/audio/narration.wav (all segments placed at their beat start)
//   3. node tools/render.mjs ep07   (picks up timings.json and muxes narration.wav)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { startServer, launch, openEpisode, episodeDir, parseArgs } from './lib.mjs';

const RATE = 44100;
const EXTS = ['.mp3', '.wav', '.m4a', '.flac', '.ogg', '.aiff'];

function findAudio(dir, id) {
  for (const e of EXTS) {
    const f = path.join(dir, `${id}${e}`);
    if (fs.existsSync(f)) return f;
  }
  return null;
}

function decode(file) {
  return execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 's16le', '-ac', '1', '-ar', String(RATE), '-'], { maxBuffer: 1 << 30 });
}

function wavHeader(samples) {
  const h = Buffer.alloc(44);
  const bytes = samples * 2;
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + bytes, 4);
  h.write('WAVE', 8);
  h.write('fmt ', 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(RATE, 24);
  h.writeUInt32LE(RATE * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(bytes, 40);
  return h;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const ep = args._[0];
  if (!ep) throw new Error('usage: node tools/align-audio.mjs <ep> [--lead 0.1]');
  const dir = episodeDir(ep);
  const audioDir = path.join(dir, 'audio');
  const segFile = path.join(dir, 'tts_segments.json');
  if (!fs.existsSync(segFile)) throw new Error(`run "node tools/check.mjs ${ep}" first to create tts_segments.json`);
  const { segments } = JSON.parse(fs.readFileSync(segFile, 'utf8'));
  const lead = Number(args.lead ?? 0.1); // silence before speech inside each beat

  // 1) measure every clip
  const clips = {};
  const missing = [];
  for (const s of segments) {
    const f = findAudio(audioDir, s.id);
    if (!f) {
      missing.push(s.id);
      continue;
    }
    const pcm = decode(f);
    clips[s.id] = pcm;
  }
  if (missing.length) {
    throw new Error(`missing audio for ${missing.length}/${segments.length} segments, e.g. ${missing.slice(0, 5).join(', ')}\n(expected files like episodes/${ep}/audio/<id>.mp3)`);
  }
  const beats = Object.fromEntries(Object.entries(clips).map(([id, pcm]) => [id, +(pcm.length / 2 / RATE + lead).toFixed(3)]));
  fs.writeFileSync(path.join(audioDir, 'timings.json'), JSON.stringify({ episode: ep, lead, beats }, null, 2));

  // 2) rebuild the timeline with real durations and lay the clips out on it
  const { server, port } = await startServer();
  const browser = await launch();
  try {
    const { page } = await openEpisode(browser, port, ep);
    const meta = await page.evaluate(() => window.__ENGINE.meta());
    if (!(await page.evaluate(() => window.__ENGINE.usingTimings))) throw new Error('player did not pick up timings.json');
    const total = Math.ceil(meta.duration * RATE);
    const out = new Int16Array(total);
    for (const sc of meta.scenes) {
      for (const b of sc.beats) {
        const pcm = clips[b.id];
        if (!pcm) continue;
        const src = new Int16Array(pcm.buffer, pcm.byteOffset, pcm.length / 2);
        const off = Math.round((b.start + lead) * RATE);
        out.set(src.subarray(0, Math.max(0, Math.min(src.length, total - off))), off);
      }
    }
    const wav = path.join(audioDir, 'narration.wav');
    fs.writeFileSync(wav, Buffer.concat([wavHeader(total), Buffer.from(out.buffer)]));
    console.log(`✓ ${segments.length} clips aligned; episode length ${meta.duration.toFixed(1)}s`);
    console.log(`  wrote ${path.relative(process.cwd(), path.join(audioDir, 'timings.json'))} and ${path.relative(process.cwd(), wav)}`);
    console.log(`  next: node tools/render.mjs ${ep}`);
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((e) => {
  console.error(`✗ ${e.message}`);
  process.exit(1);
});
