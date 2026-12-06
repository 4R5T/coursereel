// Project panels: materials, settings, progress, videos. Each returns a DOM node.
import { h, api, toast, modal, fmtBytes, fmtDuration, md } from './ui.js';
import { t } from './i18n.js';

const STEPS = ['author', 'check', 'factcheck', 'fix', 'voice', 'render'];
const STAGES = ['transcribe', 'plan', 'approve', 'episodes', 'finish'];
const enc = encodeURIComponent;
/** Players and videos come from the preview server (a separate origin with no API). */
const previewBase = (meta) => `${location.protocol}//${location.hostname}:${meta.previewPort}`;

// ------------------------------------------------------------------ materials
async function collectDropped(items) {
  const out = [];
  const walk = (entry, prefix) =>
    new Promise((resolve) => {
      if (entry.isFile) entry.file((f) => (out.push({ file: f, path: prefix + f.name }), resolve()), () => resolve());
      else if (entry.isDirectory) {
        const reader = entry.createReader();
        const all = [];
        const read = () => reader.readEntries(async (batch) => {
          if (!batch.length) {
            for (const e of all) await walk(e, `${prefix}${entry.name}/`);
            resolve();
          } else {
            all.push(...batch);
            read();
          }
        }, () => resolve());
        read();
      } else resolve();
    });
  for (const it of items) {
    const entry = it.webkitGetAsEntry?.();
    if (entry) await walk(entry, '');
    else if (it.getAsFile?.()) out.push({ file: it.getAsFile(), path: it.getAsFile().name });
  }
  return out;
}

