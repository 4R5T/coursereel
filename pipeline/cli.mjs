#!/usr/bin/env node
// Command-line interface to the same pipeline the web UI drives.
//
//   node pipeline/cli.mjs list
//   node pipeline/cli.mjs new <name> --title "线性代数" [--en "Linear Algebra"] [--lang zh|en] [--style lecture|exam-review]
//                                    [--audience "..."] [--refs "..."] [--sources /path/to/materials]
//   node pipeline/cli.mjs run <name> [--agent claude] [--model sonnet] [--effort high] [--review-agent codex] [--review-model M]
//                                    [--tts edge] [--voice V] [--parallel 3] [--autonomy standard|full] [--asr off|suspect|full]
//                                    [--auto-approve] [--no-factcheck] [--no-pilot] [--workers 4]
//   node pipeline/cli.mjs status <name>
//   node pipeline/cli.mjs approve <name> [--feedback "make ep03 shorter, merge ep07 and ep08"]
//   node pipeline/cli.mjs reset <name> <ep> [--from check|factcheck|fix|voice|render]
import fs from 'node:fs';
import { parseArgs } from '../kit/tools/lib.mjs';
import { createProject, listProjects, readProject, saveSettings, readSettings, importSources, writeApproval } from './project.mjs';
import { projectDir } from './paths.mjs';
import { runPipeline, resetEpisode } from './runner.mjs';

const USAGE = fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter((l) => l.startsWith('//   ')).map((l) => l.slice(5)).join('\n');

function settingsFromArgs(name, a) {
  const prev = readSettings(projectDir(name));
  const pick = (v, fallback) => (v === undefined || v === true ? fallback : String(v));
  const agentId = pick(a.agent, prev.agent.id);
  return {
    ...prev,
    agent: { id: agentId, model: pick(a.model, agentId === prev.agent.id ? prev.agent.model : ''), effort: pick(a.effort, agentId === prev.agent.id ? prev.agent.effort : '') },
    reviewAgent: { id: pick(a['review-agent'], prev.reviewAgent.id), model: pick(a['review-model'], prev.reviewAgent.model), effort: prev.reviewAgent.effort },
    autonomy: pick(a.autonomy, prev.autonomy),
    parallel: Number(pick(a.parallel, prev.parallel)),
    pilot: a['no-pilot'] ? false : prev.pilot,
    factCheck: a['no-factcheck'] ? false : prev.factCheck,
    autoApprove: a['auto-approve'] ? true : prev.autoApprove,
    tts: { ...prev.tts, provider: pick(a.tts, prev.tts.provider), voice: pick(a.voice, a.tts && a.tts !== prev.tts.provider ? '' : prev.tts.voice) },
    asrQa: pick(a.asr, prev.asrQa),
    renderWorkers: Number(pick(a.workers, prev.renderWorkers)),
  };
}

function printStatus(p) {
  const s = p.state;
  console.log(`${p.name}: ${s.status}${s.message ? ` — ${s.message}` : ''}`);
  console.log(`stages: ${Object.entries(s.stages).map(([k, v]) => `${k}=${v}`).join('  ')}`);
  for (const [id, e] of Object.entries(s.episodes).sort((x, y) => (x[1].num ?? 0) - (y[1].num ?? 0))) {
    const steps = Object.entries(e.steps || {}).map(([k, v]) => `${k}:${v}`).join(' ');
    console.log(`  ${id} ${String(e.title || '').padEnd(24)} ${steps}${e.video ? `  → ${e.video}` : ''}${e.error ? `  ✗ ${e.error}` : ''}`);
  }
  const cost = Object.values(s.jobs).reduce((a, j) => a + (j.costUsd || 0), 0);
  if (cost) console.log(`agent cost so far (reported by Claude Code): $${cost.toFixed(2)}`);
}

async function main() {
  const a = parseArgs(process.argv.slice(2));
  const [cmd, name, ep] = a._;
  switch (cmd) {
    case 'list':
      for (const p of listProjects()) console.log(`${p.name.padEnd(24)} ${p.status.padEnd(9)} ${p.series?.zh || ''} ${p.series?.en || ''}`);
      return;
    case 'new': {
      if (!name || !a.title) throw new Error('usage: new <name> --title "Series title" [--en "English title"] …');
      createProject(name, {
        series: { zh: a.lang === 'en' ? String(a.en || a.title) : String(a.title), en: String(a.en || a.title) },
        refs: a.refs ? { zh: String(a.refs), en: String(a.refs) } : {},
        lang: a.lang ? String(a.lang) : 'zh',
        style: a.style ? String(a.style) : 'lecture',
        audience: a.audience ? String(a.audience) : '',
        notes: a.notes ? String(a.notes) : '',
      });
      if (a.sources) importSources(name, String(a.sources));
      console.log(`✓ created projects/${name}/ — put materials into projects/${name}/sources/, then: node pipeline/cli.mjs run ${name}`);
      return;
    }
    case 'run': {
      if (!name) throw new Error('usage: run <name> [options]');
      if (!a.saved) saveSettings(name, settingsFromArgs(name, a));
      const ctrl = new AbortController();
      for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => ctrl.abort());
      const s = await runPipeline(name, { signal: ctrl.signal });
      console.log(`\n${s.status}: ${s.message}`);
      return;
    }
    case 'status':
      if (!name) throw new Error('usage: status <name>');
      printStatus(readProject(name));
      return;
    case 'approve': {
      if (!name) throw new Error('usage: approve <name> [--feedback "..."]');
      const d = writeApproval(name, a.feedback === true ? '' : a.feedback);
      console.log(d.status === 'approved' ? `✓ plan approved — continue with: node pipeline/cli.mjs run ${name}` : `✓ revision requested — run again to revise: node pipeline/cli.mjs run ${name}`);
      return;
    }
    case 'reset':
      if (!name || !ep) throw new Error('usage: reset <name> <ep> [--from step]');
      resetEpisode(name, ep, a.from ? String(a.from) : 'check');
      console.log(`✓ ${ep} will be redone from "${a.from || 'check'}" on the next run`);
      return;
    default:
      console.log(USAGE);
      process.exitCode = cmd ? 1 : 0;
  }
}

main().catch((e) => {
  console.error(`✗ ${e.message}`);
  process.exit(1);
});
