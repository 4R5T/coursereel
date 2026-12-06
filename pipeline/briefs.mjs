// Brief templates (prompts/*.md) → the prompt each agent job receives.
// Placeholders are {{NAME}}; every placeholder must get a value, so a typo fails loudly instead of reaching an agent.
import fs from 'node:fs';
import path from 'node:path';
import { PROMPTS } from './paths.mjs';

export function render(template, vars) {
  const missing = new Set();
  const out = template.replace(/\{\{([A-Z0-9_]+)\}\}/g, (_, k) => {
    if (!(k in vars) || vars[k] === undefined || vars[k] === null) {
      missing.add(k);
      return '';
    }
    return String(vars[k]);
  });
  if (missing.size) throw new Error(`brief is missing values for: ${[...missing].join(', ')}`);
  return out.replace(/\n{3,}/g, '\n\n');
}

export function loadPrompt(name, dir = PROMPTS) {
  const f = path.join(dir, name);
  if (!fs.existsSync(f)) throw new Error(`prompt template not found: ${path.relative(process.cwd(), f)}`);
  return fs.readFileSync(f, 'utf8');
}

/** prompts/styles/<style>.md has two parts: "<!-- plan -->" (planner rules) and "<!-- rules -->" (episode rules). */
export function loadStyle(style, dir = PROMPTS) {
  const text = loadPrompt(path.join('styles', `${style}.md`), dir);
  const part = (name) => {
    const m = text.match(new RegExp(`<!--\\s*${name}\\s*-->([\\s\\S]*?)(?=<!--\\s*\\w+\\s*-->|$)`));
    return m ? m[1].trim() : '';
  };
  return { plan: part('plan'), rules: part('rules') };
}

export const LANG_NAMES = { zh: 'Chinese (Mandarin)', en: 'English' };
export const STYLE_NAMES = { lecture: 'lecture series (teach the subject from the ground up)', 'exam-review': 'exam review (rebuild concepts, proofs and problem types for an exam)' };

export function seriesLabel(course) {
  const s = course.series || {};
  return s.zh && s.en && s.zh !== s.en ? `${s.zh} (${s.en})` : s.en || s.zh || course.name || 'Untitled';
}

const audienceOf = (course) => course.audience || (course.style === 'exam-review' ? 'a student reviewing this course for the exam' : 'a viewer meeting the subject for the first time');

// ---------------------------------------------------------------- per job type
export function transcribeBrief(course, { source, kind, output }) {
  return render(loadPrompt('transcribe.md'), {
    SERIES: seriesLabel(course),
    SOURCE: source,
    SOURCE_KIND: kind,
    OUTPUT: output,
    OUTPUT_STEM: output.replace(/\.md$/, ''),
  });
}

export function planBrief(course, { notes, feedback = '' }) {
  const style = loadStyle(course.style);
  return render(loadPrompt('plan.md'), {
    SERIES: seriesLabel(course),
    LANG_NAME: LANG_NAMES[course.lang] || LANG_NAMES.zh,
    STYLE_NAME: STYLE_NAMES[course.style] || course.style,
    AUDIENCE: audienceOf(course),
    USER_NOTES: course.notes ? `Instructions from the course owner (follow them):\n${course.notes}` : '',
    NOTES_LIST: notes.length ? notes.map((n) => `- \`${n.path}\` (${n.lines} lines)`).join('\n') : '- (no notes: plan from the sources/ folder directly)',
    STYLE_PLAN_RULES: style.plan,
    STYLE_RULES: style.rules,
    FEEDBACK: feedback
      ? `## Revision requested\nA plan already exists (docs/PLAN.md, docs/plan.json). The course owner reviewed it and asked for these changes — revise all three files accordingly:\n${feedback}`
      : '',
  });
}

export function episodeBrief(course, ep, { prev, next, reference, tips }) {
  const style = loadStyle(course.style);
  const lang = course.lang === 'en' ? 'en' : 'zh';
  const neighbours = [prev ? `Previous episode: ${prev.id} "${prev.title}".` : 'This is the first episode of the series.',
    next ? `Next episode: ${next.id} "${next.title}".` : 'This is the last episode: instead of a "next" pointer, close with a recap of the whole series (omit `next`).'].join(' ');
  return render(loadPrompt('episode.md'), {
    ID: ep.id,
    NUM: ep.num,
    TITLE: ep.title,
    EN: ep.en || ep.title,
    NEXT_FIELD: next ? `, next '${next.title}'` : '',
    NEIGHBOURS: neighbours,
    SERIES: seriesLabel(course),
    AUDIENCE: audienceOf(course),
    SCOPE: ep.scope || '(see docs/PLAN.md)',
    FOCUS: ep.focus || '(see docs/PLAN.md)',
    SOURCES: ep.sources || '(see docs/PLAN.md)',
    REFERENCE: reference,
    LANG_RULES: loadPrompt(path.join('lang', `${lang}.md`)).trim(),
    STYLE_RULES: style.rules,
    TIPS: tips ? `More tips from earlier episodes of this series:\n${tips}` : '',
    MINUTES: ep.minutes || '10–20',
  });
}

export function factcheckBrief(course, ep, { report }) {
  return render(loadPrompt('factcheck.md'), { ID: ep.id, TITLE: ep.title, SERIES: seriesLabel(course), SOURCES: ep.sources || 'see docs/PLAN.md', REPORT: report });
}

export function fixReviewBrief(course, ep, { report }) {
  return render(loadPrompt('fix-review.md'), { ID: ep.id, TITLE: ep.title, SERIES: seriesLabel(course), REPORT: report });
}

export function fixCheckBrief(course, ep, { checkOutput }) {
  return render(loadPrompt('fix-check.md'), { ID: ep.id, TITLE: ep.title, SERIES: seriesLabel(course), CHECK_OUTPUT: checkOutput.slice(-6000) });
}