export function materialsPanel(ctx) {
  const { view, busy } = ctx;
  const name = view.name;
  const upload = async (list) => {
    const files = list.filter((x) => !x.path.split('/').some((p) => p.startsWith('.')));
    if (!files.length) return;
    toast(t('uploading', { n: files.length }));
    try {
      for (const x of files) await api('PUT', `/api/projects/${name}/sources?path=${enc(x.path)}`, x.file);
      toast('✓');
    } catch (e) {
      toast(e.message, 'error');
    }
    ctx.refresh();
  };
  const fileInput = h('input', { type: 'file', multiple: true, hidden: true, onchange: (e) => upload([...e.target.files].map((f) => ({ file: f, path: f.name }))) });
  const dirInput = h('input', { type: 'file', multiple: true, hidden: true, webkitdirectory: true, onchange: (e) => upload([...e.target.files].map((f) => ({ file: f, path: f.webkitRelativePath || f.name }))) });
  const drop = h('div', { class: `dropzone ${busy ? 'disabled' : ''}` },
    t('drop'), ' ', h('button', { class: 'link', type: 'button', disabled: busy, onclick: () => fileInput.click() }, t('chooseFiles')), ' / ',
    h('button', { class: 'link', type: 'button', disabled: busy, onclick: () => dirInput.click() }, t('chooseFolder')), fileInput, dirInput);
  drop.addEventListener('dragover', (e) => (e.preventDefault(), drop.classList.add('over')));
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', async (e) => {
    e.preventDefault();
    drop.classList.remove('over');
    if (!busy) upload(await collectDropped([...e.dataTransfer.items]));
  });
  const pathInput = h('input', { placeholder: '/path/to/course-materials', disabled: busy });
  const importBtn = h('button', { class: 'ghost', type: 'button', disabled: busy }, t('import'));
  importBtn.onclick = async () => {
    if (!pathInput.value.trim()) return;
    try {
      await api('POST', `/api/projects/${name}/sources/import`, { path: pathInput.value.trim() });
      pathInput.value = '';
      ctx.refresh();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  const list = view.sources.length
    ? h('ul', { class: 'files' }, view.sources.slice(0, 300).map((s) =>
        h('li', {}, h('span', { class: 'path' }, s.path), h('span', { class: 'muted' }, fmtBytes(s.size)),
          h('button', { class: 'icon', type: 'button', title: '×', disabled: busy, onclick: async () => {
            if (!confirm(t('confirmDelete', { f: s.path }))) return;
            await api('DELETE', `/api/projects/${name}/sources?path=${enc(s.path)}`).catch((e) => toast(e.message, 'error'));
            ctx.refresh();
          } }, '×'))))
    : h('p', { class: 'muted' }, t('noSources'));
  return h('section', { class: 'card' }, h('h2', {}, t('materials')), h('p', { class: 'hint' }, t('materialsHint')), drop,
    h('div', { class: 'row' }, h('span', { class: 'muted' }, t('importPath')), pathInput, importBtn), list);
}

// ------------------------------------------------------------------ settings
function select(options, value, onchange, attrs = {}) {
  return h('select', { ...attrs, onchange: (e) => onchange(e.target.value) }, options.map((o) => h('option', { value: o.value, disabled: o.disabled, selected: o.value === value }, o.label)));
}

/** Free-text input with suggestions. Typing updates the settings without re-rendering (keeps focus). */
function datalistInput(id, values, value, onchange, placeholder) {
  return [h('input', { list: id, value: value || '', placeholder, oninput: (e) => onchange(e.target.value.trim(), false), onchange: (e) => onchange(e.target.value.trim(), false) }), h('datalist', { id }, values.filter(Boolean).map((v) => h('option', { value: v })))];
}

const field = (label, ...el) => h('label', { class: 'field' }, h('span', {}, label), ...el);

export function settingsPanel(ctx) {
  const { meta, doctor, lang } = ctx;
  const s = ctx.settings;
  const cur = () => ctx.getSettings();
  const set = (patch, rerender = true) => ctx.setSettings({ ...cur(), ...patch }, rerender);
  const installed = (id) => !doctor || doctor.agents.find((a) => a.id === id)?.ok;
  const agentOptions = meta.agents.map((a) => ({ value: a.id, label: installed(a.id) ? a.label : `${a.label} (${t('notInstalled')})`, disabled: !installed(a.id) }));
  const agentOf = (id) => meta.agents.find((a) => a.id === id) || meta.agents[0];

  const agentBlock = (key, label, { allowSame = false } = {}) => {
    const v = s[key];
    const a = v.id ? agentOf(v.id) : null;
    const models = ctx.models[v.id] || a?.models || [];
    return h('div', { class: 'grid3' },
      field(label, select([...(allowSame ? [{ value: '', label: t('sameAgent') }] : []), ...agentOptions], v.id, (id) => {
        set({ [key]: { id, model: '', effort: '' } });
        ctx.loadModels(id);
      })),
      a ? field(t('model'), ...datalistInput(`models-${key}`, models, v.model, (model, r) => set({ [key]: { ...cur()[key], model } }, r), t('modelPh'))) : h('span'),
      a && a.efforts.length > 1 ? field(t('effort'), select(a.efforts.map((e) => ({ value: e, label: e || t('effortDefault') })), v.effort, (effort) => set({ [key]: { ...cur()[key], effort } }))) : h('span'));
  };

  const ttsOk = (id) => !doctor || doctor.tts.find((x) => x.id === id)?.ok;
  const provider = meta.tts.find((p) => p.id === s.tts.provider) || meta.tts[0];
  const voices = provider.langs[lang]?.voices || [];
  const setTts = (patch, rerender = true) => set({ tts: { ...cur().tts, ...patch } }, rerender);
  const audio = h('audio', { controls: true, hidden: true });
  const previewBtn = h('button', { class: 'ghost', type: 'button' }, '▶ ', t('preview'));
  previewBtn.onclick = async () => {
    previewBtn.disabled = true;
    previewBtn.textContent = t('previewing');
    try {
      const tt = cur().tts;
      const res = await api('POST', '/api/tts/sample', { provider: tt.provider, voice: tt.voice, model: tt.model, style: tt.style, rate: tt.rate, lang }, { raw: true });
      audio.src = URL.createObjectURL(await res.blob());
      audio.hidden = false;
      audio.play().catch(() => {});
    } catch (e) {
      toast(e.message, 'error');
    }
    previewBtn.disabled = false;
    previewBtn.replaceChildren('▶ ', t('preview'));
  };
  const ttsLabel = (p) => `${p.label}${p.free ? ` · ${t('free')}` : ''}${ttsOk(p.id) ? '' : ` · ${p.free ? t('notInstalled') : t('needsKey')}`}`;

  return h('section', { class: `card ${ctx.busy ? 'locked' : ''}` },
    h('h2', {}, t('settings')),
    agentBlock('agent', t('agent')),
    h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: s.factCheck, onchange: (e) => set({ factCheck: e.target.checked }) }), t('factCheck')),
    s.factCheck ? agentBlock('reviewAgent', t('reviewAgent'), { allowSame: true }) : null,
    h('div', { class: 'grid3' },
      field(t('tts'), select(meta.tts.map((p) => ({ value: p.id, label: ttsLabel(p) })), s.tts.provider, (id) => setTts({ provider: id, voice: '', model: '', style: '' }))),
      field(t('voice'), ...datalistInput('voices', voices, s.tts.voice, (voice, r) => setTts({ voice }, r), provider.langs[lang]?.voice || '')),
      h('div', { class: 'field' }, h('span', {}, ' '), h('div', { class: 'row' }, previewBtn))),
    audio,
    provider.models.length ? h('div', { class: 'grid3' }, field(t('ttsModel'), ...datalistInput('tts-models', provider.models, s.tts.model, (model, r) => setTts({ model }, r), provider.models[0]))) : null,
    h('div', { class: 'grid3' },
      field(t('parallel'), h('input', { type: 'number', min: 1, max: 8, value: s.parallel, onchange: (e) => set({ parallel: Math.max(1, Math.min(8, Number(e.target.value) || 1)) }) })),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: s.pilot, onchange: (e) => set({ pilot: e.target.checked }) }), t('pilot')),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: s.autoApprove, onchange: (e) => set({ autoApprove: e.target.checked }) }), t('autoApprove'))),
    h('details', {}, h('summary', {}, t('advanced')),
      h('div', { class: 'grid3' },
        field(t('autonomy'), select([{ value: 'standard', label: t('autonomyStandard') }, { value: 'full', label: t('autonomyFull') }], s.autonomy, (autonomy) => set({ autonomy }))),
        field(t('asr'), select([{ value: 'off', label: t('asrOff') }, { value: 'suspect', label: t('asrSuspect') }, { value: 'full', label: t('asrFull') }], s.asrQa, (asrQa) => set({ asrQa }))),
        field(t('workers'), h('input', { type: 'number', min: 1, max: 16, value: s.renderWorkers, onchange: (e) => set({ renderWorkers: Math.max(1, Math.min(16, Number(e.target.value) || 4)) }) }))),
      provider.supportsStyle ? field(t('ttsStyle'), h('textarea', { rows: 3, placeholder: meta.defaultStyle[lang], value: s.tts.style, oninput: (e) => setTts({ style: e.target.value }, false) })) : null));
}

