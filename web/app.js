// Coursereel — web UI entry point.
import { h, $, replace, api, toast } from './ui.js';
import { t, getLang, setLang } from './i18n.js';
import { newProjectDialog, doctorDialog, keysDialog } from './dialogs.js';
import { materialsPanel, settingsPanel, progressPanel, videosPanel } from './panels.js';

const S = {
  meta: null,
  doctor: null,
  projects: [],
  view: null, // current project as returned by the API
  settings: null, // edited run settings (saved to the project on change)
  models: {}, // agent id -> model list fetched from the CLI (opencode)
  logName: '',
  logOffset: 0,
  logText: '',
  follow: true,
  timers: {},
};

const busy = () => !!S.view?.state?.running;

// ------------------------------------------------------------------ data
async function loadDoctor(refresh = false) {
  try {
    S.doctor = await api('GET', `/api/doctor${refresh ? '?refresh=1' : ''}`);
  } catch (e) {
    toast(e.message, 'error');
  }
  renderHeader();
  if (S.view) renderSettings();
  return S.doctor;
}

async function loadModels(agentId) {
  if (!agentId || S.models[agentId] || !['opencode', 'gemini'].includes(agentId)) return;
  try {
    S.models = { ...S.models, [agentId]: await api('GET', `/api/agents/${agentId}/models`) };
    renderSettings();
  } catch {
    /* fall back to presets */
  }
}

let saveTimer;
function setSettings(next, rerender = true) {
  S.settings = next;
  if (rerender) renderSettings();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    api('POST', `/api/projects/${S.view.name}/settings`, S.settings).catch((e) => toast(e.message, 'error'));
  }, 400);
}

async function loadProjects() {
  S.projects = await api('GET', '/api/projects');
}

async function openProject(name) {
  S.view = await api('GET', `/api/projects/${name}`);
  S.settings = S.view.settings;
  S.logName = '';
  S.logOffset = 0;
  S.logText = '';
  try {
    localStorage.setItem('coursereel.project', name);
  } catch {
    /* ignore */
  }
  history.replaceState(null, '', `#${name}`);
  loadModels(S.settings.agent.id);
  loadModels(S.settings.reviewAgent.id);
  renderAll();
  schedulePoll();
}

async function refresh() {
  if (!S.view) return;
  try {
    const wasBusy = busy();
    S.view = await api('GET', `/api/projects/${S.view.name}`);
    if (wasBusy !== busy()) renderSettings();
    renderMaterials();
    renderRunbar();
    renderProgress();
    renderVideos();
    const p = S.projects.find((x) => x.name === S.view.name);
    if (p && p.status !== S.view.state.status) {
      await loadProjects();
      renderHeader();
    }
  } catch (e) {
    toast(e.message, 'error');
  }
}

function schedulePoll() {
  clearTimeout(S.timers.poll);
  S.timers.poll = setTimeout(async () => {
    await refresh();
    schedulePoll();
  }, busy() ? 2000 : 8000);
}

// ------------------------------------------------------------------ logs
async function pollLog() {
  clearTimeout(S.timers.log);
  if (!S.view) return;
  try {
    const logs = await api('GET', `/api/projects/${S.view.name}/logs`);
    const sel = $('#log-select');
    if (sel) {
      const names = logs.map((l) => l.name);
      if (!S.logName && names.length) S.logName = names[0];
      if (sel.dataset.names !== names.join('|')) {
        sel.dataset.names = names.join('|');
        replace(sel, names.length ? names.map((n) => h('option', { value: n, selected: n === S.logName }, n)) : h('option', { value: '' }, t('noLogs')));
      }
    }
    if (S.logName) {
      const r = await api('GET', `/api/projects/${S.view.name}/log?name=${encodeURIComponent(S.logName)}&offset=${S.logOffset || ''}`);
      if (r.text) {
        S.logText = (S.logText + r.text).slice(-200000);
        const pre = $('#log-pre');
        if (pre) {
          pre.textContent = S.logText;
          if (S.follow) pre.scrollTop = pre.scrollHeight;
        }
      }
      S.logOffset = r.offset;
    }
  } catch {
    /* transient */
  }
  S.timers.log = setTimeout(pollLog, busy() ? 1500 : 6000);
}

function logsNode() {
  const sel = h('select', { id: 'log-select', onchange: (e) => {
    S.logName = e.target.value;
    S.logOffset = 0;
    S.logText = '';
    $('#log-pre').textContent = '';
    pollLog();
  } });
  const follow = h('label', { class: 'check small' }, h('input', { type: 'checkbox', checked: S.follow, onchange: (e) => (S.follow = e.target.checked) }), t('follow'));
  const pre = h('pre', { id: 'log-pre', class: 'log' }, S.logText);
  return h('div', { class: 'logs' }, h('div', { class: 'row' }, h('h3', {}, t('logs')), sel, follow), pre);
}

