// Projects: one folder per course under projects/<name>/, created as a copy of kit/.
// A copy (not a link) keeps finished courses reproducible: later engine changes never alter them.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { KIT, PROJECTS, projectDir } from './paths.mjs';
import { AGENTS } from './agents.mjs';
import { files, readJson, writeJson, readState } from './store.mjs';
import { PROVIDERS } from '../kit/tools/tts/providers.mjs';
import { liveRunnerPid } from './process.mjs';

export const STYLES = ['lecture', 'exam-review'];
export const LANGS = ['zh', 'en'];
export const AUTONOMY = ['standard', 'full'];
export const ASR_MODES = ['off', 'suspect', 'full'];

const KIT_SKIP = new Set(['out', 'node_modules', '.DS_Store']);
const GENERATED = new Set(['script.md', 'subtitles.srt', 'tts_segments.json', 'tts_script.txt', 'render.json', 'audio']);

export const DEFAULT_SETTINGS = Object.freeze({
  agent: { id: 'claude', model: '', effort: '' },
  reviewAgent: { id: '', model: '', effort: '' }, // empty id = same as agent
  autonomy: 'standard',
  parallel: 3,
  pilot: true,
  factCheck: true,
  autoApprove: false,
  tts: { provider: 'edge', voice: '', model: '', style: '', rate: '' },
  asrQa: 'off',
  renderWorkers: 4,
});

// ------------------------------------------------------------------ validation
const str = (v, max, field, { required = false } = {}) => {
  if (v === undefined || v === null) v = '';
  if (typeof v !== 'string') throw new Error(`${field} must be a string`);
  const t = v.trim();
  if (required && !t) throw new Error(`${field} is required`);
  if (t.length > max) throw new Error(`${field} is too long (max ${max} characters)`);
  return t;
};
const oneLine = (v, max, field) => {
  const t = str(v, max, field);
  if (/[\r\n\0]/.test(t)) throw new Error(`${field} must be a single line`);
  return t;
};
const int = (v, lo, hi, field) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < lo || n > hi) throw new Error(`${field} must be an integer between ${lo} and ${hi}`);
  return n;
};
const oneOf = (v, list, field) => {
  if (!list.includes(v)) throw new Error(`${field} must be one of: ${list.join(', ')}`);
  return v;
};
const MODEL_RE = /^[A-Za-z0-9._:/@+-]*$/;

function agentChoice(v = {}, field, { optional = false } = {}) {
  const id = oneLine(v.id, 32, `${field}.id`);
  if (optional && !id) return { id: '', model: '', effort: '' };
  oneOf(id, Object.keys(AGENTS), `${field}.id`);
  const model = oneLine(v.model, 120, `${field}.model`);
  if (!MODEL_RE.test(model)) throw new Error(`${field}.model contains unsupported characters`);
  const effort = oneLine(v.effort, 16, `${field}.effort`);
  if (effort && !AGENTS[id].efforts.includes(effort)) throw new Error(`${field}.effort "${effort}" is not supported by ${AGENTS[id].label}`);
  return { id, model, effort };
}

/** Validate run settings from the UI/CLI. Returns a clean copy; throws with a readable message. */
export function validateSettings(input = {}) {
  const s = { ...DEFAULT_SETTINGS, ...input };
  const tts = { ...DEFAULT_SETTINGS.tts, ...(input.tts || {}) };
  oneOf(tts.provider, Object.keys(PROVIDERS), 'tts.provider');
  return {
    agent: agentChoice(s.agent, 'agent'),
    reviewAgent: agentChoice(s.reviewAgent, 'reviewAgent', { optional: true }),
    autonomy: oneOf(s.autonomy, AUTONOMY, 'autonomy'),
    parallel: int(s.parallel, 1, 8, 'parallel'),
    pilot: Boolean(s.pilot),
    factCheck: Boolean(s.factCheck),
    autoApprove: Boolean(s.autoApprove),
    tts: {
      provider: tts.provider,
      voice: oneLine(tts.voice, 80, 'tts.voice'),
      model: oneLine(tts.model, 80, 'tts.model'),
      style: str(tts.style, 1000, 'tts.style'),
      rate: oneLine(tts.rate, 16, 'tts.rate'),
    },
    asrQa: oneOf(s.asrQa, ASR_MODES, 'asrQa'),
    renderWorkers: int(s.renderWorkers, 1, 16, 'renderWorkers'),
  };
}

/** Validate course info (course.json fields the user controls). */
export function validateCourse(input = {}) {
  const series = input.series || {};
  const refs = input.refs || {};
  const zh = oneLine(series.zh, 80, 'series.zh');
  const en = oneLine(series.en, 80, 'series.en');
  if (!zh && !en) throw new Error('series name is required (Chinese or English)');
  return {
    series: { zh: zh || en, en: en || zh },
    refs: { zh: oneLine(refs.zh, 200, 'refs.zh'), en: oneLine(refs.en, 200, 'refs.en') },
    lang: oneOf(input.lang || 'zh', LANGS, 'lang'),
    style: oneOf(input.style || 'lecture', STYLES, 'style'),
    audience: str(input.audience, 2000, 'audience'),
    notes: str(input.notes, 4000, 'notes'),
  };
}

