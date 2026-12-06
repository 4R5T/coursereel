// The pipeline: transcribe → plan → (approve) → episodes (author/check/fact-check/fix/voice/render) → finish.
// One runner process per project. It owns .coursereel/state.json while it runs; the UI only reads it.
import fs from 'node:fs';
import path from 'node:path';
import { projectDir, REPO } from './paths.mjs';
import { files, readJson, writeJson, createStateStore, setStage, setJob, setEpisode, EPISODE_STEPS } from './store.mjs';
import { readSettings } from './project.mjs';
import { runAgentJob, runTool, semaphore } from './exec.mjs';
import { transcribeBrief, planBrief } from './briefs.mjs';
import { sourceUnits, listNotes, unitDone, readPlan } from './plan.mjs';
import { agentSteps, mediaSteps } from './steps.mjs';
import { writeProjectReadme } from './readme.mjs';
import { loadDotEnv } from '../kit/tools/lib.mjs';
import { acquireLock, releaseLock } from './process.mjs';

class Halt extends Error {} // stop the run cleanly (waiting for approval, nothing to do …)

function createContext(name, signal) {
  const dir = projectDir(name);
  if (!fs.existsSync(files(dir).course)) throw new Error(`project "${name}" not found`);
  loadDotEnv(path.join(dir, '.env'), { override: true }); // a project's own keys win over the repo's
  loadDotEnv(path.join(REPO, '.env'));
  const course = readJson(files(dir).course, {});
  const settings = readSettings(dir);
  const store = createStateStore(dir);
  const ctx = { dir, name, course, settings, store, signal, agentSem: semaphore(settings.parallel), mediaSem: semaphore(1) };

  /** Run one agent job under the agent semaphore and record it in state.jobs. */
  ctx.agentJob = (id, { kind, episode = null, role = 'author', prompt }) =>
    ctx.agentSem(async () => {
      if (signal.aborted) throw new Halt('stopped');
      const choice = role === 'review' && settings.reviewAgent.id ? settings.reviewAgent : settings.agent;
      const f = files(dir);
      const log = path.join(f.logs, `${id}.log`);
      store.update(setJob(id, { kind, episode, status: 'running', agent: choice.id, model: choice.model || 'default', log: path.relative(dir, log), startedAt: new Date().toISOString(), endedAt: null, error: '' }));
      try {
        const r = await runAgentJob({
          agent: choice.id, model: choice.model, effort: choice.effort, autonomy: settings.autonomy, cwd: dir, prompt, signal,
          briefFile: path.join(f.briefs, `${id}.md`), logFile: log, resultFile: path.join(f.results, `${id}.md`),
        });
        if (r.aborted) throw new Halt('stopped');
        const status = r.code === 0 ? 'done' : 'failed';
        store.update(setJob(id, { status, endedAt: new Date().toISOString(), costUsd: r.costUsd, error: r.code === 0 ? '' : `exit code ${r.code}` }));
        if (r.code !== 0) throw new Error(`${choice.id} exited with code ${r.code} — see ${path.relative(dir, log)}`);
        return r;
      } catch (e) {
        if (!(e instanceof Halt) && store.get().jobs[id]?.status === 'running') store.update(setJob(id, { status: 'failed', endedAt: new Date().toISOString(), error: e.message }));
        if (e instanceof Halt) store.update(setJob(id, { status: 'stopped', endedAt: new Date().toISOString() }));
        throw e;
      }
    });

  /** Run a kit tool in the project folder. */
  ctx.tool = async (logName, cmd, args, opts = {}) => {
    if (signal.aborted) throw new Halt('stopped');
    const r = await runTool({ cmd, args, cwd: dir, logFile: path.join(files(dir).logs, `${logName}.log`), signal, ...opts });
    if (r.aborted) throw new Halt('stopped');
    return r;
  };
  return ctx;
}

/** Status line. `code` + `vars` let the UI show it in the viewer's language; `text` is the English fallback. */
const message = (ctx, text, code = '', vars = {}) => ctx.store.update((s) => ({ ...s, message: text, messageCode: code, messageVars: vars }));

// ------------------------------------------------------------------ stages
async function transcribeStage(ctx) {
  const units = sourceUnits(ctx.dir);
  if (!units.length) {
    if (listNotes(ctx.dir).length) return 'skipped';
    throw new Error('sources/ is empty — add course materials (PDF, slides, notes, …) first');
  }
  message(ctx, `Transcribing ${units.length} source item(s)`, 'transcribing', { n: units.length });
  const results = await Promise.allSettled(units.map(async (u) => {
    if (unitDone(ctx.dir, u)) return;
    if (u.copy) {
      fs.copyFileSync(path.join(ctx.dir, 'sources', u.entry), path.join(ctx.dir, u.output));
      return;
    }
    await ctx.agentJob(`transcribe-${path.basename(u.output, '.md')}`, { kind: 'transcribe', prompt: transcribeBrief(ctx.course, { source: u.entry, kind: u.kind, output: u.output }) });
    if (!unitDone(ctx.dir, u)) throw new Error(`no notes were written for sources/${u.entry}`);
  }));
  rethrowFirst(results, 'transcription');
  return 'done';
}

