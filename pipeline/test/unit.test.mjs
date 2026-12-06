import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildCommand, parseClaudeStream, AGENTS } from '../agents.mjs';
import { render, loadStyle, planBrief, episodeBrief, factcheckBrief, fixReviewBrief, fixCheckBrief, transcribeBrief } from '../briefs.mjs';
import { validatePlan, slugify, sourceUnits, collectTips } from '../plan.mjs';
import { validateSettings, validateCourse, DEFAULT_SETTINGS } from '../project.mjs';
import { setEpisode, setStep, setJob, emptyState } from '../store.mjs';
import { semaphore } from '../exec.mjs';
import { parseCheck } from '../steps.mjs';
import { projectReadme } from '../readme.mjs';

const course = { name: 'x', series: { zh: '线代', en: 'Linear Algebra' }, lang: 'zh', style: 'lecture', audience: '', notes: '' };
const ep = { id: 'ep01', num: 1, title: '向量', en: 'Vectors', scope: 's', sources: 'docs/notes/a.md:1-9', focus: 'f', minutes: '10' };

test('render fills placeholders and refuses missing ones', () => {
  assert.equal(render('a {{X}} b', { X: 1 }), 'a 1 b');
  assert.throws(() => render('{{X}} {{Y}}', { X: 1 }), /missing values for: Y/);
});

