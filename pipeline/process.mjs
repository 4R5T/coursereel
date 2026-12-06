// Runner processes: liveness checks and the per-project run lock.
// The lock file (.coursereel/run.lock) holds the runner's pid. A pid only counts if that process is still alive AND is a
// pipeline runner, so a stale lock left by a crash or a reboot (pid reused by another program) is never trusted.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { stateDir } from './paths.mjs';

export function isAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
}

/** Alive and running pipeline/cli.mjs (checked with ps where available). */
export function isRunnerProcess(pid) {
  if (!isAlive(pid)) return false;
  if (pid === process.pid) return true;
  if (process.platform === 'win32') return true;
  try {
    const cmd = execFileSync('ps', ['-o', 'command=', '-p', String(pid)], { encoding: 'utf8', timeout: 3000 });
    return /pipeline[\\/]cli\.mjs\s+run\b/.test(cmd);
  } catch {
    return false;
  }
}

export const lockFile = (dir) => path.join(stateDir(dir), 'run.lock');

export function readLockPid(dir) {
  try {
    return Number(fs.readFileSync(lockFile(dir), 'utf8').trim()) || null;
  } catch {
    return null;
  }
}

/** pid of the live runner for this project, or null (a stale lock is removed). */
export function liveRunnerPid(dir) {
  const pid = readLockPid(dir);
  if (!pid) return null;
  if (isRunnerProcess(pid)) return pid;
  fs.rmSync(lockFile(dir), { force: true });
  return null;
}

/**
 * Take the run lock for `pid` atomically. Succeeds if there is no lock, if the lock already names `pid`
 * (the web server writes the child's pid right after spawning it), or if the lock is stale.
 */
export function acquireLock(dir, pid = process.pid) {
  const f = lockFile(dir);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      fs.writeFileSync(f, String(pid), { flag: 'wx' });
      return;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      const owner = readLockPid(dir);
      if (owner === pid) return;
      if (owner && isRunnerProcess(owner)) throw new Error(`another run is already in progress for this project (pid ${owner})`);
      fs.rmSync(f, { force: true });
    }
  }
  throw new Error('could not take the run lock');
}

export function releaseLock(dir, pid = process.pid) {
  if (readLockPid(dir) === pid) fs.rmSync(lockFile(dir), { force: true });
}
