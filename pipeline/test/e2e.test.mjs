// End-to-end: the whole pipeline with a stub agent (no LLM), real TTS (macOS say) and real rendering.
// transcribe → plan → wait → revise → wait → approve → 2 episodes (author/check/factcheck/fix/voice/render) → README.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createProject, saveSettings, writeApproval, readProject } from '../project.mjs';
import { runPipeline, resetEpisode } from '../runner.mjs';
import { projectDir } from '../paths.mjs';

const STUB = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'stub-agent.mjs');
const NAME = `test-e2e-${process.pid}`;

test('full pipeline with a stub agent', { skip: process.platform !== 'darwin' && 'needs macOS say for TTS', timeout: 600000 }, async (t) => {
  process.env.COURSEREEL_CLAUDE_BIN = STUB;
  const dir = projectDir(NAME);
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  createProject(NAME, { series: { zh: '微积分', en: 'Calculus' }, lang: 'zh', style: 'lecture' });
  fs.writeFileSync(path.join(dir, 'sources', 'calc.pdf'), 'not really a pdf');
  fs.writeFileSync(path.join(dir, 'sources', 'extra.md'), '# Extra\nplain notes are copied, not transcribed\n');
  saveSettings(NAME, { agent: { id: 'claude' }, tts: { provider: 'say' }, parallel: 2, renderWorkers: 2 });

  // 1st run: transcribe + plan, then wait for approval
  let s = await runPipeline(NAME);
  assert.equal(s.status, 'waiting', s.message);
  assert.equal(s.stages.transcribe, 'done');
  assert.equal(s.stages.plan, 'done');
  assert.ok(fs.existsSync(path.join(dir, 'docs/notes/calc.md')));
  assert.ok(fs.existsSync(path.join(dir, 'docs/notes/extra.md')), 'markdown sources are copied');
  assert.equal(s.jobs['transcribe-calc'].costUsd, 0.01, 'stream-json cost is parsed');
  assert.ok(!s.jobs['transcribe-extra'], 'no agent job for a markdown source');

  // ask for a revision: the planner runs again with the feedback, then waits again
  writeApproval(NAME, 'please revise');
  s = await runPipeline(NAME);
  assert.equal(s.status, 'waiting');
  assert.match(fs.readFileSync(path.join(dir, 'docs/plan.json'), 'utf8'), /修订/);

  // approve: every episode goes through to an MP4
  writeApproval(NAME, '');
  s = await runPipeline(NAME);
  assert.equal(s.status, 'done', s.message);
  for (const id of ['ep01', 'ep02']) {
    const ep = s.episodes[id];
    assert.equal(ep.steps.author, 'done');
    assert.equal(ep.steps.render, 'done', ep.error);
    assert.ok(ep.video && fs.existsSync(path.join(dir, ep.video)), `${id} video exists`);
    assert.ok(ep.duration > 5);
  }
  assert.equal(s.episodes.ep01.steps.fix, 'done', 'ep01 had a review issue → fix ran');
  assert.equal(s.episodes.ep02.steps.fix, 'skipped', 'ep02 review was clean → no fix');
  const course = JSON.parse(fs.readFileSync(path.join(dir, 'course.json'), 'utf8'));
  assert.equal(course.refs.zh, '测试资料', 'plan refs copied into course.json');
  assert.equal(course.tts.provider, 'say');
  assert.match(fs.readFileSync(path.join(dir, 'README.md'), 'utf8'), /链式法则/);
  assert.equal(readProject(NAME).videos.length, 2);

  // a second run has nothing left to do
  s = await runPipeline(NAME);
  assert.equal(s.status, 'done');

  // reset one episode from "render": only that step runs again
  resetEpisode(NAME, 'ep02', 'render');
  s = await runPipeline(NAME);
  assert.equal(s.status, 'done');
  assert.equal(s.episodes.ep02.steps.render, 'done');
});
