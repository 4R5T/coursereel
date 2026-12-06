// Per-episode steps: author → check → fact-check → fix → voice → render.
// Each step is skipped when already done, so a stopped or failed run resumes where it left off.
import fs from 'node:fs';
import path from 'node:path';
import { episodeBrief, factcheckBrief, fixReviewBrief, fixCheckBrief } from './briefs.mjs';
import { collectTips } from './plan.mjs';
import { setStep, setEpisode } from './store.mjs';

const PY = () => process.env.COURSEREEL_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const NODE = process.execPath; // the same node that runs the pipeline, even if "node" is not on PATH

class StepError extends Error {}

/** Parse the summary of tools/check.mjs output. */
export function parseCheck(code, tail) {
  const errs = /✗ (\d+) browser error/.exec(tail);
  const warns = /⚠ (\d+) layout warning/.exec(tail);
  return { ok: code === 0, errors: errs ? Number(errs[1]) : code === 0 ? 0 : 1, warnings: warns ? Number(warns[1]) : 0 };
}

function referenceFor(ctx, ep, first) {
  const firstDone = first && first.id !== ep.id && fs.existsSync(path.join(ctx.dir, 'episodes', first.id, 'episode.js'));
  if (firstDone) return `\`episodes/${first.id}/\` (the first episode of this series — match its visual style and tone) and \`episodes/ref07/\` (formula-heavy patterns: morph, helpers.js, matrices)`;
  return ctx.course.lang === 'en'
    ? '`episodes/ref00-en/` (English narration, standard style) and `episodes/ref07/` (formula-heavy patterns: morph, helpers.js, matrices; its narration is Chinese — read it for the API only). They come from a previous series: copy the craft, not the content'
    : '`episodes/ref00/` (standard style) and `episodes/ref07/` (formula-heavy patterns: morph, helpers.js, matrices). They come from a previous series: copy the craft, not the content';
}

async function step(ctx, ep, name, fn) {
  const st = ctx.store.get().episodes[ep.id]?.steps?.[name];
  if (st === 'done' || st === 'skipped') return;
  ctx.store.update(setStep(ep.id, name, 'running'));
  try {
    const outcome = await fn();
    ctx.store.update(setStep(ep.id, name, outcome === 'skipped' ? 'skipped' : 'done'));
  } catch (e) {
    if (ctx.signal.aborted) {
      ctx.store.update(setStep(ep.id, name, 'pending'));
    } else {
      ctx.store.update((s) => setEpisode(ep.id, { error: `${name}: ${e.message}` })(setStep(ep.id, name, 'failed')(s)));
    }
    throw e;
  }
}

async function check(ctx, ep, { timings = false, logName } = {}) {
  const args = ['tools/check.mjs', ep.id, ...(timings ? ['--timings'] : [])];
  const r = await ctx.tool(logName || `${ep.id}-check`, NODE, args);
  return { ...parseCheck(r.code, r.tail), tail: r.tail };
}

/** check, and if it is not clean, give an agent one chance to fix it. Errors are fatal, warnings are recorded. */
async function checkAndRepair(ctx, ep, tag) {
  let c = await check(ctx, ep);
  if (!c.ok || c.warnings > 0) {
    await ctx.agentJob(`${ep.id}-fixcheck${tag}`, { kind: 'fix', episode: ep.id, role: 'author', prompt: fixCheckBrief(ctx.course, ep, { checkOutput: c.tail }) });
    c = await check(ctx, ep);
  }
  if (!c.ok) throw new StepError(`check still fails (${c.errors} browser error(s)) — see .coursereel/logs/${ep.id}-check.log`);
  ctx.store.update(setEpisode(ep.id, { warnings: c.warnings }));
}

