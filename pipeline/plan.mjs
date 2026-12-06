// Helpers for the transcribe and plan stages: what is in sources/, what is in docs/notes/, and plan.json validation.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const TEXT_EXT = new Set(['.md', '.markdown', '.txt']);
const KINDS = {
  '.pdf': 'a PDF document',
  '.html': 'an HTML page', '.htm': 'an HTML page',
  '.pptx': 'a PowerPoint deck', '.ppt': 'a PowerPoint deck', '.key': 'a Keynote deck',
  '.docx': 'a Word document', '.doc': 'a Word document',
  '.png': 'an image', '.jpg': 'an image', '.jpeg': 'an image', '.heic': 'an image',
  '.ipynb': 'a Jupyter notebook', '.tex': 'a LaTeX source', '.srt': 'a subtitle transcript', '.vtt': 'a subtitle transcript',
};

/** File-name-safe slug that keeps letters of any script ("第3周 讲义.pdf" → "第3周-讲义"). */
export function slugify(name) {
  return String(name)
    .normalize('NFKC')
    .replace(/\.[a-z0-9]+$/i, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

/**
 * One transcription unit per top-level entry of sources/ (a file or a folder).
 * Plain text/markdown files are copied, everything else goes to an agent.
 * Returns [{ entry, kind, output, copy }], output relative to the project root.
 */
export function sourceUnits(dir) {
  const root = path.join(dir, 'sources');
  if (!fs.existsSync(root)) return [];
  const used = new Set();
  return fs
    .readdirSync(root, { withFileTypes: true })
    .filter((e) => !e.name.startsWith('.'))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((e, i) => {
      // stable per name (not per position), so adding a file later never renames another file's notes
      let slug = slugify(e.name) || `source-${crypto.createHash('sha1').update(e.name).digest('hex').slice(0, 6)}`;
      while (used.has(slug)) slug = `${slug}-${i + 1}`;
      used.add(slug);
      const ext = path.extname(e.name).toLowerCase();
      const isDir = e.isDirectory();
      return {
        entry: e.name,
        kind: isDir ? 'a folder — transcribe every file in it, in a sensible order (by lecture/week/number)' : KINDS[ext] || 'a file',
        output: `docs/notes/${slug}.md`,
        copy: !isDir && TEXT_EXT.has(ext),
      };
    });
}

/** Notes files (docs/notes/*.md) with line counts. */
export function listNotes(dir) {
  const root = path.join(dir, 'docs', 'notes');
  if (!fs.existsSync(root)) return [];
  return fs
    .readdirSync(root)
    .filter((f) => f.endsWith('.md'))
    .sort()
    .map((f) => ({ path: `docs/notes/${f}`, lines: fs.readFileSync(path.join(root, f), 'utf8').split('\n').length }));
}

/** True if the unit's output (or its -1, -2 … parts) exists and is non-empty. */
export function unitDone(dir, unit) {
  const stem = path.join(dir, unit.output.replace(/\.md$/, ''));
  return [`${stem}.md`, `${stem}-1.md`].some((f) => fs.existsSync(f) && fs.statSync(f).size > 0);
}

const s = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** Validate docs/plan.json. Returns a normalised plan or throws with a message an agent can act on. */
export function validatePlan(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('plan.json must be a JSON object');
  if (!Array.isArray(raw.episodes) || raw.episodes.length === 0) throw new Error('plan.json needs a non-empty "episodes" array');
  if (raw.episodes.length > 80) throw new Error('plan.json has more than 80 episodes');
  const ids = new Set();
  const episodes = raw.episodes.map((e, i) => {
    const where = `episodes[${i}]`;
    if (!e || typeof e !== 'object') throw new Error(`${where} must be an object`);
    const id = s(e.id, 8);
    if (!/^[a-z]{2}\d{2}$/.test(id)) throw new Error(`${where}.id "${e.id}" must look like "ep01"`);
    if (ids.has(id)) throw new Error(`duplicate episode id "${id}"`);
    ids.add(id);
    const num = Number(e.num);
    if (!Number.isInteger(num) || num < 0 || num > 999) throw new Error(`${where}.num must be an integer`);
    const title = s(e.title, 120);
    if (!title) throw new Error(`${where}.title is required`);
    return { id, num, title, en: s(e.en, 160), scope: s(e.scope, 2000), sources: s(e.sources, 2000), focus: s(e.focus, 3000), minutes: s(e.minutes, 20) };
  });
  const refs = raw.refs && typeof raw.refs === 'object' ? { zh: s(raw.refs.zh, 200), en: s(raw.refs.en, 200) } : { zh: '', en: '' };
  return { refs, episodes };
}

export function readPlan(dir) {
  const f = path.join(dir, 'docs', 'plan.json');
  if (!fs.existsSync(f)) throw new Error('docs/plan.json was not written');
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(f, 'utf8'));
  } catch (e) {
    throw new Error(`docs/plan.json is not valid JSON: ${e.message}`);
  }
  return validatePlan(raw);
}

/** Lessons authors left in work/tips/*.md (deduplicated, newest episodes last), for later briefs. */
export function collectTips(dir, exceptId, maxLines = 40) {
  const root = path.join(dir, 'work', 'tips');
  if (!fs.existsSync(root)) return '';
  const seen = new Set();
  const lines = [];
  for (const f of fs.readdirSync(root).filter((x) => x.endsWith('.md') && x !== `${exceptId}.md`).sort()) {
    for (const l of fs.readFileSync(path.join(root, f), 'utf8').split('\n')) {
      const t = l.trim();
      if (!t.startsWith('- ') || t.length > 400) continue;
      const key = t.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      lines.push(t);
    }
  }
  return lines.slice(-maxLines).join('\n');
}
