// JSON files of a project: course.json (course info, read by the engine too), .coursereel/settings.json (run settings),
// .coursereel/state.json (progress; written only by the runner), .coursereel/approval.json (plan gate; written by the UI/CLI).
import fs from 'node:fs';
import path from 'node:path';
import { stateDir } from './paths.mjs';

export function readJson(file, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    if (e.code === 'ENOENT') return fallback;
    throw new Error(`could not read ${file}: ${e.message}`);
  }
}

/** Atomic write: readers never see a half-written file. */
export function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`);
  fs.renameSync(tmp, file);
}

export const files = (dir) => ({
  course: path.join(dir, 'course.json'),
  settings: path.join(stateDir(dir), 'settings.json'),
  state: path.join(stateDir(dir), 'state.json'),
  approval: path.join(stateDir(dir), 'approval.json'),
  logs: path.join(stateDir(dir), 'logs'),
  briefs: path.join(stateDir(dir), 'briefs'),
  results: path.join(stateDir(dir), 'results'),
  plan: path.join(dir, 'docs', 'plan.json'),
  planMd: path.join(dir, 'docs', 'PLAN.md'),
});

export const STAGES = ['transcribe', 'plan', 'approve', 'episodes', 'finish'];
export const EPISODE_STEPS = ['author', 'check', 'factcheck', 'fix', 'voice', 'render'];

export function emptyState() {
  return {
    status: 'idle', // idle | running | waiting | done | failed | stopped
    message: '',
    pid: null,
    startedAt: null,
    updatedAt: null,
    stages: Object.fromEntries(STAGES.map((s) => [s, 'pending'])),
    jobs: {},
    episodes: {},
  };
}

export function readState(dir) {
  const s = readJson(files(dir).state, null);
  return s ? { ...emptyState(), ...s, stages: { ...emptyState().stages, ...s.stages } } : emptyState();
}

/**
 * In-memory state with debounced atomic persistence. The runner is the only writer while it runs.
 * update(fn) takes a function that returns a new state (no in-place mutation of the previous one).
 */
export function createStateStore(dir, initial = readState(dir)) {
  let state = initial;
  let timer = null;
  const file = files(dir).state;
  const flush = () => {
    clearTimeout(timer);
    timer = null;
    writeJson(file, state);
  };
  return {
    get: () => state,
    update(fn) {
      state = { ...fn(state), updatedAt: new Date().toISOString() };
      if (!timer) timer = setTimeout(flush, 150);
      return state;
    },
    flush,
  };
}

// --- small immutable helpers for nested state updates ---
export const setStage = (stage, status) => (s) => ({ ...s, stages: { ...s.stages, [stage]: status } });

export const setJob = (id, patch) => (s) => ({ ...s, jobs: { ...s.jobs, [id]: { ...(s.jobs[id] || {}), ...patch } } });

export const setEpisode = (ep, patch) => (s) => {
  const prev = s.episodes[ep] || { steps: {} };
  const steps = patch.steps ? { ...prev.steps, ...patch.steps } : prev.steps;
  return { ...s, episodes: { ...s.episodes, [ep]: { ...prev, ...patch, steps } } };
};

export const setStep = (ep, step, status) => setEpisode(ep, { steps: { [step]: status } });