/** author → check → fact-check → fix: everything that needs an agent. */
export async function agentSteps(ctx, ep, { first, prev, next }) {
  const epDir = path.join(ctx.dir, 'episodes', ep.id);
  await step(ctx, ep, 'author', async () => {
    const prompt = episodeBrief(ctx.course, ep, { prev, next, reference: referenceFor(ctx, ep, first), tips: collectTips(ctx.dir, ep.id) });
    await ctx.agentJob(`${ep.id}-author`, { kind: 'author', episode: ep.id, role: 'author', prompt });
    if (!fs.existsSync(path.join(epDir, 'episode.js'))) throw new StepError(`the agent did not create episodes/${ep.id}/episode.js`);
  });
  await step(ctx, ep, 'check', () => checkAndRepair(ctx, ep, ''));
  const report = `work/reviews/${ep.id}.md`;
  await step(ctx, ep, 'factcheck', async () => {
    if (!ctx.settings.factCheck) return 'skipped';
    await ctx.agentJob(`${ep.id}-factcheck`, { kind: 'factcheck', episode: ep.id, role: 'review', prompt: factcheckBrief(ctx.course, ep, { report }) });
    if (!fs.existsSync(path.join(ctx.dir, report))) throw new StepError(`the fact-checker did not write ${report}`);
  });
  await step(ctx, ep, 'fix', async () => {
    const f = path.join(ctx.dir, report);
    if (!ctx.settings.factCheck || !fs.existsSync(f)) return 'skipped';
    if (/^\s*no issues found/im.test(fs.readFileSync(f, 'utf8'))) return 'skipped';
    await ctx.agentJob(`${ep.id}-fix`, { kind: 'fix', episode: ep.id, role: 'author', prompt: fixReviewBrief(ctx.course, ep, { report }) });
    await checkAndRepair(ctx, ep, '2');
  });
}

function asrFlags(dir, ep) {
  const f = path.join(dir, 'episodes', ep.id, 'audio', 'asr.json');
  if (!fs.existsSync(f)) return [];
  try {
    return Object.entries(JSON.parse(fs.readFileSync(f, 'utf8'))).filter(([, r]) => r && r.flag).map(([id]) => id);
  } catch {
    return [];
  }
}

/** Optional Whisper QA: transcribe clips, redo flagged ones once. Problems here never fail the episode. */
async function whisperQa(ctx, ep) {
  const mode = ctx.settings.asrQa;
  if (mode === 'off') return;
  const args = ['tools/asr_qa.py', ep.id, ...(mode === 'suspect' ? ['--suspect', '0.9'] : [])];
  const first = await ctx.tool(`${ep.id}-asr`, PY(), args);
  if (first.code !== 0) {
    ctx.store.update(setEpisode(ep.id, { qa: 'Whisper QA could not run (see log); continuing without it' }));
    return;
  }
  const flagged = asrFlags(ctx.dir, ep);
  if (!flagged.length) {
    ctx.store.update(setEpisode(ep.id, { qa: 'clean' }));
    return;
  }
  const redo = await ctx.tool(`${ep.id}-tts`, NODE, ['tools/tts.mjs', ep.id, '--redo', flagged.join(',')]);
  if (redo.code !== 0) throw new StepError(`TTS redo failed — see .coursereel/logs/${ep.id}-tts.log`);
  await ctx.tool(`${ep.id}-asr`, PY(), ['tools/asr_qa.py', ep.id]);
  const still = asrFlags(ctx.dir, ep);
  ctx.store.update(setEpisode(ep.id, { qa: still.length ? `still flagged after one redo: ${still.join(', ')}` : `fixed ${flagged.length} clip(s)` }));
}

/** voice → render: TTS, optional Whisper QA, alignment and the MP4. */
export async function mediaSteps(ctx, ep) {
  await step(ctx, ep, 'voice', async () => {
    const c = await check(ctx, ep);
    if (!c.ok) throw new StepError('check failed before TTS');
    const tts = await ctx.tool(`${ep.id}-tts`, NODE, ['tools/tts.mjs', ep.id]);
    if (tts.code !== 0) throw new StepError(`TTS failed: ${lastLine(tts.tail)}`);
    await whisperQa(ctx, ep);
    const al = await ctx.tool(`${ep.id}-align`, NODE, ['tools/align-audio.mjs', ep.id]);
    if (al.code !== 0) throw new StepError(`audio alignment failed: ${lastLine(al.tail)}`);
    const c2 = await check(ctx, ep, { timings: true });
    if (!c2.ok) throw new StepError('check --timings failed');
  });
  await step(ctx, ep, 'render', async () => {
    const args = ['tools/render.mjs', ep.id, '--workers', String(ctx.settings.renderWorkers)];
    // lower priority so the machine stays usable while rendering
    const r = process.platform === 'win32' ? await ctx.tool(`${ep.id}-render`, NODE, args) : await ctx.tool(`${ep.id}-render`, 'nice', ['-n', '5', NODE, ...args]);
    if (r.code !== 0) throw new StepError(`render failed: ${lastLine(r.tail)}`);
    const info = JSON.parse(fs.readFileSync(path.join(ctx.dir, 'episodes', ep.id, 'render.json'), 'utf8'));
    ctx.store.update(setEpisode(ep.id, { video: info.file, duration: info.duration }));
  });
}

const lastLine = (s) => String(s).trim().split('\n').filter(Boolean).slice(-1)[0] || 'unknown error';
