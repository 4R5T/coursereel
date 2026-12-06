// Episode runtime: title card + content scenes + end card, subtitles, global seek.
import { Scene } from './scene.js';
import { chunkSubtitle } from './narration.js';
import { C, SAFE, moduleOf } from './theme.js';
import { setLang, profile, hasCJK, seriesFor } from './lang.js';

const pad2 = (n) => String(n).padStart(2, '0');

function titleScene(def) {
  return {
    id: 'title',
    title: '',
    build(S) {
      const L = profile();
      const series = S.text(seriesFor(def.id).line, { x: 960, y: 300, size: 30, color: S.C.muted, spacing: 0.08 });
      const n = S.text(L.episodeLabel(def.num), { x: 960, y: 420, size: 44, color: S.C.blue, weight: 600, spacing: 0.1 });
      const t = S.text(def.title, { x: 960, y: 530, size: 92, weight: 700, font: 'serif' });
      if (t.w > 1640) t.set({ scale: 1640 / t.w }); // long English titles
      const en = S.text(def.en || '', { x: 960, y: 640, size: 40, color: S.C.ink2, italic: true, font: 'serif' });
      const rule = S.line({ x1: 760, y1: 712, x2: 1160, y2: 712, stroke: S.C.orange, sw: 4 });
      S.beat(def.intro || L.intro(def), (b) => {
        b.with(S.A.fadeIn(series, { dur: 0.8 }));
        b.play(S.A.fadeIn(n, { shift: [0, 20], dur: 0.7 }));
        b.play(S.A.write(t, { dur: 1.1 }), S.A.fadeIn(en, { dur: 1.1 }));
        b.play(S.A.create(rule, { dur: 0.7 }));
      }, { hold: 0.6 });
    },
  };
}

function endScene(def) {
  return {
    id: 'end',
    title: '',
    build(S) {
      const L = profile();
      const items = [];
      if (def.next) {
        const nx = S.text(L.nextLabel(def.next), { x: 960, y: 420, size: 52, weight: 600, color: S.C.ink });
        if (nx.w > 1640) nx.set({ scale: 1640 / nx.w });
        items.push(nx);
      }
      items.push(S.text(seriesFor(def.id).short, { x: 960, y: def.next ? 520 : 470, size: 34, color: S.C.muted }));
      if (L.refs) items.push(S.text(L.refs, { x: 960, y: 640, size: 26, color: S.C.muted }));
      S.beat(def.next ? def.outro || L.nextSay(def.next) : '', (b) => {
        b.play(S.A.lag(items.map((e) => S.A.fadeIn(e, { shift: [0, 16] })), { lag: 0.3 }));
      }, { hold: 1.2, min: 3 });
    },
  };
}

export class Episode {
  constructor(def, { svgRoot, overlay, timings = null }) {
    validateDef(def);
    setLang(def.lang || 'zh');
    this.def = def;
    this.lang = def.lang || 'zh';
    this.overlay = overlay;
    const defs = [titleScene(def), ...def.scenes, endScene(def)];
    this.scenes = defs.map((d, i) => new Scene(d, i, svgRoot, timings));
    this.active = null;
    this.subs = [];
    this.lastSub = null;
    this.lastSection = null;
  }

  build() {
    let t = 0;
    for (const sc of this.scenes) {
      try {
        sc.build();
      } catch (e) {
        throw new Error(`scene "${sc.id}" failed to build: ${e.message}`);
      }
      sc.start = t;
      t += sc.duration;
      for (const bt of sc.beats) {
        for (const ch of chunkSubtitle(bt.say)) {
          const s0 = sc.start + bt.start + ch.f0 * bt.sayDur;
          const isLast = ch.f1 >= 0.999;
          const s1 = sc.start + bt.start + (isLast ? Math.min(bt.dur - 0.05, bt.sayDur + 0.5) : ch.f1 * bt.sayDur);
          this.subs.push({ text: ch.text, start: s0, end: s1, beat: bt.id });
        }
      }
    }
    this.duration = t;
    return this;
  }

  sceneAt(t) {
    for (const sc of this.scenes) if (t < sc.start + sc.duration) return sc;
    return this.scenes[this.scenes.length - 1];
  }

  /** Render the frame at global time t. Returns true if anything visible changed. */
  seek(t) {
    const tt = Math.max(0, Math.min(t, this.duration - 1e-6));
    const sc = this.sceneAt(tt);
    let dirty = false;
    if (sc !== this.active) {
      if (this.active) this.active.root.style.display = 'none';
      sc.root.style.display = '';
      sc.tl.invalidate(sc.elements);
      this.active = sc;
      dirty = true;
    }
    if (sc.seek(tt - sc.start)) dirty = true;
    if (this._overlay(tt, sc)) dirty = true;
    return dirty;
  }

