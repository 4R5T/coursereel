// TTS providers. Each one turns a line of narration into an audio file.
//
//   provider.synth({ text, voice, style, model, lang, rate }) -> Promise<Buffer>   (audio bytes, format = provider.ext)
//
// Adding a provider: give it the same shape (id, label, ext, langs, env, free, install, synth) and add it to PROVIDERS.
// Keys come from the environment (see tools/lib.mjs loadEnvFiles: project .env, then the repo's .env).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MAX_TRIES = 6;

export const DEFAULT_STYLE = {
  zh: '请用普通话，像一位热情的科普博主在和观众聊天：语速偏快、轻快流畅，语调起伏明显，关键词加重、提问时语调上扬，带一点笑意和兴致，像在分享一个有趣的发现；不要拖腔，不要读出括号或标点符号。',
  en: 'Speak natural, fluent American English, like an enthusiastic science YouTuber chatting with the viewer: a brisk, lively pace, clearly rising and falling intonation, stress on the key words, pitch lifting on questions, a hint of a smile and curiosity, as if sharing a cool discovery. Do not drag words out, and never read brackets, symbols or punctuation aloud.',
};

function run(cmd, args, { timeoutMs = 120000 } = {}) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout: timeoutMs, maxBuffer: 1 << 26 }, (err, stdout, stderr) => {
      if (err) {
        const detail = String(stderr || err.message).trim().split('\n').slice(-3).join(' | ');
        const e = new Error(`${path.basename(cmd)} failed: ${detail}`);
        e.code = err.code;
        reject(e);
      } else resolve(stdout);
    });
  });
}

function tmpFile(ext) {
  return path.join(os.tmpdir(), `coursereel-tts-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`);
}

/** POST with retries on network errors, 429 and 5xx. 401/403 are fatal (bad key). */
async function postWithRetry(url, init, label, attempt = 1) {
  let res;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(120000) });
  } catch (e) {
    if (attempt < MAX_TRIES) {
      await sleep(2000 * 2 ** attempt);
      return postWithRetry(url, init, label, attempt + 1);
    }
    throw new Error(`${label}: network error after ${attempt} tries: ${e.message}`);
  }
  if ((res.status === 429 || res.status >= 500) && attempt < MAX_TRIES) {
    await sleep(2000 * 2 ** attempt);
    return postWithRetry(url, init, label, attempt + 1);
  }
  if (!res.ok) {
    const err = new Error(`${label}: HTTP ${res.status}: ${(await res.text()).slice(0, 400)}`);
    err.fatal = res.status === 401 || res.status === 403;
    throw err;
  }
  return res;
}

const env = (k) => (process.env[k] || '').trim();

function requireKey(name, provider) {
  const key = env(name);
  if (!key) {
    const err = new Error(`${provider}: ${name} is not set. Add it in the web UI (API keys) or put ${name}=... into .env`);
    err.fatal = true;
    throw err;
  }
  return key;
}

