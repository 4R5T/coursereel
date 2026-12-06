// Boots an episode in player.html. ?ep=ep00 [&render=1] [&t=12.5]
// Exposes window.__ENGINE for the render/check tools.
import { Episode } from './episode.js';
import { fmtTime } from './util.js';
import { configureCourse } from './theme.js';

const KATEX_FONTS = [
  '1em KaTeX_Main', 'italic 1em KaTeX_Main', 'bold 1em KaTeX_Main', 'italic 1em KaTeX_Math', 'bold italic 1em KaTeX_Math',
  '1em KaTeX_AMS', '1em KaTeX_Size1', '1em KaTeX_Size2', '1em KaTeX_Size3', '1em KaTeX_Size4',
  '1em KaTeX_Caligraphic', '1em KaTeX_SansSerif', '1em KaTeX_Typewriter', '1em KaTeX_Fraktur', '1em KaTeX_Script',
];

async function preloadFonts() {
  await Promise.all(KATEX_FONTS.map((f) => document.fonts.load(f, 'x∑').catch(() => null)));
  await document.fonts.ready;
}

/** The project's course.json (series name, references, modules). Missing file = engine defaults. */
async function loadCourse() {
  try {
    const r = await fetch('../course.json', { cache: 'no-store' });
    if (!r.ok) return null;
    return await r.json();
  } catch (e) {
    console.warn(`course.json could not be read: ${e.message}`);
    return null;
  }
}

async function loadTimings(ep) {
  try {
    const r = await fetch(`../episodes/${ep}/audio/timings.json`, { cache: 'no-store' });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

function showError(e) {
  const box = document.getElementById('error');
  box.hidden = false;
  box.textContent = `${e.message}\n${e.stack || ''}`;
}

export async function boot() {
  const q = new URLSearchParams(location.search);
  const ep = q.get('ep');
  const renderMode = q.get('render') === '1';
  if (renderMode) document.body.classList.add('render');
  const api = { ready: false, error: null };
  window.__ENGINE = api;
  try {
    if (!ep || !/^[a-z0-9_-]+$/i.test(ep)) throw new Error('missing or invalid ?ep= parameter');
    await preloadFonts();
    const course = await loadCourse();
    if (course) configureCourse(course);
    const mod = await import(`../episodes/${ep}/episode.js`);
    const timings = q.get('estimate') === '1' ? null : await loadTimings(ep);
    const stage = document.getElementById('stage');
    const episode = new Episode(mod.default, {
      svgRoot: document.getElementById('svg'),
      overlay: { subtitle: document.getElementById('subtitle'), section: document.getElementById('section') },
      timings: timings?.beats || null,
    });
    episode.build();
    Object.assign(api, {
      duration: episode.duration,
      seek: (t) => episode.seek(t),
      meta: () => episode.meta(),
      lint: (t) => episode.lint(t, stage),
      usingTimings: !!timings,
      ready: true,
    });
    episode.seek(Number(q.get('t') || 0));
    if (!renderMode) setupChrome(episode, stage);
  } catch (e) {
    api.error = `${e.message}\n${e.stack || ''}`;
    showError(e);
  }
}

function setupChrome(episode, stage) {
  const fit = () => {
    const k = Math.min(window.innerWidth / 1920, (window.innerHeight - 44) / 1080);
    stage.style.transform = `scale(${k})`;
  };
  fit();
  window.addEventListener('resize', fit);
  const chrome = document.getElementById('chrome');
  chrome.hidden = false;
  const btn = chrome.querySelector('#play');
  const range = chrome.querySelector('#scrub');
  const time = chrome.querySelector('#time');
  const sel = chrome.querySelector('#scenes');
  range.max = String(episode.duration);
  for (const sc of episode.scenes) {
    const o = document.createElement('option');
    o.value = String(sc.start);
    o.textContent = `${fmtTime(sc.start)} ${sc.title || sc.id}`;
    sel.appendChild(o);
  }
  let t = Math.min(episode.duration, Math.max(0, Number(new URLSearchParams(location.search).get('t')) || 0));
  let playing = false;
  let last = 0;
  const show = () => {
    episode.seek(t);
    range.value = String(t);
    time.textContent = `${fmtTime(t)} / ${fmtTime(episode.duration)}`;
  };
  const loop = (now) => {
    if (!playing) return;
    t = Math.min(episode.duration, t + (now - last) / 1000);
    last = now;
    show();
    if (t >= episode.duration) playing = false;
    requestAnimationFrame(loop);
  };
  const toggle = () => {
    playing = !playing;
    btn.textContent = playing ? '❚❚' : '▶';
    if (playing) {
      last = performance.now();
      requestAnimationFrame(loop);
    }
  };
  btn.onclick = toggle;
  range.oninput = () => {
    t = Number(range.value);
    show();
  };
  sel.onchange = () => {
    t = Number(sel.value);
    show();
  };
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
      e.preventDefault();
      toggle();
    } else if (e.code === 'ArrowRight') {
      t = Math.min(episode.duration, t + 5);
      show();
    } else if (e.code === 'ArrowLeft') {
      t = Math.max(0, t - 5);
      show();
    }
  });
  show();
}
