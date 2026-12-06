// Failure paths: missing binaries, early-exiting children, run-lock races, English voices.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { runProcess } from '../exec.mjs';
import { acquireLock, releaseLock, readLockPid, liveRunnerPid } from '../process.mjs';
import { createProject } from '../project.mjs';
import { projectDir } from '../paths.mjs';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'coursereel-rb-'));

test('a missing binary rejects with a readable error instead of crashing', async () => {
  const dir = tmp();
  await assert.rejects(runProcess({ cmd: 'coursereel-no-such-binary-xyz', args: [], cwd: dir, logFile: path.join(dir, 'x.log') }), /not found on PATH/);
  assert.match(fs.readFileSync(path.join(dir, 'x.log'), 'utf8'), /could not start/);
});

test('a child that exits without reading a large brief does not crash the runner (EPIPE)', async () => {
  const dir = tmp();
  const r = await runProcess({ cmd: process.execPath, args: ['-e', 'process.exit(3)'], cwd: dir, logFile: path.join(dir, 'x.log'), stdin: 'x'.repeat(2_000_000) });
  assert.equal(r.code, 3);
});

test('abort kills the child and reports aborted', async () => {
  const dir = tmp();
  const ctrl = new AbortController();
  const p = runProcess({ cmd: process.execPath, args: ['-e', 'setTimeout(() => {}, 60000)'], cwd: dir, logFile: path.join(dir, 'x.log'), signal: ctrl.signal });
  setTimeout(() => ctrl.abort(), 200);
  const r = await p;
  assert.equal(r.aborted, true);
});

test('run lock: one owner at a time; stale and non-runner pids are taken over', () => {
  const dir = tmp();
  acquireLock(dir, process.pid);
  acquireLock(dir, process.pid); // re-entrant for the same pid (server writes the child pid, the child re-acquires)
  assert.throws(() => acquireLock(dir, process.pid + 1), /already in progress/);
  releaseLock(dir, process.pid);
  assert.equal(readLockPid(dir), null);
  fs.mkdirSync(path.join(dir, '.coursereel'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.coursereel', 'run.lock'), '999999'); // dead pid
  acquireLock(dir, 4242);
  assert.equal(readLockPid(dir), 4242);
  // a live process that is not a pipeline runner (pid reuse after a crash) is not trusted
  const sleeper = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 30000)']);
  fs.writeFileSync(path.join(dir, '.coursereel', 'run.lock'), String(sleeper.pid));
  assert.equal(liveRunnerPid(dir), process.platform === 'win32' ? sleeper.pid : null);
  sleeper.kill();
});

test('an English course (ids without -en) is voiced with the English voice', () => {
  const name = `test-en-${process.pid}`;
  const dir = projectDir(name);
  try {
    createProject(name, { series: { en: 'Calculus' }, lang: 'en' });
    const course = JSON.parse(fs.readFileSync(path.join(dir, 'course.json'), 'utf8'));
    fs.writeFileSync(path.join(dir, 'course.json'), JSON.stringify({ ...course, tts: { provider: 'edge', voice: { en: 'en-US-AndrewNeural' } } }));
    fs.mkdirSync(path.join(dir, 'episodes', 'ep01'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'episodes', 'ep01', 'episode.js'), 'export default {}');
    fs.writeFileSync(path.join(dir, 'episodes', 'ep01', 'tts_segments.json'), JSON.stringify({ lang: 'en', segments: [{ id: 'a.1', text: 'Hello there.' }] }));
    const out = execFileSync(process.execPath, ['tools/tts.mjs', 'ep01', '--dry'], { cwd: dir, encoding: 'utf8' });
    assert.match(out, /voice en-US-AndrewNeural/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
