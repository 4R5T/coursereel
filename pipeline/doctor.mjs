#!/usr/bin/env node
// Environment check: which agents, TTS engines and tools are installed on this machine.
//   npm run doctor            # human-readable
//   npm run doctor -- --json  # machine-readable (the web UI uses doctor() directly)
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { AGENTS } from './agents.mjs';
import { REPO } from './paths.mjs';
import { loadDotEnv } from '../kit/tools/lib.mjs';

function probe(cmd, args, timeoutMs = 15000) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: timeoutMs }, (err, stdout, stderr) => {
      const text = `${stdout || ''}${stderr || ''}`.trim();
      resolve({ ok: !err, text, firstLine: text.split('\n').find((l) => l.trim()) || '' });
    });
  });
}

const version = (s) => (s.match(/\d+\.\d+(\.\d+)?/) || [s.slice(0, 40)])[0];
const env = (k) => (process.env[k] || '').trim();

async function chromiumInstalled() {
  try {
    const { chromium } = await import('playwright');
    const exe = chromium.executablePath();
    return { ok: !!exe && fs.existsSync(exe), detail: exe };
  } catch (e) {
    return { ok: false, detail: `playwright not installed: ${e.message.split('\n')[0]}` };
  }
}

async function agentItems() {
  return Promise.all(Object.values(AGENTS).map(async (a) => {
    const r = await probe(a.bin, a.versionArgs);
    return { id: a.id, group: 'agent', label: a.label, ok: r.ok, version: r.ok ? version(r.firstLine) : '', install: a.install, docs: a.docs };
  }));
}

async function ttsItems(py) {
  const edge = await probe(py, ['-c', 'import edge_tts, sys; print(getattr(edge_tts, "__version__", "ok"))']);
  const say = process.platform === 'darwin' ? await probe('say', ['-v', '?']) : { ok: false };
  const openaiBase = env('OPENAI_TTS_BASE_URL') || env('OPENAI_BASE_URL');
  const openaiKey = !!(env('OPENAI_TTS_API_KEY') || env('OPENAI_API_KEY'));
  return [
    { id: 'edge', group: 'tts', label: 'Edge TTS', free: true, ok: edge.ok, version: edge.ok ? version(edge.firstLine) : '', detail: edge.ok ? '' : `edge-tts is not installed for ${py}`, install: `${py} -m pip install edge-tts`, docs: 'https://github.com/rany2/edge-tts' },
    { id: 'say', group: 'tts', label: 'macOS say', free: true, ok: say.ok, detail: process.platform === 'darwin' ? '' : 'macOS only', install: '', docs: 'https://ss64.com/mac/say.html' },
    { id: 'openai', group: 'tts', label: 'OpenAI-compatible TTS', free: false, ok: openaiKey || (!!openaiBase && !/api\.openai\.com/.test(openaiBase)), detail: openaiBase ? `base URL ${openaiBase}` : openaiKey ? 'OpenAI API' : 'set OPENAI_API_KEY, or OPENAI_TTS_BASE_URL for a local server such as Kokoro-FastAPI (free)', install: '', docs: 'https://github.com/remsky/Kokoro-FastAPI' },
    { id: 'mimo', group: 'tts', label: 'Xiaomi MiMo TTS', free: false, ok: !!env('MIMO_API_KEY'), detail: env('MIMO_API_KEY') ? 'key set' : 'set MIMO_API_KEY', install: '', docs: 'https://platform.xiaomimimo.com/' },
  ];
}

