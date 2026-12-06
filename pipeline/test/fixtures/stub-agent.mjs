#!/usr/bin/env node
// A fake coding agent for tests: reads the brief from stdin (or the last argument) and writes the files
// a real agent would write, using the kit's smoke episode as every episode's content. Speaks Claude Code's
// stream-json when asked, so the log parser is exercised too.
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const streamJson = argv.includes('stream-json');
const prompt = process.stdin.isTTY ? argv[argv.length - 1] : fs.readFileSync(0, 'utf8') || argv[argv.length - 1];
const cwd = process.cwd();
const write = (rel, text) => {
  fs.mkdirSync(path.dirname(path.join(cwd, rel)), { recursive: true });
  fs.writeFileSync(path.join(cwd, rel), text);
};
const say = (text) => {
  if (streamJson) console.log(JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text }] } }));
  else console.log(text);
};
if (streamJson) console.log(JSON.stringify({ type: 'system', subtype: 'init', session_id: 'stub-session', model: 'stub' }));

let m;
if ((m = /Write the transcription to: `([^`]+)`/.exec(prompt))) {
  write(m[1], '## Notes\n\nThe derivative of $x^2$ is $2x$.\n\n## Transcription log\nstub\n');
  say(`wrote ${m[1]}`);
} else if (/You are the series planner/.test(prompt)) {
  const revised = /Revision requested/.test(prompt);
  const episodes = [
    { id: 'ep01', num: 1, title: revised ? '导数（修订）' : '导数', en: 'Derivatives', scope: 'what a derivative is', sources: 'docs/notes/calc.md:1-3', focus: 'x squared', minutes: '1' },
    { id: 'ep02', num: 2, title: '链式法则', en: 'The Chain Rule', scope: 'composition', sources: 'docs/notes/calc.md:1-3', focus: 'sin(x^2)', minutes: '1' },
  ];
  write('docs/plan.json', JSON.stringify({ refs: { zh: '测试资料', en: 'Test notes' }, episodes }, null, 2));
  write('docs/PLAN.md', `# Plan\n\n| Ep | id | Title |\n|---|---|---|\n${episodes.map((e) => `| ${e.num} | ${e.id} | ${e.title} |`).join('\n')}\n`);
  write('docs/COURSE.md', '# Course guide\n\nstub\n');
  say(revised ? 'plan revised' : 'plan written');
} else if ((m = /You are producing episode (\w+)/.exec(prompt))) {
  const id = m[1];
  const num = Number(/num (\d+)/.exec(prompt)[1]);
  const title = /title '([^']+)'/.exec(prompt)[1];
  const src = fs.readFileSync(path.join(cwd, 'episodes', 'smoke', 'episode.js'), 'utf8');
  write(`episodes/${id}/episode.js`, src.replace("id: 'smoke'", `id: '${id}'`).replace('num: 99', `num: ${num}`).replace("title: '引擎测试'", `title: '${title}'`));
  write(`work/tips/${id}.md`, `- stub tip from ${id}\n`);
  say(`episode ${id} written`);
} else if ((m = /Write your report to `([^`]+)`/.exec(prompt))) {
  write(m[1], m[1].includes('ep01') ? '- part1.js:1 — stub issue — nit\nVerdict: fine\n' : 'No issues found.\nVerdict: fine\n');
  say('report written');
} else {
  say('nothing to do');
}
if (streamJson) console.log(JSON.stringify({ type: 'result', subtype: 'success', result: 'stub done', total_cost_usd: 0.01, num_turns: 1 }));
