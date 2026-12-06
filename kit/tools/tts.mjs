#!/usr/bin/env node
// Generate narration, one audio file per beat segment, with any provider in tools/tts/providers.mjs.
//
//   node tools/tts.mjs ep07                      # one episode  -> episodes/ep07/audio/<id>.<ext>
//   node tools/tts.mjs ep01 ep02 | all | all-en  # several / all Chinese / all English episodes
//   node tools/tts.mjs --audition [--lang en]    # every preset voice reads a few lines -> out/audition/
//   node tools/tts.mjs --list                    # providers, voices, required keys
//   options: --provider mimo|openai|edge|say  --voice X  --style "…"  --model M  --rate R
//            --concurrency 4  --limit N  --force  --redo id1,id2  --dry
//
// Defaults come from course.json → "tts": { provider, model, style, rate, voice: { zh, en } }, then from the provider.
// audio/manifest.json remembers what each clip was made from (text, provider, model, voice, style), so a clip is
// regenerated only when one of those changes. Re-running after an interruption continues where it stopped.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ROOT, parseArgs, listEpisodes, langOf, readCourse, loadEnvFiles } from './lib.mjs';
import { forTTS } from './pronounce.mjs';
import { PROVIDERS, getProvider, DEFAULT_STYLE } from './tts/providers.mjs';

const AUDIO_EXTS = ['wav', 'mp3', 'm4a', 'flac', 'ogg', 'aiff'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Resolve provider + voice settings for one language: CLI flags > course.json "tts" > provider defaults.
 * course.json settings only apply when they were made for the same provider. */
export function resolveSettings(args, course, lang) {
  const t = course.tts || {};
  const provider = getProvider(String(args.provider || t.provider || 'edge'));
  const own = !t.provider || t.provider === provider.id ? t : {};
  const L = provider.langs[lang] || provider.langs.zh;
  const ownVoice = own.voice && typeof own.voice === 'object' ? own.voice[lang] : own.voice;
  return {
    provider,
    voice: String(args.voice || ownVoice || L.voice),
    style: provider.supportsStyle ? String(args.style ?? own.style ?? DEFAULT_STYLE[lang] ?? '') : '',
    model: String(args.model || own.model || provider.models[0] || ''),
    rate: String(args.rate ?? own.rate ?? ''),
  };
}

export function clipHash(text, s) {
  return crypto.createHash('sha1').update(JSON.stringify([text, s.provider.id, s.model, s.voice, s.style, s.rate])).digest('hex').slice(0, 12);
}

function rateLimiter(rpm) {
  const gap = 60000 / rpm;
  let next = 0;
  return async () => {
    const now = Date.now();
    const wait = Math.max(0, next - now);
    next = Math.max(now, next) + gap;
    if (wait) await sleep(wait);
  };
}

async function runPool(jobs, concurrency, worker) {
  let i = 0;
  let done = 0;
  const failures = [];
  const next = async () => {
    while (i < jobs.length) {
      const job = jobs[i++];
      try {
        await worker(job);
      } catch (e) {
        if (e.fatal) throw e;
        failures.push(`${job.id}: ${e.message}`);
      }
      done++;
      if (done % 10 === 0 || done === jobs.length) process.stdout.write(`\r  ${done}/${jobs.length} segments   `);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, Math.max(1, jobs.length)) }, next));
  if (jobs.length) process.stdout.write('\n');
  return failures;
}

/** tts_segments.json as exported by check.mjs. Its `lang` is the episode's own language (episode.js `lang`),
 * which is the source of truth: an English course has ids like ep01 without the "-en" suffix. */
function readSegments(ep) {
  const f = path.join(ROOT, 'episodes', ep, 'tts_segments.json');
  if (!fs.existsSync(f)) throw new Error(`${path.relative(ROOT, f)} missing — run: node tools/check.mjs ${ep}`);
  const data = JSON.parse(fs.readFileSync(f, 'utf8'));
  return { lang: data.lang === 'en' || data.lang === 'zh' ? data.lang : langOf(ep), segments: data.segments };
}
const segmentsOf = (ep) => readSegments(ep).segments;

function readJson(f, fallback) {
  try {
    return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : fallback;
  } catch {
    return fallback;
  }
}

const clipFile = (dir, id) => AUDIO_EXTS.map((e) => path.join(dir, `${id}.${e}`)).find((f) => fs.existsSync(f)) || null;

/** Write a clip and remove stale files of other formats for the same segment (align-audio takes the first it finds). */
function writeClip(dir, id, ext, buf) {
  for (const e of AUDIO_EXTS) if (e !== ext) fs.rmSync(path.join(dir, `${id}.${e}`), { force: true });
  fs.writeFileSync(path.join(dir, `${id}.${ext}`), buf);
}

function episodesFrom(args) {
  const all = listEpisodes();
  if (args._.includes('all')) return all.filter((d) => langOf(d) === 'zh');
  if (args._.includes('all-en')) return all.filter((d) => langOf(d) === 'en');
  const eps = args._.filter((a) => a !== 'all' && a !== 'all-en');
  for (const e of eps) {
    if (!fs.existsSync(path.join(ROOT, 'episodes', e, 'episode.js'))) throw new Error(`unknown episode ${e}`);
  }
  return eps;
}

