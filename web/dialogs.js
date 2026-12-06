// Dialogs: new project, environment check, API keys.
import { h, api, toast, modal, copyButton } from './ui.js';
import { t } from './i18n.js';

const slug = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

export function newProjectDialog(meta, onCreated) {
  const f = {
    name: h('input', { required: true, pattern: '[a-z0-9][a-z0-9-]{0,47}', placeholder: 'linear-algebra' }),
    zh: h('input', { placeholder: '线性代数' }),
    en: h('input', { placeholder: 'Linear Algebra' }),
    lang: h('select', {}, h('option', { value: 'zh' }, t('langZh')), h('option', { value: 'en' }, t('langEn'))),
    style: h('select', {}, h('option', { value: 'lecture' }, t('styleLecture')), h('option', { value: 'exam-review' }, t('styleExam'))),
    audience: h('textarea', { rows: 2, placeholder: t('audiencePh') }),
    refs: h('input', { placeholder: t('refsPh') }),
    notes: h('textarea', { rows: 2, placeholder: t('notesPh') }),
    path: h('input', { placeholder: '/Users/me/Documents/course-materials' }),
  };
  let nameTouched = false;
  f.name.addEventListener('input', () => (nameTouched = true));
  const autoName = () => {
    if (!nameTouched) f.name.value = slug(f.en.value) || slug(f.zh.value);
  };
  f.en.addEventListener('input', autoName);
  f.zh.addEventListener('input', autoName);
  const field = (label, el, hint) => h('label', { class: 'field' }, h('span', {}, label), el, hint ? h('small', {}, hint) : null);
  const form = h('form', { class: 'form-grid', onsubmit: (e) => e.preventDefault() },
    field(t('seriesZh'), f.zh),
    field(t('seriesEn'), f.en),
    field(t('name'), f.name, t('nameHint')),
    field(t('narration'), f.lang),
    h('div', { class: 'span2' }, field(t('style'), f.style)),
    h('div', { class: 'span2' }, field(t('audience'), f.audience)),
    h('div', { class: 'span2' }, field(t('refs'), f.refs)),
    h('div', { class: 'span2' }, field(t('notes'), f.notes)),
    h('div', { class: 'span2' }, field(t('sourcesPath'), f.path)));
  const create = h('button', { class: 'primary', type: 'button' }, t('create'));
  const dlg = modal(t('newProject'), form, [h('button', { class: 'ghost', type: 'button', onclick: () => dlg.close() }, t('cancel')), create]);
  create.onclick = async () => {
    create.disabled = true;
    try {
      const body = {
        name: f.name.value.trim(),
        course: { series: { zh: f.zh.value, en: f.en.value }, lang: f.lang.value, style: f.style.value, audience: f.audience.value, refs: { zh: f.refs.value, en: f.refs.value }, notes: f.notes.value },
        sourcesPath: f.path.value.trim() || undefined,
      };
      const view = await api('POST', '/api/projects', body);
      dlg.close();
      onCreated(view.name);
    } catch (e) {
      toast(e.message, 'error');
      create.disabled = false;
    }
  };
  setTimeout(() => f.zh.focus(), 50);
}

function doctorRows(items) {
  return items.map((i) =>
    h('div', { class: `doc-row ${i.ok ? 'ok' : 'missing'}` },
      h('span', { class: 'mark' }, i.ok ? '✓' : '✗'),
      h('div', { class: 'doc-main' },
        h('div', {}, h('strong', {}, i.label), i.free ? h('span', { class: 'badge free' }, t('free')) : null, i.ok && i.version ? h('span', { class: 'muted' }, ` ${i.version}`) : null),
        i.detail && !i.ok ? h('small', { class: 'muted' }, i.detail) : null,
        !i.ok && i.install ? h('div', { class: 'install' }, h('code', {}, i.install), copyButton(i.install, t('copy'), t('copied'))) : null),
      i.docs ? h('a', { href: i.docs, target: '_blank', rel: 'noopener' }, t('docs')) : null));
}

export function doctorDialog(getDoctor, refresh) {
  const body = h('div', { class: 'doctor' });
  const draw = (d) => {
    body.replaceChildren(
      h('h3', {}, t('required')), ...doctorRows(d.tools.filter((x) => x.required)),
      h('h3', {}, t('agents')), ...doctorRows(d.agents),
      h('h3', {}, t('ttsEngines')), ...doctorRows(d.tts),
      h('p', { class: 'hint' }, t('freeRecs')),
      h('h3', {}, t('optional')), ...doctorRows(d.tools.filter((x) => !x.required)));
  };
  draw(getDoctor());
  const again = h('button', { class: 'ghost', type: 'button' }, t('recheck'));
  again.onclick = async () => {
    again.disabled = true;
    try {
      draw(await refresh());
    } catch (e) {
      toast(e.message, 'error');
    }
    again.disabled = false;
  };
  const dlg = modal(t('env'), body, [again, h('button', { class: 'primary', type: 'button', onclick: () => dlg.close() }, t('close'))]);
}

export async function keysDialog(onSaved) {
  let env;
  try {
    env = await api('GET', '/api/env');
  } catch (e) {
    toast(e.message, 'error');
    return;
  }
  const inputs = {};
  const labels = { MIMO_API_KEY: 'MiMo API key', OPENAI_API_KEY: 'OpenAI API key', OPENAI_TTS_API_KEY: 'OpenAI-compatible TTS key (optional)', OPENAI_TTS_BASE_URL: 'OpenAI-compatible base URL', MIMO_BASE_URL: 'MiMo base URL (optional)', COURSEREEL_PYTHON: t('pythonPath') };
  const rows = Object.entries(env).map(([k, v]) => {
    const input = h('input', v.secret ? { type: 'password', placeholder: t('keyPh'), autocomplete: 'off' } : { value: v.value, placeholder: k === 'COURSEREEL_PYTHON' ? 'python3' : k === 'OPENAI_TTS_BASE_URL' ? 'https://api.openai.com/v1' : '' });
    inputs[k] = input;
    const clear = v.secret && v.set ? h('button', { class: 'ghost small', type: 'button', onclick: () => { input.value = ''; input.dataset.clear = '1'; clear.textContent = '✓'; } }, t('clear')) : null;
    return h('label', { class: 'field' }, h('span', {}, labels[k] || k, v.secret ? h('span', { class: `badge ${v.set ? 'ok' : ''}` }, v.set ? t('keySet') : t('keyNotSet')) : null), h('div', { class: 'row' }, input, clear));
  });
  const save = h('button', { class: 'primary', type: 'button' }, t('save'));
  const dlg = modal(t('keys'), h('div', {}, h('p', { class: 'hint' }, t('keysHint')), ...rows), [h('button', { class: 'ghost', type: 'button', onclick: () => dlg.close() }, t('cancel')), save]);
  save.onclick = async () => {
    const patch = {};
    for (const [k, input] of Object.entries(inputs)) {
      if (env[k].secret) {
        if (input.value.trim()) patch[k] = input.value.trim();
        else if (input.dataset.clear) patch[k] = '';
      } else if (input.value.trim() !== env[k].value) patch[k] = input.value.trim();
    }
    try {
      if (Object.keys(patch).length) await api('POST', '/api/env', patch);
      dlg.close();
      onSaved();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
}