test('every brief renders without missing placeholders', () => {
  for (const style of ['lecture', 'exam-review']) {
    for (const lang of ['zh', 'en']) {
      const c = { ...course, style, lang };
      assert.match(planBrief(c, { notes: [{ path: 'docs/notes/a.md', lines: 10 }] }), /docs\/plan\.json/);
      assert.match(planBrief(c, { notes: [], feedback: 'merge 1 and 2' }), /merge 1 and 2/);
      const e = episodeBrief(c, ep, { prev: null, next: { id: 'ep02', title: '矩阵' }, reference: 'episodes/ref00/', tips: '- tip' });
      assert.match(e, /episode ep01/);
      assert.match(e, lang === 'en' ? /lang: 'en'/ : /Chinese/);
      assert.match(e, style === 'exam-review' ? /Self-test/ : /concrete question/);
      assert.doesNotMatch(e, /\{\{/);
    }
  }
  assert.match(episodeBrief(course, ep, { prev: { id: 'ep00', title: 'x' }, next: null, reference: 'r', tips: '' }), /last episode/);
  assert.match(factcheckBrief(course, ep, { report: 'work/reviews/ep01.md' }), /work\/reviews\/ep01\.md/);
  assert.match(fixReviewBrief(course, ep, { report: 'work/reviews/ep01.md' }), /fact-checker/);
  assert.match(fixCheckBrief(course, ep, { checkOutput: '⚠ 2 layout warning(s)' }), /2 layout warning/);
  assert.match(transcribeBrief(course, { source: 'a.pdf', kind: 'a PDF document', output: 'docs/notes/a.md' }), /docs\/notes\/a-1\.md/);
});

test('style files have both parts', () => {
  for (const s of ['lecture', 'exam-review']) {
    const st = loadStyle(s);
    assert.ok(st.plan.length > 20 && st.rules.length > 50, s);
  }
});

test('buildCommand: every agent gets a model, autonomy flags and the prompt', () => {
  const job = { model: 'm1', effort: '', autonomy: 'standard', cwd: '/tmp/p', prompt: 'PROMPT', resultFile: '/tmp/r.md' };
  const claude = buildCommand({ ...job, agent: 'claude' });
  assert.equal(claude.cmd, 'claude');
  assert.deepEqual(claude.args.slice(0, 4), ['-p', '--output-format', 'stream-json', '--verbose']);
  assert.ok(claude.args.includes('acceptEdits') && claude.args.includes('Bash(node:*)'));
  assert.equal(claude.stdin, 'PROMPT');
  assert.ok(buildCommand({ ...job, agent: 'claude', autonomy: 'full' }).args.includes('bypassPermissions'));
  assert.ok(buildCommand({ ...job, agent: 'claude', effort: 'high' }).args.join(' ').includes('--effort high'));

  const codex = buildCommand({ ...job, agent: 'codex', effort: 'xhigh' });
  assert.deepEqual(codex.args.slice(0, 4), ['exec', '-C', '/tmp/p', '--skip-git-repo-check']);
  assert.ok(codex.args.includes('workspace-write') && codex.args.includes('model_reasoning_effort="xhigh"'));
  assert.equal(codex.args.at(-1), '-');
  assert.ok(buildCommand({ ...job, agent: 'codex', autonomy: 'full' }).args.includes('--dangerously-bypass-approvals-and-sandbox'));

  const gemini = buildCommand({ ...job, agent: 'gemini', autonomy: 'full' });
  assert.ok(gemini.args.includes('yolo') && gemini.args.includes('m1') && gemini.stdin === 'PROMPT');

  const oc = buildCommand({ ...job, agent: 'opencode', effort: 'high' });
  assert.equal(oc.args.at(-1), 'PROMPT');
  assert.equal(oc.stdin, null);
  assert.ok(oc.args.includes('--variant'));

  assert.ok(!buildCommand({ ...job, agent: 'claude', model: '' }).args.includes('--model'), 'empty model = CLI default');
  process.env.COURSEREEL_CODEX_BIN = '/x/stub';
  assert.equal(buildCommand({ ...job, agent: 'codex' }).cmd, '/x/stub');
  delete process.env.COURSEREEL_CODEX_BIN;
  assert.throws(() => buildCommand({ ...job, agent: 'nope' }), /unknown agent/);
});

test('parseClaudeStream turns events into log lines', () => {
  assert.deepEqual(parseClaudeStream('{"type":"assistant","message":{"content":[{"type":"tool_use","name":"Bash","input":{"command":"node tools/check.mjs ep01"}}]}}').lines, ['→ Bash: node tools/check.mjs ep01']);
  const r = parseClaudeStream('{"type":"result","subtype":"success","result":"ok","total_cost_usd":1.5,"num_turns":3,"session_id":"s"}');
  assert.equal(r.result, 'ok');
  assert.equal(r.costUsd, 1.5);
  assert.equal(r.sessionId, 's');
  assert.deepEqual(parseClaudeStream('not json').lines, ['not json']);
  assert.deepEqual(parseClaudeStream('').lines, []);
});

test('validatePlan', () => {
  const good = validatePlan({ refs: { zh: 'a', en: 'b' }, episodes: [{ id: 'ep01', num: 1, title: 'T' }] });
  assert.equal(good.episodes[0].en, '');
  assert.throws(() => validatePlan({ episodes: [] }), /non-empty/);
  assert.throws(() => validatePlan({ episodes: [{ id: 'episode1', num: 1, title: 'T' }] }), /look like "ep01"/);
  assert.throws(() => validatePlan({ episodes: [{ id: 'ep01', num: 1, title: 'T' }, { id: 'ep01', num: 2, title: 'U' }] }), /duplicate/);
  assert.throws(() => validatePlan({ episodes: [{ id: 'ep01', num: 'x', title: 'T' }] }), /num/);
  assert.throws(() => validatePlan({ episodes: [{ id: 'ep01', num: 1 }] }), /title/);
});

test('settings and course validation', () => {
  assert.deepEqual(validateSettings({}), validateSettings(DEFAULT_SETTINGS));
  assert.equal(validateSettings({ agent: { id: 'codex', model: 'gpt-6.2-sol', effort: 'xhigh' } }).agent.model, 'gpt-6.2-sol');
  assert.throws(() => validateSettings({ agent: { id: 'gemini', effort: 'xhigh' } }), /not supported/);
  assert.throws(() => validateSettings({ agent: { id: 'claude', model: 'a b; rm -rf' } }), /unsupported characters/);
  assert.throws(() => validateSettings({ parallel: 99 }), /parallel/);
  assert.throws(() => validateSettings({ tts: { provider: 'nope' } }), /tts.provider/);
  assert.throws(() => validateSettings({ autonomy: 'root' }), /autonomy/);
  assert.equal(validateSettings({ reviewAgent: { id: '' } }).reviewAgent.id, '');
  assert.deepEqual(validateCourse({ series: { en: 'Calc' } }).series, { zh: 'Calc', en: 'Calc' });
  assert.throws(() => validateCourse({ series: {} }), /series name/);
  assert.throws(() => validateCourse({ series: { zh: 'a' }, style: 'vlog' }), /style/);
  assert.throws(() => validateCourse({ series: { zh: 'a\nb' } }), /single line/);
});

test('sources become transcription units', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'coursereel-'));
  fs.mkdirSync(path.join(dir, 'sources', 'Lecture Notes'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'sources', 'HW 1.pdf'), 'x');
  fs.writeFileSync(path.join(dir, 'sources', 'summary.md'), 'x');
  fs.writeFileSync(path.join(dir, 'sources', '讲义.pdf'), 'x');
  fs.writeFileSync(path.join(dir, 'sources', '.DS_Store'), 'x');
  const units = sourceUnits(dir);
  assert.deepEqual(units.map((u) => u.output), ['docs/notes/hw-1.md', 'docs/notes/lecture-notes.md', 'docs/notes/summary.md', 'docs/notes/讲义.md']);
  assert.match(sourceUnits(dir).find((u) => u.entry === '讲义.pdf').output, /讲义/, 'slugs are stable across runs');
  assert.equal(units.find((u) => u.entry === 'summary.md').copy, true);
  assert.match(units.find((u) => u.entry === 'Lecture Notes').kind, /folder/);
  assert.equal(slugify('Week 3: Groups.pdf'), 'week-3-groups');
  assert.equal(slugify('第3周 讲义.pdf'), '第3周-讲义');
  assert.equal(slugify('!!!.pdf'), '');
  fs.mkdirSync(path.join(dir, 'work', 'tips'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'work', 'tips', 'ep01.md'), '- a\n- b\nnot a tip\n');
  fs.writeFileSync(path.join(dir, 'work', 'tips', 'ep02.md'), '- a\n- c\n');
  assert.equal(collectTips(dir, 'ep03'), '- a\n- b\n- c');
  assert.equal(collectTips(dir, 'ep01'), '- a\n- c');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('state helpers never mutate their input', () => {
  const s0 = Object.freeze({ ...emptyState(), episodes: Object.freeze({}), jobs: Object.freeze({}) });
  const s1 = setStep('ep01', 'author', 'done')(s0);
  const s2 = setEpisode('ep01', { title: 'T', steps: { check: 'running' } })(s1);
  const s3 = setJob('j', { status: 'running' })(s2);
  assert.deepEqual(s0.episodes, {});
  assert.deepEqual(s2.episodes.ep01.steps, { author: 'done', check: 'running' });
  assert.equal(s1.episodes.ep01.steps.check, undefined);
  assert.equal(s3.jobs.j.status, 'running');
});

test('semaphore limits concurrency', async () => {
  const lim = semaphore(2);
  let active = 0;
  let peak = 0;
  await Promise.all(Array.from({ length: 6 }, () => lim(async () => {
    active++;
    peak = Math.max(peak, active);
    await new Promise((r) => setTimeout(r, 10));
    active--;
  })));
  assert.equal(peak, 2);
});

test('parseCheck reads the checker summary', () => {
  assert.deepEqual(parseCheck(0, '✓ no layout warnings'), { ok: true, errors: 0, warnings: 0 });
  assert.deepEqual(parseCheck(0, '⚠ 3 layout warning(s):'), { ok: true, errors: 0, warnings: 3 });
  assert.deepEqual(parseCheck(1, '✗ 2 browser error(s):'), { ok: false, errors: 2, warnings: 0 });
});

test('project README lists episodes', () => {
  const plan = { episodes: [{ id: 'ep01', num: 1, title: '向量', en: 'Vectors' }] };
  const out = projectReadme(course, plan, { episodes: { ep01: { duration: 125, video: 'out/EP01-向量.mp4' } } });
  assert.match(out, /# 线代 · Linear Algebra/);
  assert.match(out, /\| 01 \| 向量 \| Vectors \| 2:05 \| `out\/EP01-向量\.mp4` \|/);
});

test('agent registry is complete', () => {
  for (const a of Object.values(AGENTS)) {
    assert.ok(a.id && a.label && a.bin && a.install && a.docs && Array.isArray(a.models) && Array.isArray(a.efforts), a.id);
  }
});