// ------------------------------------------------------------------ projects
function copyKit(dest) {
  fs.cpSync(KIT, dest, {
    recursive: true,
    filter: (src) => {
      const rel = path.relative(KIT, src);
      if (!rel) return true;
      const parts = rel.split(path.sep);
      if (KIT_SKIP.has(parts[0]) || parts.includes('.DS_Store') || parts.includes('__pycache__')) return false;
      if (parts[0] === 'episodes' && parts.length >= 3 && GENERATED.has(parts[2])) return false;
      return true;
    },
  });
}

/** Create projects/<name>/ from the kit and write course.json. Fails if the folder exists. */
export function createProject(name, courseInput) {
  const dir = projectDir(name);
  const course = validateCourse(courseInput);
  if (fs.existsSync(dir)) throw new Error(`project "${name}" already exists`);
  fs.mkdirSync(PROJECTS, { recursive: true });
  copyKit(dir);
  for (const d of ['sources', 'docs/notes', 'work/reviews']) fs.mkdirSync(path.join(dir, d), { recursive: true });
  writeJson(files(dir).course, { name, ...course, modules: {}, createdAt: new Date().toISOString() });
  return readProject(name);
}

export function updateCourse(name, patch) {
  const dir = projectDir(name);
  const prev = readJson(files(dir).course, {});
  const next = validateCourse({ ...prev, ...patch, series: { ...prev.series, ...(patch.series || {}) }, refs: { ...prev.refs, ...(patch.refs || {}) } });
  writeJson(files(dir).course, { ...prev, ...next });
  return readProject(name);
}

export function saveSettings(name, input) {
  const settings = validateSettings(input);
  writeJson(files(projectDir(name)).settings, settings);
  return settings;
}

export function readSettings(dir) {
  return validateSettings(readJson(files(dir).settings, {}) || {});
}

export function listProjects() {
  if (!fs.existsSync(PROJECTS)) return [];
  return fs
    .readdirSync(PROJECTS)
    .filter((n) => !n.startsWith('.') && fs.existsSync(path.join(PROJECTS, n, 'course.json')))
    .sort()
    .map((name) => {
      const dir = path.join(PROJECTS, name);
      const course = readJson(files(dir).course, {});
      const state = readState(dir);
      const status = state.status === 'running' && !liveRunnerPid(dir) ? 'stopped' : state.status;
      return { name, series: course.series, lang: course.lang, style: course.style, status, updatedAt: state.updatedAt };
    });
}

/** Source files (relative paths) the user put into sources/. */
export function listSources(dir) {
  const root = path.join(dir, 'sources');
  const out = [];
  const walk = (d) => {
    if (!fs.existsSync(d)) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name.startsWith('.')) continue;
      const f = path.join(d, e.name);
      if (e.isDirectory()) walk(f);
      else out.push({ path: path.relative(root, f), size: fs.statSync(f).size });
    }
  };
  walk(root);
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

/** Finished videos: every MP4 under out/ (and module output folders), newest first. */
export function listVideos(dir) {
  const out = [];
  const walk = (d, depth) => {
    if (!fs.existsSync(d) || depth > 2) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (['tmp', 'snapshots', 'audition'].includes(e.name)) continue;
      const f = path.join(d, e.name);
      if (e.isDirectory()) walk(f, depth + 1);
      else if (e.name.endsWith('.mp4')) {
        const st = fs.statSync(f);
        out.push({ path: path.relative(dir, f), size: st.size, mtime: st.mtimeMs });
      }
    }
  };
  walk(path.join(dir, 'out'), 0);
  const course = readJson(files(dir).course, {});
  for (const m of Object.values(course.modules || {})) if (m.outDir) walk(path.join(dir, m.outDir), 1);
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

export function readProject(name) {
  const dir = projectDir(name);
  if (!fs.existsSync(files(dir).course)) throw new Error(`project "${name}" not found`);
  const plan = readJson(files(dir).plan, null);
  return {
    name,
    dir,
    course: readJson(files(dir).course, {}),
    settings: readSettings(dir),
    state: readState(dir),
    plan,
    planMd: fs.existsSync(files(dir).planMd) ? fs.readFileSync(files(dir).planMd, 'utf8') : '',
    sources: listSources(dir),
    videos: listVideos(dir),
  };
}

/** Copy course materials (a folder or a single file) into projects/<name>/sources/. */
export function importSources(name, src) {
  const from = path.resolve(String(src || ''));
  if (!src || !fs.existsSync(from)) throw new Error(`sources path not found: ${from}`);
  const dest = path.join(projectDir(name), 'sources');
  fs.mkdirSync(dest, { recursive: true });
  if (fs.statSync(from).isDirectory()) fs.cpSync(from, dest, { recursive: true, filter: (f) => !path.basename(f).startsWith('.') });
  else fs.copyFileSync(from, path.join(dest, path.basename(from)));
  return listSources(projectDir(name));
}

/** Plan gate: no feedback = approve; feedback = ask the planner for a revision. */
export function writeApproval(name, feedback) {
  const text = String(feedback || '').trim();
  if (text.length > 4000) throw new Error('feedback is too long (max 4000 characters)');
  const data = text
    ? { status: 'revise', feedback: text, id: crypto.randomBytes(4).toString('hex'), at: new Date().toISOString() }
    : { status: 'approved', at: new Date().toISOString() };
  writeJson(files(projectDir(name)).approval, data);
  return data;
}
