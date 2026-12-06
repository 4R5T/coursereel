// Narration timing + subtitle chunking. Pure functions (unit-tested).
import { SPEECH } from './theme.js';
import { getLang, profile } from './lang.js';

const CJK = /[㐀-鿿豈-﫿]/;
const SHORT_PAUSE = /[，、；：,;:]/;
const LONG_PAUSE = /[。！？!?…]/;
const LATIN_WORD = /[A-Za-z][A-Za-z'\-]*/y;
const DIGIT = /[0-9]/;
// English: a period ends a sentence only before whitespace / end ("3.14" and "1.5x" don't)
const EN_SHORT = /[,;:—]/;
const EN_LONG = /[.!?…]/;

const atWordEnd = (text, i) => i + 1 >= text.length || /[\s"”')\]]/.test(text[i + 1]);

/** Pause kind at text[i]: 'long', 'short' or null (language-aware). */
function pauseAt(text, i) {
  const ch = text[i];
  if (getLang() === 'en') {
    if (EN_LONG.test(ch) && (ch !== '.' || atWordEnd(text, i))) return 'long';
    if (EN_SHORT.test(ch) && (ch === '—' || atWordEnd(text, i))) return 'short';
    return null;
  }
  if (LONG_PAUSE.test(ch)) return 'long';
  if (SHORT_PAUSE.test(ch)) return 'short';
  return null;
}

/** Speaking "weight" ≈ number of Chinese-character-equivalents, including pauses. */
export function speechWeight(text) {
  let w = 0;
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    LATIN_WORD.lastIndex = i;
    const m = LATIN_WORD.exec(text);
    if (m) {
      // an English word costs roughly one CJK char per ~3 letters (≈ syllables)
      w += Math.max(1, Math.ceil(m[0].length / 3)) * 0.9;
      i += m[0].length;
      continue;
    }
    const pause = pauseAt(text, i);
    if (CJK.test(ch)) w += 1;
    else if (DIGIT.test(ch)) w += 0.9;
    else if (pause === 'long') w += 1.1;
    else if (pause === 'short') w += 0.55;
    else if (/[+\-=×÷^*/<>≈%]/.test(ch)) w += 1; // read aloud ("加", "等于" ...)
    i += 1;
  }
  return w;
}

export function estimateSpeech(text, cps = SPEECH.charsPerSec) {
  if (!text || !text.trim()) return 0;
  return speechWeight(text) / cps + 0.15;
}

/** Visual width of a subtitle line in "CJK char" units. */
export function displayLen(s) {
  let n = 0;
  for (const ch of s) n += CJK.test(ch) || /[，。！？；：、“”（）《》]/.test(ch) ? 1 : ch === ' ' ? 0.3 : 0.55;
  return n;
}

function splitClauses(text) {
  const out = [];
  let buf = '';
  for (let i = 0; i < text.length; i++) {
    buf += text[i];
    if (pauseAt(text, i)) {
      out.push(buf);
      buf = '';
    }
  }
  if (buf.trim()) out.push(buf);
  return out;
}

function hardSplit(clause, maxLen) {
  // split an over-long clause without breaking latin words
  const parts = [];
  let buf = '';
  const tokens = clause.match(/[A-Za-z0-9_'\-.]+|\s+|./gu) || [];
  // English: aim for evenly sized pieces so no single word is left dangling on its own
  const limit = getLang() === 'en' ? Math.min(maxLen, displayLen(clause) / Math.ceil(displayLen(clause) / maxLen) + 3) : maxLen;
  for (const tok of tokens) {
    if (displayLen(buf + tok) > limit && buf.trim()) {
      parts.push(buf);
      buf = tok.trimStart();
    } else buf += tok;
  }
  if (buf.trim()) parts.push(buf);
  return parts;
}

const cleanEdge = (s) =>
  getLang() === 'en'
    ? s.trim().replace(/[,;:—]+$/u, '').replace(/(^|[^.])\.$/u, '$1').trim() // keep "?", "!" and "..."
    : s.trim().replace(/[，、；：,;:。]+$/u, '').trim();

/**
 * Split narration into subtitle chunks. Each chunk gets [f0, f1): the fraction of the
 * narration's speaking time during which it is shown.
 */
export function chunkSubtitle(text, maxLen = profile().subtitleMax) {
  if (!text || !text.trim()) return [];
  const clauses = splitClauses(text.trim()).flatMap((c) => (displayLen(c) > maxLen ? hardSplit(c, maxLen) : [c]));
  const chunks = [];
  let buf = '';
  for (const c of clauses) {
    const endsSentence = buf.length > 0 && pauseAt(buf, buf.length - 1) === 'long';
    if (buf && (displayLen(buf + c) > maxLen || (endsSentence && displayLen(buf) > maxLen * 0.45))) {
      chunks.push(buf);
      buf = c;
    } else buf += c;
  }
  if (buf.trim()) chunks.push(buf);
  const total = speechWeight(text) || 1;
  let acc = 0;
  return chunks.map((raw) => {
    const w = speechWeight(raw);
    const f0 = acc / total;
    acc += w;
    return { text: cleanEdge(raw), f0, f1: Math.min(1, acc / total) };
  });
}

/** Fraction (0..1) of the narration elapsed when `sub` starts being spoken. */
export function cueFraction(text, sub, occurrence = 0) {
  let idx = -1;
  let from = 0;
  for (let k = 0; k <= occurrence; k++) {
    idx = text.indexOf(sub, from);
    if (idx < 0) break;
    from = idx + 1;
  }
  if (idx < 0) throw new Error(`cue "${sub}" not found in narration: "${text.slice(0, 40)}…"`);
  const total = speechWeight(text) || 1;
  return speechWeight(text.slice(0, idx)) / total;
}
