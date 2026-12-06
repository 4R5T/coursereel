// The "finish" stage: a README.md inside the project listing every episode, its length and file.
import fs from 'node:fs';
import path from 'node:path';
import { readJson, files } from './store.mjs';

const fmt = (sec) => {
  if (!Number.isFinite(sec)) return '—';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.round(sec % 60);
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
};

export function projectReadme(course, plan, state, sizes = {}) {
  const series = course.series || {};
  const title = series.zh && series.en && series.zh !== series.en ? `${series.zh} · ${series.en}` : series.en || series.zh || course.name;
  const rows = plan.episodes.map((ep) => {
    const st = state.episodes[ep.id] || {};
    const video = st.video ? `\`${st.video}\`` : '—';
    return `| ${String(ep.num).padStart(2, '0')} | ${ep.title} | ${ep.en || ''} | ${fmt(st.duration)} | ${video} | [script](episodes/${ep.id}/script.md) |`;
  });
  const total = plan.episodes.reduce((a, ep) => a + (state.episodes[ep.id]?.duration || 0), 0);
  const bytes = Object.values(sizes).reduce((a, b) => a + b, 0);
  return [
    `# ${title}`,
    '',
    course.audience ? `Audience: ${course.audience}` : '',
    '',
    `${plan.episodes.length} episodes, ${fmt(total)} in total${bytes ? `, ${(bytes / 1e9).toFixed(2)} GB` : ''}. 1920×1080, 30 fps, burned-in subtitles.`,
    '',
    '| # | Title | English | Length | File | Script |',
    '|---|---|---|---|---|---|',
    ...rows,
    '',
    '- `docs/PLAN.md` — the episode plan; `docs/COURSE.md` — the course-specific authoring guide; `docs/notes/` — transcribed sources.',
    '- `episodes/<id>/script.md` — the timed narration of each episode (usable as lecture notes); `subtitles.srt` next to it.',
    '',
    'Made with Coursereel.',
    '',
  ].join('\n');
}

export function writeProjectReadme(dir, plan, state) {
  const course = readJson(files(dir).course, {});
  const sizes = {};
  for (const ep of plan.episodes) {
    const v = state.episodes[ep.id]?.video;
    if (v && fs.existsSync(path.join(dir, v))) sizes[ep.id] = fs.statSync(path.join(dir, v)).size;
  }
  fs.writeFileSync(path.join(dir, 'README.md'), projectReadme(course, plan, state, sizes));
  return 'done';
}
