// Scene: one section of an episode. Owns a Timeline, its elements and its beats.
import { svg } from './dom.js';
import { El } from './element.js';
import { Timeline } from './timeline.js';
import { Beat, A } from './anims.js';
import { estimateSpeech } from './narration.js';
import { C, CYCLE, CYCLE_L, SAFE, CENTER, W, H, SPEECH, FONT } from './theme.js';
import * as shapes from './shapes.js';
import * as widgets from './widgets.js';
import * as util from './util.js';

export class Scene {
  constructor(def, index, svgRoot, timings) {
    if (!def || !def.id || typeof def.build !== 'function') throw new Error(`scene #${index} needs { id, title, build(S) }`);
    this.def = def;
    this.id = def.id;
    this.title = def.title || '';
    this.index = index;
    this.timings = timings || {};
    this.tl = new Timeline();
    this.elements = [];
    this.beats = [];
    this.cursor = 0;
    this.start = 0;
    this.duration = 0;
    this.root = svg('g', { class: 'scene', 'data-scene': def.id }, svgRoot);
    const camG = svg('g', { class: 'camera' }, this.root);
    this.layers = { back: svg('g', {}, camG), main: svg('g', {}, camG), front: svg('g', {}, camG) };
    this.camera = new El({
      scene: this,
      node: camG,
      kind: 'camera',
      init: { cx: CENTER.x, cy: 540, zoom: 1, opacity: 1 },
      transform: (c) => {
        const z = c.zoom ?? 1;
        if (z === 1 && (c.cx ?? CENTER.x) === CENTER.x && (c.cy ?? 540) === 540) return '';
        return `translate(${W / 2} ${H / 2}) scale(${z}) translate(${-(c.cx ?? CENTER.x)} ${-(c.cy ?? 540)})`;
      },
      render: () => {},
    });
    this.camera._applyChanged = function applyCam(ch) {
      if ('cx' in ch || 'cy' in ch || 'zoom' in ch) this.node.setAttribute('transform', this.transformFn(this.cur));
    };
    this.rootEl = new El({ scene: this, node: this.root, kind: 'root', init: { opacity: 1 } });
  }

  register(el) {
    this.elements.push(el);
  }

  layer(name = 'main') {
    const l = this.layers[name];
    if (!l) throw new Error(`unknown layer "${name}" (use back | main | front)`);
    return l;
  }

  build() {
    this.root.style.visibility = 'hidden';
    const S = makeBuilder(this);
    this.def.build(S);
    const outro = this.def.cut ? 0 : SPEECH.sceneOutro;
    this.duration = Math.max(this.cursor, 0.5) + outro;
    if (outro) this.tl.tween(this.rootEl, 'opacity', { to: 0, start: this.duration - outro, dur: outro });
    this.root.style.visibility = '';
    this.root.style.display = 'none';
  }

  addBeat(say, fn, o = {}) {
    const id = o.id || `${this.id}.${this.beats.length + 1}`;
    const text = (say || '').trim();
    const sayDur = text ? (this.timings[id] ?? estimateSpeech(text)) : 0;
    const start = this.cursor;
    const b = new Beat(this, start, sayDur, text);
    if (fn) fn(b);
    const dur = Math.max(text ? sayDur + SPEECH.beatPad : 0, b.maxEnd + 0.25, o.min ?? SPEECH.minBeat) + (o.hold || 0);
    this.beats.push({ id, say: text, start, dur, sayDur, show: o.show || '' });
    this.cursor += dur;
    return b;
  }

  seek(t) {
    return this.tl.seek(t, this.elements);
  }
}

function makeBuilder(sc) {
  const bind = (mod) => Object.fromEntries(Object.entries(mod).filter(([, f]) => typeof f === 'function').map(([k, f]) => [k, (...a) => f(sc, ...a)]));
  const S = {
    C, CYCLE, CYCLE_L, SAFE, CENTER, W, H, FONT,
    A,
    util,
    ...bind(shapes),
    ...bind(widgets),
    // layout helpers that don't take the scene
    placeCenter: widgets.placeCenter,
    row: widgets.row,
    column: widgets.column,
    heat: widgets.heat,
    unionBox: widgets.unionBox,
    markup: shapes.markup,
    camera: sc.camera,
    scene: sc,
    /** Narrated beat. fn(b) schedules animations relative to the beat start. */
    beat: (say, fn, o) => sc.addBeat(say, fn, o),
    /** Silent beat of at least `d` seconds. */
    pause: (d = 1, fn = null) => sc.addBeat('', fn, { min: d }),
    /** Per-frame updater fn(t) (scene-local t), active for the whole scene unless o.from / o.to given. */
    always: (fn, o = {}) => sc.tl.updater(fn, o.from ?? 0, o.to ?? Infinity),
    get now() {
      return sc.cursor;
    },
  };
  return S;
}