async function planStage(ctx, { feedback = '', jobId = 'plan' } = {}) {
  message(ctx, feedback ? 'Revising the episode plan' : 'Writing the episode plan', feedback ? 'revising' : 'planning');
  const notes = listNotes(ctx.dir);
  let lastError = '';
  for (let attempt = 1; attempt <= 2; attempt++) {
    const extra = lastError ? `\n\n## Your previous attempt was rejected\n${lastError}\nFix docs/plan.json (and the other files if needed).` : '';
    await ctx.agentJob(attempt === 1 ? jobId : `${jobId}-retry`, { kind: 'plan', prompt: planBrief(ctx.course, { notes, feedback }) + extra });
    try {
      const plan = readPlan(ctx.dir);
      if (!fs.existsSync(path.join(ctx.dir, 'docs', 'COURSE.md'))) throw new Error('docs/COURSE.md was not written');
      return plan;
    } catch (e) {
      lastError = e.message;
    }
  }
  throw new Error(`the plan is invalid: ${lastError}`);
}

/** Copy the plan's references into course.json (if the user left them empty) and the TTS choice for the tools. */
function syncCourse(ctx, plan) {
  const prev = readJson(files(ctx.dir).course, {});
  const refs = prev.refs?.zh || prev.refs?.en ? prev.refs : plan.refs;
  const t = ctx.settings.tts;
  const tts = { provider: t.provider, ...(t.model && { model: t.model }), ...(t.style && { style: t.style }), ...(t.rate && { rate: t.rate }), ...(t.voice && { voice: { [prev.lang || 'zh']: t.voice } }) };
  const next = { ...prev, refs, tts };
  writeJson(files(ctx.dir).course, next);
  ctx.course = next;
}

/** Plan gate. Returns true when approved; otherwise handles a revision request or halts in "waiting". */
async function approveStage(ctx) {
  if (ctx.settings.autoApprove) return true;
  const approval = readJson(files(ctx.dir).approval, {}) || {};
  if (approval.status === 'approved') return true;
  const consumed = ctx.store.get().planRevision;
  if (approval.status === 'revise' && approval.id && approval.id !== consumed) {
    await planStage(ctx, { feedback: approval.feedback, jobId: `plan-rev-${approval.id}` });
    ctx.store.update((s) => ({ ...s, planRevision: approval.id }));
  }
  ctx.store.update((s) => ({ ...setStage('approve', 'waiting')(s), status: 'waiting', message: 'The episode plan is ready — review docs/PLAN.md and approve it (or ask for changes)', messageCode: 'planReady', messageVars: {} }));
  throw new Halt('waiting for approval');
}

async function episodesStage(ctx, plan) {
  const eps = [...plan.episodes].sort((a, b) => a.num - b.num);
  for (const ep of eps) {
    const prev = ctx.store.get().episodes[ep.id];
    const steps = Object.fromEntries(EPISODE_STEPS.map((k) => [k, prev?.steps?.[k] === 'done' || prev?.steps?.[k] === 'skipped' ? prev.steps[k] : 'pending']));
    ctx.store.update(setEpisode(ep.id, { num: ep.num, title: ep.title, en: ep.en, steps, error: '' }));
  }
  const first = eps[0];
  const neighbours = (i) => ({ first, prev: eps[i - 1], next: eps[i + 1] });
  const chain = async (ep, i) => {
    await agentSteps(ctx, ep, neighbours(i));
    await ctx.mediaSem(() => mediaSteps(ctx, ep));
  };
  const running = [];
  let rest = eps.map((ep, i) => [ep, i]);
  if (ctx.settings.pilot && eps.length > 1) {
    message(ctx, `Pilot episode ${first.id}: setting the visual style for the series`, 'pilot', { id: first.id });
    try {
      await agentSteps(ctx, first, neighbours(0));
      running.push(ctx.mediaSem(() => mediaSteps(ctx, first)));
    } catch (e) {
      if (e instanceof Halt) throw e;
      throw new Error(`pilot episode ${first.id} failed: ${e.message}`);
    }
    rest = rest.slice(1);
  }
  message(ctx, `Producing ${eps.length} episode(s), up to ${ctx.settings.parallel} agents at a time`, 'producing', { n: eps.length, p: ctx.settings.parallel });
  const results = await Promise.allSettled([...running, ...rest.map(([ep, i]) => chain(ep, i))]);
  if (results.some((r) => r.status === 'rejected' && r.reason instanceof Halt)) throw new Halt('stopped');
  const failed = results.filter((r) => r.status === 'rejected').length;
  if (failed) throw new Error(`${failed} episode(s) failed — fix the cause and press Start again to retry them (finished steps are kept)`);
}

