// Start / stop pipeline runner processes. Each run is a detached `node pipeline/cli.mjs run <name> --saved`
// (its own process group), so it keeps going if the web server restarts.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { REPO, projectDir, stateDir } from '../pipeline/paths.mjs';
import { readState, files, writeJson } from '../pipeline/store.mjs';
import { isAlive, liveRunnerPid, acquireLock, releaseLock } from '../pipeline/process.mjs';

export const runnerPid = (name) => liveRunnerPid(projectDir(name));

/** State as the UI should see it: a "running" state whose process died is reported as interrupted. */
export function liveState(name) {
  const state = readState(projectDir(name));
  const pid = runnerPid(name);
  if (state.status === 'running' && !pid) return { ...state, status: 'stopped', running: false, message: 'The run was interrupted (process ended). Press Continue to resume.', messageCode: 'interrupted', messageVars: {} };
  return { ...state, running: !!pid };
}

/**
 * Spawn a runner. The lock is taken for the child's pid synchronously, right after spawning, so a second request
 * (a double click, the CLI) sees it immediately; the child then re-acquires the same lock as itself.
 */
export function startRunner(name) {
  const dir = projectDir(name);
  if (runnerPid(name)) throw Object.assign(new Error('a run is already in progress for this project'), { status: 409 });
  fs.mkdirSync(stateDir(dir), { recursive: true });
  const out = fs.openSync(path.join(stateDir(dir), 'runner.log'), 'a');
  let child;
  try {
    child = spawn(process.execPath, [path.join(REPO, 'pipeline', 'cli.mjs'), 'run', name, '--saved'], { cwd: REPO, detached: true, stdio: ['ignore', out, out], env: process.env });
  } finally {
    fs.closeSync(out);
  }
  try {
    acquireLock(dir, child.pid);
  } catch (e) {
    child.kill('SIGTERM');
    throw Object.assign(e, { status: 409 });
  }
  child.on('exit', () => releaseLock(dir, child.pid)); // covers a child that dies before taking over the lock
  child.unref();
  return child.pid;
}

const signalGroup = (pid, sig) => {
  try {
    process.kill(-pid, sig); // the runner and every agent / tool it started
    return true;
  } catch {
    try {
      process.kill(pid, sig);
      return true;
    } catch {
      return false;
    }
  }
};

/** SIGTERM to the whole process group; the runner records its steps as stopped. SIGKILL after a grace period. */
export function stopRunner(name, graceMs = 8000) {
  const pid = runnerPid(name);
  if (!pid) return false;
  if (!signalGroup(pid, 'SIGTERM')) return false;
  setTimeout(() => {
    if (!isAlive(pid)) return;
    signalGroup(pid, 'SIGKILL');
    markStopped(name, pid);
  }, graceMs).unref();
  return true;
}

/** Used only after a forced kill, when the runner could not record it itself. */
function markStopped(name, pid) {
  const dir = projectDir(name);
  const s = readState(dir);
  const pend = (v) => (v === 'running' ? 'pending' : v);
  const episodes = Object.fromEntries(Object.entries(s.episodes).map(([id, e]) => [id, { ...e, steps: Object.fromEntries(Object.entries(e.steps || {}).map(([k, v]) => [k, pend(v)])) }]));
  const stages = Object.fromEntries(Object.entries(s.stages).map(([k, v]) => [k, pend(v)]));
  const jobs = Object.fromEntries(Object.entries(s.jobs).map(([id, j]) => [id, j.status === 'running' ? { ...j, status: 'stopped' } : j]));
  writeJson(files(dir).state, { ...s, status: 'stopped', pid: null, message: 'Stopped', messageCode: 'stopped', messageVars: {}, stages, episodes, jobs });
  releaseLock(dir, pid);
}