  _overlay(t, sc) {
    if (!this.overlay) return false;
    let dirty = false;
    const sub = this.subs.find((s) => t >= s.start && t < s.end) || null;
    const subText = sub ? sub.text : '';
    if (subText !== this.lastSub) {
      this.overlay.subtitle.innerHTML = subText ? `<span class="line">${escapeHtml(subText)}</span>` : '';
      this.lastSub = subText;
      dirty = true;
    }
    const local = t - sc.start;
    const showSection = sc.title && sc.def.label !== false;
    const fade = showSection ? Math.min(1, local / 0.5, Math.max(0, (sc.duration - local) / 0.5)) : 0;
    const key = showSection ? `${sc.id}|${fade.toFixed(2)}` : '';
    if (key !== this.lastSection) {
      const idx = this.scenes.indexOf(sc);
      this.overlay.section.innerHTML = showSection ? `<span class="sec-num">${pad2(this.def.num)}.${idx}</span>${escapeHtml(sc.title)}` : '';
      this.overlay.section.style.opacity = String(fade);
      this.lastSection = key;
      dirty = true;
    }
    return dirty;
  }

  meta() {
    return {
      id: this.def.id,
      lang: this.lang,
      num: this.def.num,
      title: this.def.title,
      en: this.def.en || '',
      outDir: moduleOf(this.def.id)?.outDir || '',
      duration: this.duration,
      scenes: this.scenes.map((sc) => ({
        id: sc.id,
        title: sc.title,
        start: sc.start,
        duration: sc.duration,
        beats: sc.beats.map((b) => ({ ...b, start: sc.start + b.start })),
      })),
      subtitles: this.subs,
    };
  }

  /** Layout diagnostics for the frame at t: out-of-bounds content and overlapping text. */
  lint(t, stageEl) {
    this.seek(t);
    const sc = this.active;
    const base = stageEl.getBoundingClientRect();
    const k = base.width / 1920;
    const warns = [];
    const vis = [];
    for (const el of sc.elements) {
      if (!el.node || ['camera', 'root', 'tracker', 'axes-frame'].includes(el.kind)) continue;
      if (el.children.length) continue;
      if (effectiveOpacity(el.node, sc.root) < 0.05) continue;
      const r = el.node.getBoundingClientRect();
      if (!r.width && !r.height) continue;
      const b = { x: (r.left - base.left) / k, y: (r.top - base.top) / k, w: r.width / k, h: r.height / k };
      vis.push({ el, b });
      const label = describe(el);
      if (this.lang === 'en' && hasCJK(el.node.textContent) && !el.node.querySelector('[data-cjk-ok]')) {
        warns.push(`Chinese text in English episode: ${label} "${el.node.textContent.trim().slice(0, 40)}" (translate it, or pass { cjkOk: true } if it is a deliberate example)`);
      }
      if (b.x < SAFE.left - 40 || b.x + b.w > SAFE.right + 40 || b.y < SAFE.top - 30 || b.y + b.h > SAFE.bottom + 12) {
        warns.push(`out of safe area: ${label} box=(${b.x | 0},${b.y | 0},${b.w | 0}x${b.h | 0})`);
      }
    }
    const texts = vis.filter((v) => ['text', 'tex', 'raw'].includes(v.el.kind));
    for (let i = 0; i < texts.length; i++) {
      for (let j = i + 1; j < texts.length; j++) {
        const a = texts[i].b;
        const c = texts[j].b;
        const ix = Math.max(0, Math.min(a.x + a.w, c.x + c.w) - Math.max(a.x, c.x));
        const iy = Math.max(0, Math.min(a.y + a.h, c.y + c.h) - Math.max(a.y, c.y));
        const minA = Math.min(a.w * a.h, c.w * c.h) || 1;
        if ((ix * iy) / minA > 0.12) warns.push(`text overlap: ${describe(texts[i].el)} <> ${describe(texts[j].el)}`);
      }
    }
    return { scene: sc.id, t, warns, visible: vis.length };
  }
}

function effectiveOpacity(node, stop) {
  let o = 1;
  for (let n = node; n && n !== stop.parentNode; n = n.parentNode) {
    if (n.style && n.style.display === 'none') return 0;
    const a = n.getAttribute && n.getAttribute('opacity');
    if (a !== null && a !== undefined && a !== '') o *= parseFloat(a);
  }
  return o;
}

function describe(el) {
  if (el.name) return `"${el.name}"`;
  if (el.init.html) return `${el.kind}("${String(el.init.html).slice(0, 24)}")`;
  return `${el.kind}#${el.id}`;
}

const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function validateDef(def) {
  const errs = [];
  if (!def || typeof def !== 'object') throw new Error('episode module must export default { id, num, title, scenes }');
  if (!def.id) errs.push('id');
  if (typeof def.num !== 'number') errs.push('num (number)');
  if (!def.title) errs.push('title');
  if (def.lang && !['zh', 'en'].includes(def.lang)) errs.push('lang ("zh" or "en")');
  if (!Array.isArray(def.scenes) || !def.scenes.length) errs.push('scenes (non-empty array)');
  if (errs.length) throw new Error(`episode definition missing: ${errs.join(', ')}`);
  const ids = new Set();
  for (const s of def.scenes) {
    if (ids.has(s.id)) throw new Error(`duplicate scene id "${s.id}"`);
    ids.add(s.id);
  }
}

export { C };
