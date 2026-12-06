// JSON API for the web UI. Every handler validates its input; errors become { ok: false, error }.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { AGENTS } from '../pipeline/agents.mjs';
import { doctor, listAgentModels } from '../pipeline/doctor.mjs';
import { REPO, projectDir, PROJECT_NAME_RE } from '../pipeline/paths.mjs';
import { files } from '../pipeline/store.mjs';
import { createProject, updateCourse, listProjects, readProject, saveSettings, importSources, writeApproval, listSources, DEFAULT_SETTINGS, STYLES, LANGS } from '../pipeline/project.mjs';
import { resetEpisode } from '../pipeline/runner.mjs';
import { describeProviders, getProvider, DEFAULT_STYLE } from '../kit/tools/tts/providers.mjs';
import { HttpError, ok, readJsonBody, bodyToFile, safeJoin, TYPES } from './http.mjs';
import { liveState, startRunner, stopRunner } from './runners.mjs';

const MAX_UPLOAD = 1024 * 1024 * 1024; // 1 GB per file
const ENV_SECRETS = ['MIMO_API_KEY', 'OPENAI_API_KEY', 'OPENAI_TTS_API_KEY'];
const ENV_PLAIN = ['OPENAI_TTS_BASE_URL', 'MIMO_BASE_URL', 'COURSEREEL_PYTHON'];
const SAMPLE = {
  zh: '你好！这是一段试听。我们先用一个具体的小例子，把这个公式一步一步推出来。',
  en: "Hi! This is a voice preview. Let's work through one small, concrete example and build the formula step by step.",
};

let doctorCache = null;

// ------------------------------------------------------------------ env (.env in the repo root)
function envFile() {
  return process.env.COURSEREEL_ENV_FILE || path.join(REPO, '.env');
}

function readEnvLines() {
  return fs.existsSync(envFile()) ? fs.readFileSync(envFile(), 'utf8').split(/\r?\n/) : [];
}

export function envStatus() {
  const out = {};
  for (const k of ENV_SECRETS) out[k] = { secret: true, set: !!(process.env[k] || '').trim() };
  for (const k of ENV_PLAIN) out[k] = { secret: false, value: process.env[k] || '' };
  return out;
}