async function toolItems(py) {
  const [ffmpeg, ffprobe, pdftoppm, python, whisper, chromium] = await Promise.all([
    probe('ffmpeg', ['-version']),
    probe('ffprobe', ['-version']),
    probe('pdftoppm', ['-v']),
    probe(py, ['--version']),
    probe(py, ['-c', 'import torch, transformers; print(transformers.__version__)'], 60000),
    chromiumInstalled(),
  ]);
  const major = Number(process.versions.node.split('.')[0]);
  return [
    { id: 'node', group: 'tool', label: 'Node.js ≥ 20', required: true, ok: major >= 20, version: process.versions.node, install: '', docs: 'https://nodejs.org/' },
    { id: 'chromium', group: 'tool', label: 'Playwright Chromium', required: true, ok: chromium.ok, detail: chromium.ok ? '' : chromium.detail, install: 'npm install && npx playwright install chromium', docs: 'https://playwright.dev/docs/browsers' },
    { id: 'ffmpeg', group: 'tool', label: 'ffmpeg + ffprobe', required: true, ok: ffmpeg.ok && ffprobe.ok, version: ffmpeg.ok ? version(ffmpeg.firstLine) : '', install: process.platform === 'darwin' ? 'brew install ffmpeg' : 'sudo apt install ffmpeg', docs: 'https://ffmpeg.org/download.html' },
    { id: 'poppler', group: 'tool', label: 'pdftoppm (poppler) — PDF pages for transcription', ok: pdftoppm.ok, version: pdftoppm.ok ? version(pdftoppm.firstLine) : '', install: process.platform === 'darwin' ? 'brew install poppler' : 'sudo apt install poppler-utils', docs: 'https://poppler.freedesktop.org/' },
    { id: 'python', group: 'tool', label: `Python (${py})`, ok: python.ok, version: python.ok ? version(python.firstLine) : '', detail: 'used by Edge TTS and Whisper QA; set COURSEREEL_PYTHON to choose one', install: '', docs: 'https://www.python.org/downloads/' },
    { id: 'whisper', group: 'tool', label: 'Whisper QA (torch + transformers)', ok: whisper.ok, version: whisper.ok ? version(whisper.firstLine) : '', detail: 'optional: checks every TTS clip by transcribing it', install: `${py} -m pip install torch transformers`, docs: 'https://huggingface.co/openai/whisper-small' },
  ];
}

export async function doctor() {
  loadDotEnv(path.join(REPO, '.env'));
  const py = env('COURSEREEL_PYTHON') || (process.platform === 'win32' ? 'python' : 'python3');
  const [agents, tts, tools] = await Promise.all([agentItems(), ttsItems(py), toolItems(py)]);
  const ready = tools.filter((t) => t.required).every((t) => t.ok) && agents.some((a) => a.ok) && tts.some((t) => t.ok);
  return { ready, platform: process.platform, python: py, agents, tts, tools, checkedAt: new Date().toISOString() };
}

/** Ask the CLI for its models (`opencode models`, `gemini models list`), for the model picker. Falls back to presets. */
export async function listAgentModels(id) {
  const a = AGENTS[id];
  if (!a?.listModels) return a ? a.models : [];
  const r = await probe(a.bin, a.listModels, 20000);
  const found = r.ok ? a.parseModels(r.text) : [];
  return found.length ? ['', ...new Set(found)] : a.models;
}

function printReport(d) {
  const mark = (ok, required) => (ok ? '✓' : required ? '✗' : '·');
  const section = (title, items) => {
    console.log(`\n${title}`);
    for (const i of items) {
      const right = i.ok ? i.version || i.detail || '' : [i.detail, i.install && `install: ${i.install}`, i.docs].filter(Boolean).join('  ');
      console.log(`  ${mark(i.ok, i.required)} ${i.label.padEnd(48)} ${right}`);
    }
  };
  section('Required tools', d.tools.filter((t) => t.required));
  section('Agents (at least one)', d.agents);
  section('TTS (at least one; Edge TTS and macOS say are free)', d.tts);
  section('Optional tools', d.tools.filter((t) => !t.required));
  console.log(d.ready ? '\n✓ Ready. Start the web UI with: npm start' : '\n✗ Not ready yet — install the items marked ✗ (and at least one agent and one TTS).');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const d = await doctor();
  if (process.argv.includes('--json')) console.log(JSON.stringify(d, null, 2));
  else printReport(d);
  process.exitCode = d.ready ? 0 : 1;
}
