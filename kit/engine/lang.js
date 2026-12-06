// Language of the episode on this page (one episode per page). Episode sets it before any scene
// builds, so fonts, subtitle chunking and the auto title/end cards follow the episode's `lang`.
import { FONT, SERIES, REFS, moduleOf } from './theme.js';

const pad2 = (n) => String(n).padStart(2, '0');
const speakable = (s) => String(s).replace(/\s*&\s*/g, ' and ').replace(/\s*·\s*/g, ': ');

const PROFILES = {
  zh: {
    htmlLang: 'zh-CN',
    fonts: { ...FONT },
    subtitleMax: 30,
    get seriesLine() {
      return SERIES.zh === SERIES.en ? SERIES.zh : `${SERIES.zh} · ${SERIES.en}`;
    },
    get seriesShort() {
      return SERIES.zh;
    },
    episodeLabel: (n) => `第 ${pad2(n)} 集`,
    intro: (def) => `第${def.num}集，${def.title}。`,
    nextLabel: (next) => `下一集 · ${next}`,
    nextSay: (next) => `下一集，我们来讲：${next}。`,
    get refs() {
      return REFS.zh ? `参考资料：${REFS.zh}` : '';
    },
  },
  en: {
    htmlLang: 'en',
    fonts: {
      sans: '"Avenir Next", "Helvetica Neue", "PingFang SC", sans-serif',
      serif: '"Charter", "Iowan Old Style", Georgia, "Songti SC", serif',
      mono: FONT.mono,
    },
    subtitleMax: 40,
    get seriesLine() {
      return SERIES.en;
    },
    get seriesShort() {
      return SERIES.en;
    },
    episodeLabel: (n) => `Episode ${pad2(n)}`,
    intro: (def) => `Episode ${def.num}: ${speakable(def.title)}.`,
    nextLabel: (next) => `Next up · ${next}`,
    nextSay: (next) => `Next time: ${speakable(next)}.`,
    get refs() {
      return REFS.en ? `References: ${REFS.en}` : '';
    },
  },
};

let current = 'zh';

export const LANGS = Object.keys(PROFILES);

export function getLang() {
  return current;
}

/** Series name lines for an episode: its review module's name if the id has a module prefix, else SERIES. */
export function seriesFor(id, code = current) {
  const M = moduleOf(id);
  const p = PROFILES[code];
  if (!M) return { line: p.seriesLine, short: p.seriesShort };
  return code === 'zh' ? { line: `${M.zh} · ${M.en}`, short: M.zh } : { line: M.en, short: M.en };
}

export function profile(code = current) {
  return PROFILES[code];
}

/** Switch the page language. Mutates the shared FONT table so shapes/widgets pick it up. */
export function setLang(code = 'zh') {
  if (!PROFILES[code]) throw new Error(`unknown episode lang "${code}" (expected one of ${LANGS.join(', ')})`);
  current = code;
  const p = PROFILES[code];
  Object.assign(FONT, p.fonts);
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.lang = p.htmlLang;
    document.documentElement.style.setProperty('--sans', p.fonts.sans);
    document.documentElement.style.setProperty('--mono', p.fonts.mono);
  }
  return p;
}

const CJK_RE = /[㐀-鿿豈-﫿　-〿！-～]/;

/** True if the string contains Chinese characters or full-width punctuation. */
export const hasCJK = (s) => CJK_RE.test(String(s || ''));