// ------------------------------------------------------------------ progress
const chip = (status, label, title) => h('span', { class: `chip ${status || 'pending'}`, title: title || status }, label);

function fileDialog(name, path, title) {
  api('GET', `/api/projects/${name}/file?path=${enc(path)}`)
    .then((f) => modal(title, h('div', { class: 'md', html: md(f.text) })))
    .catch((e) => toast(e.message, 'error'));
}

function approvalPanel(ctx) {
  const { view } = ctx;
  const body = h('div', { class: 'md plan', html: md(view.planMd || '') });
  const feedback = h('textarea', { rows: 3, placeholder: t('feedbackPh') });
  const buttons = [];
  const send = async (fb) => {
    buttons.forEach((b) => (b.disabled = true)); // one click = one run
    try {
      await api('POST', `/api/projects/${view.name}/approve`, { feedback: fb });
      ctx.refresh();
    } catch (e) {
      toast(e.message, 'error');
      buttons.forEach((b) => (b.disabled = false));
    }
  };
  const changeBtn = h('button', { class: 'ghost', type: 'button', onclick: () => (feedback.value.trim() ? send(feedback.value.trim()) : feedback.focus()) }, t('requestChanges'));
  const approveBtn = h('button', { class: 'primary', type: 'button', onclick: () => send('') }, t('approve'));
  buttons.push(changeBtn, approveBtn);
  return h('div', { class: 'approval' },
    h('p', { class: 'callout' }, t('planReady')),
    h('div', { class: 'row' }, h('button', { class: 'ghost small', type: 'button', onclick: () => fileDialog(view.name, 'docs/COURSE.md', t('viewCourse')) }, t('viewCourse'))),
    body,
    h('div', { class: 'row end' }, feedback),
    h('div', { class: 'row end' }, changeBtn, approveBtn));
}

