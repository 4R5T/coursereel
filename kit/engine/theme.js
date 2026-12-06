// Visual + timing constants shared by every episode.
export const W = 1920;
export const H = 1080;

// Content must stay inside SAFE; the band below SAFE.bottom is reserved for subtitles,
// the band above SAFE.top for the section label.
export const SAFE = { left: 80, right: 1840, top: 96, bottom: 925 };
export const CENTER = { x: 960, y: (96 + 925) / 2 };

// Light "paper" palette. Saturated colors are tuned to stay legible on the warm background.
export const C = {
  bg: '#FAF8F3',
  paper: '#FFFFFF',
  ink: '#1E2329',
  ink2: '#3D4550',
  muted: '#7A828C',
  faint: '#C9CDD2',
  grid: '#E7E4DC',
  blue: '#2B6CC4',
  teal: '#11998E',
  green: '#3B9A4B',
  yellow: '#C99A06',
  orange: '#E07B19',
  red: '#D04646',
  pink: '#CF4C8F',
  purple: '#7A5BD0',
  brown: '#9A6A3E',
  // light tints (fills behind ink text)
  blueL: '#DCE8F8',
  tealL: '#D4F0EC',
  greenL: '#DDF0DF',
  yellowL: '#F8EDC6',
  orangeL: '#FBE3CC',
  redL: '#F8DADA',
  pinkL: '#F7DBEA',
  purpleL: '#E6DFF7',
  greyL: '#ECEAE4',
};

// A fixed cycle for categorical things (tokens, heads, layers ...).
export const CYCLE = [C.blue, C.orange, C.green, C.purple, C.red, C.teal, C.pink, C.yellow, C.brown];
export const CYCLE_L = [C.blueL, C.orangeL, C.greenL, C.purpleL, C.redL, C.tealL, C.pinkL, C.yellowL, C.greyL];

export const FONT = {
  sans: '"PingFang SC", "Hiragino Sans GB", "Heiti SC", "Microsoft YaHei", sans-serif',
  serif: '"Songti SC", "STSong", "Noto Serif CJK SC", serif',
  mono: '"SF Mono", "Menlo", "Monaco", monospace',
};

// Course-level settings. Defaults below; each project overrides them from its course.json
// (player.js loads it before the episode builds). Never edit these per course — edit course.json.
//   series:  name shown on the title / end cards
//   refs:    the "References" line on the end card
//   modules: optional id-prefix groups, e.g. { "mt": { "zh": "期中复习", "en": "Midterm Review", "outDir": "Midterm" } };
//            an episode id starting with that prefix (mt01 …) shows the module name and renders into <project>/<outDir>/
export const SERIES = { zh: '动画课程', en: 'Animated Course' };
export const REFS = { zh: '', en: '' };
export const MODULES = {};

/** Apply a project's course.json. Returns the applied settings (for tests). */
export function configureCourse(cfg = {}) {
  const pick = (v) => (v && typeof v === 'object' ? v : {});
  const series = pick(cfg.series);
  const refs = pick(cfg.refs);
  if (series.zh || series.en) Object.assign(SERIES, { zh: series.zh || series.en, en: series.en || series.zh });
  if (refs.zh !== undefined || refs.en !== undefined) Object.assign(REFS, { zh: refs.zh ?? refs.en ?? '', en: refs.en ?? refs.zh ?? '' });
  for (const k of Object.keys(MODULES)) delete MODULES[k];
  for (const [prefix, m] of Object.entries(pick(cfg.modules))) {
    if (/^[a-z]{2}$/.test(prefix) && m && (m.zh || m.en)) MODULES[prefix] = { zh: m.zh || m.en, en: m.en || m.zh, outDir: m.outDir || '' };
  }
  return { series: { ...SERIES }, refs: { ...REFS }, modules: { ...MODULES } };
}

export const moduleOf = (id) => MODULES[String(id || '').slice(0, 2)] || null;

// Narration speed used to estimate beat length before real TTS audio exists.
// ~4.2 Chinese characters / second is a comfortable subtitle reading speed.
export const SPEECH = {
  charsPerSec: 4.2,
  beatPad: 0.45, // silence after each narrated beat
  minBeat: 0.6,
  sceneOutro: 0.6, // scene fade-out length
};

export const FPS = 30;