async function voiceEpisode(ep, args, course) {
  const { lang, segments } = readSegments(ep);
  const s = resolveSettings(args, course, lang);
  const { provider } = s;
  const dir = path.join(ROOT, 'episodes', ep, 'audio');
  fs.mkdirSync(dir, { recursive: true });
  let segs = segments.map((seg) => {
    const tts = forTTS(seg.text, lang);
    return { ...seg, tts, hash: clipHash(tts, s) };
  });
  if (args.limit) segs = segs.slice(0, Number(args.limit));
  const redo = new Set(args.redo ? String(args.redo).split(',') : []);
  const manifestFile = path.join(dir, 'manifest.json');
  const manifest = readJson(manifestFile, {});
  const todo = segs.filter((x) => args.force || redo.has(x.id) || !clipFile(dir, x.id) || manifest[x.id] !== x.hash);
  console.log(`${ep}: ${segs.length} segments, ${todo.length} to generate (${provider.id}, voice ${s.voice}${s.model ? `, ${s.model}` : ''})`);
  if (args.dry) {
    for (const x of todo.slice(0, 3)) console.log(`  [dry] ${x.id} ← ${x.tts}`);
    return true;
  }
  const limit = rateLimiter(provider.rpm);
  const concurrency = Math.max(1, Math.min(8, Number(args.concurrency || provider.concurrency)));
  let failures;
  try {
    failures = await runPool(todo, concurrency, async (x) => {
      await limit();
      const buf = await provider.synth({ text: x.tts, voice: s.voice, style: s.style, model: s.model, lang, rate: s.rate });
      writeClip(dir, x.id, provider.ext, buf);
      manifest[x.id] = x.hash;
    });
  } finally {
    fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 1));
  }
  fs.writeFileSync(path.join(dir, 'voice.json'), JSON.stringify({ provider: provider.id, model: s.model, lang, voice: s.voice, style: s.style, rate: s.rate }, null, 2));
  if (failures.length) {
    console.log(`✗ ${failures.length} segment(s) failed (re-run the same command to retry):\n  ${failures.slice(0, 10).join('\n  ')}`);
    return false;
  }
  console.log(`✓ ${ep}: all segments ready → next: node tools/align-audio.mjs ${ep}`);
  return true;
}

async function audition(args, course) {
  const lang = String(args.lang || 'zh');
  const s = resolveSettings(args, course, lang);
  const from = String(args.from || listEpisodes(lang)[0] || (lang === 'en' ? 'ref00-en' : 'ref00'));
  const pick = segmentsOf(from).slice(1, 4); // the first lines after the title card
  const out = path.join(ROOT, 'out', 'audition');
  fs.mkdirSync(out, { recursive: true });
  const voices = args.voice ? [String(args.voice)] : (s.provider.langs[lang] || s.provider.langs.zh).voices;
  for (const voice of voices) {
    const parts = [];
    for (const seg of pick) {
      const f = path.join(out, `${s.provider.id}_${voice}_${seg.id}.${s.provider.ext}`);
      if (args.dry) {
        console.log(`[dry] ${voice} ← ${seg.text}`);
        continue;
      }
      if (!fs.existsSync(f) || args.force) fs.writeFileSync(f, await s.provider.synth({ ...s, voice, text: forTTS(seg.text, lang), lang }));
      parts.push(f);
    }
    if (!parts.length) continue;
    const list = path.join(out, `${voice}.txt`);
    fs.writeFileSync(list, parts.map((p) => `file '${p}'`).join('\n'));
    const mp3 = path.join(out, `audition_${s.provider.id}_${voice}.mp3`);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c:a', 'libmp3lame', '-q:a', '3', mp3]);
    fs.rmSync(list);
    console.log(`✓ ${path.relative(ROOT, mp3)}`);
  }
}

function listProviders() {
  for (const p of Object.values(PROVIDERS)) {
    console.log(`${p.id.padEnd(7)} ${p.label}${p.free ? '  [free]' : ''}`);
    console.log(`        keys: ${p.env.length ? p.env.join(', ') : 'none'}   setup: ${p.installCmd || p.install}`);
    for (const [lang, L] of Object.entries(p.langs)) console.log(`        ${lang}: ${L.voices.join(', ')} (default ${L.voice})`);
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  loadEnvFiles();
  if (args.list) return listProviders();
  const course = readCourse();
  if (args.audition) return audition(args, course);
  const eps = episodesFrom(args);
  if (!eps.length) throw new Error('usage: node tools/tts.mjs <ep07 … | all | all-en> [--provider edge] [--voice X] | --audition | --list');
  let ok = true;
  for (const ep of eps) ok = (await voiceEpisode(ep, args, course)) && ok;
  process.exitCode = ok ? 0 : 1;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((e) => {
    console.error(`✗ ${e.message}`);
    process.exit(1);
  });
}