function rethrowFirst(results, what) {
  const halted = results.find((r) => r.status === 'rejected' && r.reason instanceof Halt);
  if (halted) throw halted.reason;
  const bad = results.filter((r) => r.status === 'rejected');
  if (bad.length) throw new Error(`${bad.length} ${what} job(s) failed: ${bad[0].reason.message}`);
}

async function stage(ctx, name, fn) {
  const st = ctx.store.get().stages[name];
  if (st === 'done' || st === 'skipped') return st;
  ctx.store.update(setStage(name, 'running'));
  try {
    const out = await fn();
    ctx.store.update(setStage(name, out === 'skipped' ? 'skipped' : 'done'));
    return out;
  } catch (e) {
    if (!(e instanceof Halt)) ctx.store.update(setStage(name, 'failed'));
    else if (ctx.store.get().stages[name] === 'running') ctx.store.update(setStage(name, 'pending'));
    throw e;
  }
}

// ------------------------------------------------------------------ entry point
export async function runPipeline(name, { signal = new AbortController().signal } = {}) {
  acquireLock(projectDir(name)); // throws if another runner owns this project; state is left untouched
  let ctx;
  try {
    ctx = createContext(name, signal);
  } catch (e) {
    releaseLock(projectDir(name));
    throw e;
  }
  reopenTranscription(ctx);
  ctx.store.update((s) => ({ ...s, status: 'running', pid: process.pid, startedAt: new Date().toISOString(), message: 'Starting', messageCode: 'starting', messageVars: {}, settings: ctx.settings }));
  try {
    await stage(ctx, 'transcribe', () => transcribeStage(ctx));
    await stage(ctx, 'plan', () => planStage(ctx));
    const plan = readPlan(ctx.dir);
    await stage(ctx, 'approve', () => approveStage(ctx));
    syncCourse(ctx, plan);
    await stage(ctx, 'episodes', () => episodesStage(ctx, readPlan(ctx.dir)));
    await stage(ctx, 'finish', () => writeProjectReadme(ctx.dir, readPlan(ctx.dir), ctx.store.get()));
    ctx.store.update((s) => ({ ...s, status: 'done', pid: null, message: 'All episodes rendered', messageCode: 'allDone', messageVars: {} }));
  } catch (e) {
    if (e instanceof Halt) {
      ctx.store.update((s) => (s.status === 'waiting' ? { ...s, pid: null } : { ...s, status: 'stopped', pid: null, message: 'Stopped', messageCode: 'stopped', messageVars: {} }));
    } else {
      ctx.store.update((s) => ({ ...s, status: 'failed', pid: null, message: e.message, messageCode: '', messageVars: {} }));
      process.exitCode = 1;
    }
  } finally {
    ctx.store.flush();
    releaseLock(ctx.dir);
  }
  return ctx.store.get();
}

/** Materials added after transcription but before planning get transcribed too (later additions need a re-plan). */
function reopenTranscription(ctx) {
  const st = ctx.store.get().stages;
  if (st.transcribe !== 'done' || st.plan === 'done') return;
  if (sourceUnits(ctx.dir).some((u) => !unitDone(ctx.dir, u))) ctx.store.update(setStage('transcribe', 'pending'));
}

/** Reset an episode from a step onwards (and the stages after it), e.g. after editing its code by hand. */
export function resetEpisode(name, epId, fromStep = 'check') {
  const dir = projectDir(name);
  const idx = EPISODE_STEPS.indexOf(fromStep);
  if (idx < 0) throw new Error(`unknown step "${fromStep}" (expected one of ${EPISODE_STEPS.join(', ')})`);
  const store = createStateStore(dir);
  const ep = store.get().episodes[epId];
  if (!ep) throw new Error(`episode ${epId} is not in this project's state`);
  const steps = Object.fromEntries(Object.entries(ep.steps).map(([k, v]) => [k, EPISODE_STEPS.indexOf(k) >= idx ? 'pending' : v]));
  store.update((s) => setStage('finish', 'pending')(setStage('episodes', 'pending')(setEpisode(epId, { steps, error: '' })(s))));
  store.flush();
  return store.get();
}