// ---------------------------------------------------------------------------------------------
const mimo = {
  id: 'mimo',
  label: 'Xiaomi MiMo TTS',
  ext: 'wav',
  free: false,
  env: ['MIMO_API_KEY'],
  install: 'https://platform.xiaomimimo.com/',
  rpm: 90, // documented limit is 100 requests/min per process
  concurrency: 4,
  supportsStyle: true,
  models: ['mimo-v2.5-tts'],
  langs: {
    zh: { voice: '冰糖', voices: ['冰糖', '苏打', '白桦', '茉莉'] },
    en: { voice: 'Mia', voices: ['Mia', 'Chloe', 'Milo', 'Dean'] },
  },
  async synth({ text, voice, style, model }) {
    const key = requireKey('MIMO_API_KEY', 'MiMo');
    const base = (env('MIMO_BASE_URL') || 'https://api.xiaomimimo.com/v1').replace(/\/$/, '');
    const body = {
      model: model || 'mimo-v2.5-tts',
      messages: [
        { role: 'user', content: style || '' },
        { role: 'assistant', content: text },
      ],
      audio: { format: 'wav', voice },
    };
    const res = await postWithRetry(`${base}/chat/completions`, {
      method: 'POST',
      headers: { 'api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }, 'MiMo');
    const json = await res.json();
    const b64 = json?.choices?.[0]?.message?.audio?.data;
    if (!b64) throw new Error(`MiMo: no audio in response: ${JSON.stringify(json).slice(0, 300)}`);
    return Buffer.from(b64, 'base64');
  },
};

// ---------------------------------------------------------------------------------------------
// Any server that implements POST /v1/audio/speech: OpenAI itself, or local/free ones such as
// Kokoro-FastAPI (https://github.com/remsky/Kokoro-FastAPI) — set OPENAI_TTS_BASE_URL=http://localhost:8880/v1.
const openai = {
  id: 'openai',
  label: 'OpenAI-compatible TTS',
  ext: 'mp3',
  free: false,
  env: ['OPENAI_TTS_API_KEY | OPENAI_API_KEY', 'OPENAI_TTS_BASE_URL (optional)'],
  install: 'https://platform.openai.com/docs/guides/text-to-speech',
  rpm: 120,
  concurrency: 4,
  supportsStyle: true,
  models: ['gpt-4o-mini-tts', 'tts-1-hd', 'tts-1', 'kokoro'],
  langs: {
    zh: { voice: 'coral', voices: ['coral', 'nova', 'shimmer', 'alloy', 'echo', 'onyx', 'sage', 'ash', 'zf_xiaoxiao', 'zm_yunxi'] },
    en: { voice: 'coral', voices: ['coral', 'nova', 'shimmer', 'alloy', 'echo', 'onyx', 'sage', 'ash', 'af_heart', 'am_michael'] },
  },
  baseUrl: () => (env('OPENAI_TTS_BASE_URL') || env('OPENAI_BASE_URL') || 'https://api.openai.com/v1').replace(/\/$/, ''),
  async synth({ text, voice, style, model }) {
    const base = openai.baseUrl();
    const official = /api\.openai\.com/.test(base);
    const key = env('OPENAI_TTS_API_KEY') || env('OPENAI_API_KEY');
    if (!key && official) requireKey('OPENAI_API_KEY', 'OpenAI TTS');
    const m = model || 'gpt-4o-mini-tts';
    const body = { model: m, voice, input: text, response_format: 'mp3' };
    // only gpt-4o(-mini)-tts understands style instructions; other servers may reject unknown fields
    if (style && /gpt-4o/.test(m)) body.instructions = style;
    const headers = { 'Content-Type': 'application/json' };
    if (key) headers.Authorization = `Bearer ${key}`;
    const res = await postWithRetry(`${base}/audio/speech`, { method: 'POST', headers, body: JSON.stringify(body) }, 'OpenAI TTS');
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 100) throw new Error(`OpenAI TTS: response too small (${buf.length} bytes)`);
    return buf;
  },
};

// ---------------------------------------------------------------------------------------------
// Microsoft Edge read-aloud voices through the edge-tts Python package (https://github.com/rany2/edge-tts).
// Free, no key; needs internet. Install: pip install edge-tts
const edge = {
  id: 'edge',
  label: 'Edge TTS (free)',
  ext: 'mp3',
  free: true,
  env: [],
  install: 'https://github.com/rany2/edge-tts',
  installCmd: 'pip install edge-tts',
  rpm: 120,
  concurrency: 4,
  supportsStyle: false,
  models: [],
  langs: {
    zh: { voice: 'zh-CN-XiaoxiaoNeural', voices: ['zh-CN-XiaoxiaoNeural', 'zh-CN-YunxiNeural', 'zh-CN-XiaoyiNeural', 'zh-CN-YunjianNeural', 'zh-CN-YunyangNeural'] },
    en: { voice: 'en-US-AvaNeural', voices: ['en-US-AvaNeural', 'en-US-AndrewNeural', 'en-US-EmmaNeural', 'en-US-BrianNeural', 'en-US-JennyNeural', 'en-US-GuyNeural'] },
  },
  async synth({ text, voice, rate }) {
    const py = env('COURSEREEL_PYTHON') || (process.platform === 'win32' ? 'python' : 'python3');
    const out = tmpFile('mp3');
    const args = ['-m', 'edge_tts', `--voice=${voice}`, `--text=${text}`, `--write-media=${out}`];
    if (rate) args.push(`--rate=${rate}`);
    for (let attempt = 1; ; attempt++) {
      try {
        await run(py, args);
        const buf = fs.readFileSync(out);
        if (buf.length < 100) throw new Error('edge-tts produced an empty file');
        return buf;
      } catch (e) {
        if (/No module named/.test(e.message)) {
          const err = new Error(`Edge TTS: the edge-tts package is not installed for ${py}. Run: ${py} -m pip install edge-tts`);
          err.fatal = true;
          throw err;
        }
        if (attempt >= 4) throw new Error(`Edge TTS: ${e.message}`);
        await sleep(1500 * 2 ** attempt);
      } finally {
        fs.rmSync(out, { force: true });
      }
    }
  },
};

// ---------------------------------------------------------------------------------------------
// macOS built-in speech synthesis. Offline and free, but sounds robotic: good for previews and testing the pipeline.
const say = {
  id: 'say',
  label: 'macOS say (offline preview)',
  ext: 'aiff',
  free: true,
  env: [],
  install: 'https://support.apple.com/guide/mac-help/change-the-voice-your-mac-uses-to-speak-text-mchlp2290/mac',
  rpm: 100000,
  concurrency: 2,
  supportsStyle: false,
  models: [],
  langs: {
    zh: { voice: 'Tingting', voices: ['Tingting', 'Meijia', 'Sinji'] },
    en: { voice: 'Samantha', voices: ['Samantha', 'Alex', 'Daniel', 'Karen'] },
  },
  async synth({ text, voice, rate }) {
    if (process.platform !== 'darwin') {
      const err = new Error('macOS say is only available on macOS');
      err.fatal = true;
      throw err;
    }
    const input = tmpFile('txt');
    const out = tmpFile('aiff');
    fs.writeFileSync(input, text);
    try {
      const args = ['-v', voice, '-o', out, '-f', input];
      if (rate) args.push('-r', String(rate));
      await run('say', args);
      return fs.readFileSync(out);
    } finally {
      fs.rmSync(input, { force: true });
      fs.rmSync(out, { force: true });
    }
  },
};

export const PROVIDERS = { mimo, openai, edge, say };

export function getProvider(id) {
  const p = PROVIDERS[id];
  if (!p) throw new Error(`unknown TTS provider "${id}" (expected one of ${Object.keys(PROVIDERS).join(', ')})`);
  return p;
}

/** Public, serialisable description of every provider (for the web UI and docs). */
export function describeProviders() {
  return Object.values(PROVIDERS).map((p) => ({
    id: p.id,
    label: p.label,
    free: p.free,
    ext: p.ext,
    env: p.env,
    install: p.install,
    installCmd: p.installCmd || '',
    supportsStyle: p.supportsStyle,
    models: p.models,
    langs: p.langs,
  }));
}