function episodeRows(ctx) {
  const { view, busy } = ctx;
  const eps = Object.entries(view.state.episodes).sort((a, b) => (a[1].num ?? 0) - (b[1].num ?? 0));
  if (!eps.length) return h('p', { class: 'muted' }, t('noEpisodes'));
  return h('div', { class: 'table-wrap' }, h('table', { class: 'episodes' },
    h('tbody', {}, eps.map(([id, e]) => {
      const redo = h('select', { class: 'small', disabled: busy, onchange: async (ev) => {
        const from = ev.target.value;
        ev.target.value = '';
        if (!from) return;
        try {
          await api('POST', `/api/projects/${view.name}/reset`, { episode: id, from });
          ctx.refresh();
        } catch (err) {
          toast(err.message, 'error');
        }
      } }, h('option', { value: '' }, t('redo')), STEPS.slice(1).map((st) => h('option', { value: st }, t(`step_${st}`))));
      return [
        h('tr', {},
          h('td', { class: 'num' }, String(e.num ?? '').padStart(2, '0')),
          h('td', {}, h('div', { class: 'ep-title' }, e.title || id), e.en && e.en !== e.title ? h('small', { class: 'muted' }, e.en) : null),
          h('td', {}, h('div', { class: 'steps' }, STEPS.map((st) => chip(e.steps?.[st], t(`step_${st}`))))),
          h('td', { class: 'muted' }, fmtDuration(e.duration)),
          h('td', { class: 'actions' },
            h('a', { href: `${previewBase(ctx.meta)}/p/${view.name}/engine/player.html?ep=${id}`, target: '_blank', rel: 'noopener noreferrer' }, t('open')),
            e.steps?.check === 'done' ? h('button', { class: 'link', type: 'button', onclick: () => fileDialog(view.name, `episodes/${id}/script.md`, `${id} · ${t('script')}`) }, t('script')) : null,
            e.steps?.factcheck === 'done' ? h('button', { class: 'link', type: 'button', onclick: () => fileDialog(view.name, `work/reviews/${id}.md`, `${id} · ${t('review')}`) }, t('review')) : null,
            redo)),
        e.error || e.qa || e.warnings ? h('tr', { class: 'sub' }, h('td'), h('td', { colspan: 4 },
          e.error ? h('span', { class: 'bad' }, e.error) : null,
          e.warnings ? h('span', { class: 'warn' }, ` ⚠ ${e.warnings} layout warning(s)`) : null,
          e.qa ? h('span', { class: 'muted' }, ` · Whisper: ${e.qa}`) : null)) : null,
      ];
    }))));
}

export function progressPanel(ctx, logsNode) {
  const { view } = ctx;
  const st = view.state;
  const waiting = st.stages.approve === 'waiting' && !st.running;
  const cost = Object.values(st.jobs || {}).reduce((a, j) => a + (j.costUsd || 0), 0);
  return h('section', { class: 'card' },
    h('h2', {}, t('progress')),
    h('div', { class: 'stages' }, STAGES.map((s, i) => [i ? h('span', { class: 'arrow' }, '→') : null, chip(st.stages[s], t(`stage_${s}`))])),
    waiting ? approvalPanel(ctx) : view.planMd ? h('details', { class: 'plan-details' }, h('summary', {}, t('viewPlan')), h('div', { class: 'md plan', html: md(view.planMd) })) : null,
    h('h3', {}, t('episodes')),
    episodeRows(ctx),
    cost ? h('p', { class: 'muted small' }, t('cost', { n: cost.toFixed(2) })) : null,
    logsNode);
}

// ------------------------------------------------------------------ videos
export function videosPanel(ctx) {
  const { view } = ctx;
  return h('section', { class: 'card' }, h('h2', {}, t('videos')),
    view.videos.length
      ? h('div', { class: 'videos' }, view.videos.map((v) => {
          const src = `${previewBase(ctx.meta)}/p/${view.name}/${v.path.split('/').map(enc).join('/')}`;
          return h('figure', {}, h('video', { controls: true, preload: 'metadata', src }),
            h('figcaption', {}, h('span', { class: 'path' }, v.path.split('/').pop()), h('span', { class: 'muted' }, fmtBytes(v.size)), h('a', { href: src, download: '' }, t('download'))));
        }))
      : h('p', { class: 'muted' }, t('noVideos')));
}