// ------------------------------------------------------------------ rendering
function renderHeader() {
  const head = $('#header');
  const d = S.doctor;
  const projectSel = S.projects.length
    ? h('select', { class: 'project-select', 'aria-label': t('project'), onchange: (e) => openProject(e.target.value) },
        S.projects.map((p) => h('option', { value: p.name, selected: p.name === S.view?.name }, `${p.series?.zh || p.name}${p.series?.en && p.series.en !== p.series.zh ? ` · ${p.series.en}` : ''}`)))
    : null;
  replace(head,
    h('div', { class: 'brand' }, h('span', { class: 'logo' }, '◆'), h('strong', {}, t('appName'))),
    projectSel,
    h('button', { class: 'ghost', type: 'button', onclick: () => newProjectDialog(S.meta, async (name) => { await loadProjects(); await openProject(name); }) }, `+ ${t('newProject')}`),
    h('span', { class: 'spacer' }),
    h('button', { class: `ghost env ${d ? (d.ready ? 'ok' : 'bad') : ''}`, type: 'button', onclick: () => d && doctorDialog(() => S.doctor, () => loadDoctor(true)) },
      h('span', { class: 'dot' }), d ? (d.ready ? t('envReady') : t('envNotReady')) : t('env')),
    h('button', { class: 'ghost', type: 'button', onclick: () => keysDialog(() => loadDoctor(true)) }, t('keys')),
    h('button', { class: 'ghost', type: 'button', onclick: () => { setLang(getLang() === 'zh' ? 'en' : 'zh'); renderAll(); } }, t('lang')));
}

const ctx = () => ({
  meta: S.meta, doctor: S.doctor, view: S.view, settings: S.settings, models: S.models, busy: busy(),
  lang: S.view?.course?.lang === 'en' ? 'en' : 'zh',
  getSettings: () => S.settings, setSettings, loadModels, refresh: () => refresh(),
});

function renderMaterials() {
  const el = $('#materials');
  if (el) el.replaceWith(Object.assign(materialsPanel(ctx()), { id: 'materials' }));
}

function renderSettings() {
  const el = $('#settings');
  if (el && S.view) el.replaceWith(Object.assign(settingsPanel(ctx()), { id: 'settings' }));
}

function renderProgress() {
  const el = $('#progress');
  if (!el) return;
  const logs = $('.logs', el) || logsNode();
  el.replaceWith(Object.assign(progressPanel(ctx(), logs), { id: 'progress' }));
}

function renderVideos() {
  const el = $('#videos');
  if (el) el.replaceWith(Object.assign(videosPanel(ctx()), { id: 'videos' }));
}

function renderRunbar() {
  const el = $('#runbar');
  if (!el) return;
  const st = S.view.state;
  const started = Object.values(st.stages).some((v) => v !== 'pending');
  const start = h('button', { class: 'primary big', type: 'button', disabled: busy() }, `▶ ${started && st.status !== 'done' ? t('continue') : t('start')}`);
  start.onclick = async () => {
    start.disabled = true;
    try {
      S.view = await api('POST', `/api/projects/${S.view.name}/run`, { settings: S.settings });
      refresh();
      schedulePoll();
      pollLog();
    } catch (e) {
      toast(e.message, 'error');
      start.disabled = false;
    }
  };
  const stop = h('button', { class: 'ghost big', type: 'button', disabled: !busy() }, `■ ${t('stop')}`);
  stop.onclick = async () => {
    if (!confirm(t('confirmStop'))) return;
    stop.disabled = true;
    stop.textContent = t('stopping');
    await api('POST', `/api/projects/${S.view.name}/stop`).catch((e) => toast(e.message, 'error'));
    setTimeout(refresh, 1500);
  };
  const msg = st.messageCode ? t(`msg_${st.messageCode}`, st.messageVars || {}) : st.message || '';
  replace(el, start, stop, h('span', { class: `pill ${st.status}` }, t(`status_${st.status}`)), h('span', { class: 'message' }, msg.startsWith('msg_') ? st.message : msg));
}

function renderAll() {
  renderHeader();
  const main = $('#main');
  if (!S.view) {
    replace(main, h('section', { class: 'card empty' }, h('h1', {}, t('appName')), h('p', {}, t('tagline')), h('p', { class: 'muted' }, t('noProjects')),
      h('button', { class: 'primary big', type: 'button', onclick: () => newProjectDialog(S.meta, async (name) => { await loadProjects(); await openProject(name); }) }, `+ ${t('newProject')}`)));
    return;
  }
  const c = S.view.course;
  replace(main,
    h('div', { class: 'project-head' }, h('h1', {}, c.series?.zh || S.view.name, c.series?.en && c.series.en !== c.series.zh ? h('span', { class: 'muted' }, ` · ${c.series.en}`) : null),
      h('span', { class: 'badge' }, c.lang === 'en' ? t('langEn') : t('langZh')), h('span', { class: 'badge' }, c.style === 'exam-review' ? t('styleShortExam') : t('styleShortLecture'))),
    h('div', { id: 'materials' }), h('div', { id: 'settings' }), h('div', { id: 'runbar', class: 'runbar' }), h('div', { id: 'progress' }), h('div', { id: 'videos' }));
  renderMaterials();
  renderSettings();
  renderRunbar();
  renderProgress();
  renderVideos();
  pollLog();
}

async function boot() {
  setLang(getLang());
  renderHeader();
  try {
    S.meta = await api('GET', '/api/meta');
    await loadProjects();
  } catch (e) {
    replace($('#main'), h('section', { class: 'card' }, h('h2', {}, t('error')), h('p', {}, e.message)));
    return;
  }
  loadDoctor();
  let saved = '';
  try {
    saved = localStorage.getItem('coursereel.project') || '';
  } catch {
    /* ignore */
  }
  const want = decodeURIComponent(location.hash.slice(1)) || saved;
  const target = S.projects.find((p) => p.name === want)?.name || S.projects[0]?.name;
  if (target) await openProject(target);
  else renderAll();
}

boot();