/** Update whitelisted keys in .env (empty value removes the key). Secrets are never sent back to the browser. */
export function updateEnv(patch) {
  const allowed = new Set([...ENV_SECRETS, ...ENV_PLAIN]);
  const changes = {};
  for (const [k, v] of Object.entries(patch || {})) {
    if (!allowed.has(k)) throw new HttpError(400, `unknown setting ${k}`);
    if (typeof v !== 'string' || v.length > 500 || /[\r\n\0]/.test(v)) throw new HttpError(400, `invalid value for ${k}`);
    changes[k] = v.trim();
  }
  const kept = readEnvLines().filter((l) => {
    const m = l.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=/);
    return !(m && m[1] in changes);
  });
  const added = Object.entries(changes).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`);
  const body = [...kept];
  while (body.length && !body[body.length - 1].trim()) body.pop();
  fs.writeFileSync(envFile(), `${[...body, ...added].join('\n')}\n`, { mode: 0o600 });
  fs.chmodSync(envFile(), 0o600);
  for (const [k, v] of Object.entries(changes)) {
    if (v) process.env[k] = v;
    else delete process.env[k];
  }
  doctorCache = null;
  return envStatus();
}

// ------------------------------------------------------------------ helpers
function projectName(raw) {
  if (!PROJECT_NAME_RE.test(String(raw || ''))) throw new HttpError(400, 'invalid project name');
  if (!fs.existsSync(files(projectDir(raw)).course)) throw new HttpError(404, `project "${raw}" not found`);
  return raw;
}

function projectView(name) {
  const p = readProject(name);
  const { dir, ...rest } = p; // never expose absolute paths
  return { ...rest, state: liveState(name) };
}

function cleanUploadPath(rel) {
  const parts = String(rel || '').replace(/\\/g, '/').split('/').filter(Boolean);
  if (!parts.length || parts.some((p) => p === '..' || p.startsWith('.') || p.length > 200)) throw new HttpError(400, 'invalid file path');
  return parts.join('/');
}

const READABLE = [/^docs\/[^/]+\.(md|json)$/, /^docs\/notes\/[^/]+\.md$/, /^work\/reviews\/[^/]+\.md$/, /^\.coursereel\/(results|briefs)\/[^/]+\.md$/, /^episodes\/[a-z0-9-]+\/(script\.md|OUTLINE\.md|subtitles\.srt)$/, /^README\.md$/];

function readProjectFile(name, rel) {
  const clean = String(rel || '');
  if (!READABLE.some((re) => re.test(clean))) throw new HttpError(403, 'this file cannot be read through the API');
  const f = safeJoin(projectDir(name), clean);
  if (!fs.existsSync(f)) throw new HttpError(404, 'file not found');
  const st = fs.statSync(f);
  if (st.size > 2 * 1024 * 1024) throw new HttpError(413, 'file too large to display');
  return { path: clean, text: fs.readFileSync(f, 'utf8') };
}

function listLogs(name) {
  const dir = files(projectDir(name)).logs;
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.log'))
    .map((f) => {
      const st = fs.statSync(path.join(dir, f));
      return { name: f.slice(0, -4), size: st.size, mtime: st.mtimeMs };
    })
    .sort((a, b) => b.mtime - a.mtime);
}

/** End index of the last complete UTF-8 character in buf[0, len) — never split a Chinese character. */
export function utf8Boundary(buf, len) {
  let i = len - 1;
  let back = 0;
  while (i >= 0 && back < 3 && (buf[i] & 0xc0) === 0x80) {
    i--;
    back++;
  }
  if (i < 0) return len;
  const lead = buf[i];
  const need = lead >= 0xf0 ? 4 : lead >= 0xe0 ? 3 : lead >= 0xc0 ? 2 : 1;
  return i + need > len ? i : len;
}

/** A chunk of a log. Without an offset: the last 64 KB, starting at a line boundary. */
export function readLog(name, logName, offsetRaw) {
  if (!/^[A-Za-z0-9._-]{1,120}$/.test(String(logName || ''))) throw new HttpError(400, 'invalid log name');
  const f = path.join(files(projectDir(name)).logs, `${logName}.log`);
  if (!fs.existsSync(f)) return { text: '', offset: 0, size: 0 };
  const size = fs.statSync(f).size;
  const given = offsetRaw === null || offsetRaw === undefined || offsetRaw === '' ? NaN : Number(offsetRaw);
  const tail = !Number.isInteger(given) || given < 0 || given > size;
  let offset = tail ? Math.max(0, size - 64 * 1024) : given;
  const len = Math.min(size - offset, 256 * 1024);
  let buf = Buffer.alloc(len);
  const fd = fs.openSync(f, 'r');
  try {
    fs.readSync(fd, buf, 0, len, offset);
  } finally {
    fs.closeSync(fd);
  }
  if (tail && offset > 0) {
    const nl = buf.indexOf(10);
    if (nl >= 0) {
      buf = buf.subarray(nl + 1);
      offset += nl + 1;
    }
  }
  const end = utf8Boundary(buf, buf.length);
  return { text: buf.subarray(0, end).toString('utf8'), offset: offset + end, size };
}

async function ttsSample(body) {
  const provider = getProvider(String(body.provider || ''));
  const lang = body.lang === 'en' ? 'en' : 'zh';
  const L = provider.langs[lang];
  const voice = String(body.voice || L.voice).slice(0, 80);
  const text = typeof body.text === 'string' && body.text.trim() ? body.text.trim().slice(0, 300) : SAMPLE[lang];
  const style = provider.supportsStyle ? String(body.style || DEFAULT_STYLE[lang]).slice(0, 1000) : '';
  const buf = await provider.synth({ text, voice, style, model: String(body.model || provider.models[0] || ''), lang, rate: String(body.rate || '') });
  if (provider.ext === 'mp3') return { type: TYPES['.mp3'], buf };
  // browsers cannot play every format (AIFF); convert the preview to MP3
  const tmp = path.join(os.tmpdir(), `coursereel-sample-${Date.now()}.${provider.ext}`);
  fs.writeFileSync(tmp, buf);
  try {
    return { type: TYPES['.mp3'], buf: execFileSync('ffmpeg', ['-v', 'error', '-i', tmp, '-f', 'mp3', '-'], { maxBuffer: 1 << 26 }) };
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

// ------------------------------------------------------------------ routes
/** Returns true if the request was handled. */
export async function handleApi(req, res, url, { previewPort } = {}) {
  const parts = url.pathname.split('/').filter(Boolean).slice(1); // drop "api"
  const m = req.method;
  const [a, b, c, d] = parts;

  if (a === 'meta' && m === 'GET') {
    return ok(res, {
      agents: Object.values(AGENTS).map(({ id, label, models, efforts, install, docs }) => ({ id, label, models, efforts, install, docs })),
      tts: describeProviders(),
      styles: STYLES,
      langs: LANGS,
      defaults: DEFAULT_SETTINGS,
      defaultStyle: DEFAULT_STYLE,
      previewPort,
    });
  }
  if (a === 'doctor' && m === 'GET') {
    if (!doctorCache || url.searchParams.get('refresh') || Date.now() - doctorCache.at > 60000) doctorCache = { at: Date.now(), data: await doctor() };
    return ok(res, doctorCache.data);
  }
  if (a === 'agents' && c === 'models' && m === 'GET') {
    if (!AGENTS[b]) throw new HttpError(404, 'unknown agent');
    return ok(res, await listAgentModels(b));
  }
  if (a === 'env') {
    if (m === 'GET') return ok(res, envStatus());
    if (m === 'POST') return ok(res, updateEnv(await readJsonBody(req)));
  }
  if (a === 'tts' && b === 'sample' && m === 'POST') {
    const { type, buf } = await ttsSample(await readJsonBody(req));
    res.writeHead(200, { 'content-type': type, 'content-length': buf.length, 'cache-control': 'no-store' });
    res.end(buf);
    return;
  }
  if (a !== 'projects') throw new HttpError(404, 'unknown API route');

  if (!b) {
    if (m === 'GET') return ok(res, listProjects());
    if (m === 'POST') {
      const body = await readJsonBody(req);
      const name = String(body.name || '');
      const src = body.sourcesPath ? path.resolve(String(body.sourcesPath)) : '';
      if (src && !fs.existsSync(src)) throw new HttpError(400, `sources path not found: ${src}`);
      try {
        createProject(name, body.course || {});
      } catch (e) {
        throw new HttpError(/exists/.test(e.message) ? 409 : 400, e.message);
      }
      if (body.sourcesPath) importSources(name, String(body.sourcesPath));
      return ok(res, projectView(name), 201);
    }
  }
  const name = projectName(b);
  const dir = projectDir(name);

  if (!c && m === 'GET') return ok(res, projectView(name));
  if (c === 'course' && m === 'POST') {
    try {
      updateCourse(name, await readJsonBody(req));
    } catch (e) {
      throw e instanceof HttpError ? e : new HttpError(400, e.message);
    }
    return ok(res, projectView(name));
  }
  if (c === 'sources') {
    if (d === 'import' && m === 'POST') {
      const body = await readJsonBody(req);
      try {
        return ok(res, importSources(name, String(body.path || '')));
      } catch (e) {
        throw new HttpError(400, e.message);
      }
    }
    if (m === 'GET') return ok(res, listSources(dir));
    const rel = cleanUploadPath(url.searchParams.get('path'));
    const target = safeJoin(path.join(dir, 'sources'), rel);
    if (m === 'PUT' || m === 'POST') {
      await bodyToFile(req, target, MAX_UPLOAD);
      return ok(res, listSources(dir), 201);
    }
    if (m === 'DELETE') {
      fs.rmSync(target, { force: true });
      return ok(res, listSources(dir));
    }
  }
  if (c === 'settings' && m === 'POST') {
    try {
      return ok(res, saveSettings(name, await readJsonBody(req)));
    } catch (e) {
      throw new HttpError(400, e.message);
    }
  }
  if (c === 'run' && m === 'POST') {
    const body = await readJsonBody(req);
    try {
      if (body.settings) saveSettings(name, body.settings);
    } catch (e) {
      throw new HttpError(400, e.message);
    }
    try {
      startRunner(name);
    } catch (e) {
      throw new HttpError(e.status || 500, e.message);
    }
    return ok(res, projectView(name), 202);
  }
  if (c === 'stop' && m === 'POST') return ok(res, { stopping: stopRunner(name) });
  if (c === 'approve' && m === 'POST') {
    const body = await readJsonBody(req);
    let approval;
    try {
      approval = writeApproval(name, body.feedback);
    } catch (e) {
      throw new HttpError(400, e.message);
    }
    if (body.start !== false && !liveState(name).running) startRunner(name);
    return ok(res, { approval, project: projectView(name) });
  }
  if (c === 'reset' && m === 'POST') {
    const body = await readJsonBody(req);
    if (liveState(name).running) throw new HttpError(409, 'stop the run before resetting an episode');
    try {
      resetEpisode(name, String(body.episode || ''), String(body.from || 'check'));
    } catch (e) {
      throw new HttpError(400, e.message);
    }
    return ok(res, projectView(name));
  }
  if (c === 'logs' && m === 'GET') return ok(res, listLogs(name));
  if (c === 'log' && m === 'GET') return ok(res, readLog(name, url.searchParams.get('name'), url.searchParams.get('offset')));
  if (c === 'file' && m === 'GET') return ok(res, readProjectFile(name, url.searchParams.get('path')));
  throw new HttpError(404, 'unknown API route');
}
