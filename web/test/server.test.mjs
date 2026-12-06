// Web server: security guards, project API, uploads, file whitelist, env handling.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { createServer, createPreviewServer } from '../server.mjs';
import { utf8Boundary } from '../api.mjs';
import { projectDir } from '../../pipeline/paths.mjs';

const NAME = `test-web-${process.pid}`;
let server;
let preview;
let base;
let pbase;
const envFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'coursereel-env-')), '.env');

function req(method, p, { body, headers = {}, raw = false, on = base } = {}) {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? null : Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body));
    const r = http.request(`${on}${p}`, { method, headers: { 'x-coursereel': '1', ...(data && !Buffer.isBuffer(body) ? { 'content-type': 'application/json' } : {}), ...headers } }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const buf = Buffer.concat(chunks);
        resolve({ status: res.statusCode, headers: res.headers, body: raw ? buf : JSON.parse(buf.toString() || '{}') });
      });
    });
    r.on('error', reject);
    if (data) r.write(data);
    r.end();
  });
}

before(async () => {
  process.env.COURSEREEL_ENV_FILE = envFile;
  preview = createPreviewServer();
  await new Promise((r) => preview.listen(0, '127.0.0.1', r));
  pbase = `http://127.0.0.1:${preview.address().port}`;
  server = createServer({ previewPort: () => preview.address().port });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => {
  server.close();
  preview.close();
  fs.rmSync(projectDir(NAME), { recursive: true, force: true });
  fs.rmSync(path.dirname(envFile), { recursive: true, force: true });
  delete process.env.MIMO_API_KEY;
});

test('rejects foreign Host headers and API calls without X-Coursereel', async () => {
  assert.equal((await req('GET', '/api/meta', { headers: { host: 'evil.example:80' } })).status, 421);
  assert.equal((await req('GET', '/p/x/engine/player.html', { on: pbase, headers: { host: 'evil.example:80' } })).status, 421);
  assert.equal((await req('POST', '/api/projects', { body: {}, headers: { 'x-coursereel': '' } })).status, 403);
  assert.equal((await req('GET', '/api/doctor?refresh=1', { headers: { 'x-coursereel': '' } })).status, 403, 'GETs that start processes need it too');
});

test('the preview origin has no API, the UI origin has no project files', async () => {
  assert.equal((await req('GET', '/api/meta', { on: pbase })).status, 404);
  assert.equal((await req('POST', '/api/env', { on: pbase, body: { COURSEREEL_PYTHON: 'x' } })).status, 405);
  assert.equal((await req('GET', '/p/x/engine/player.html', { raw: true })).status, 404);
  assert.equal((await req('GET', '/api/meta')).body.data.previewPort, preview.address().port);
});

test('utf8Boundary never splits a character', () => {
  const b = Buffer.from('ab中文');
  for (let n = 0; n <= b.length; n++) assert.doesNotThrow(() => b.subarray(0, utf8Boundary(b, n)).toString('utf8'));
  assert.equal(utf8Boundary(b, 4), 2);
  assert.equal(utf8Boundary(b, 5), 5);
});

test('serves the UI and meta', async () => {
  const page = await req('GET', '/', { raw: true });
  assert.equal(page.status, 200);
  assert.match(page.body.toString(), /Coursereel/);
  const meta = await req('GET', '/api/meta');
  assert.equal(meta.body.ok, true);
  assert.deepEqual(meta.body.data.agents.map((a) => a.id), ['claude', 'codex', 'gemini', 'opencode']);
  assert.deepEqual(meta.body.data.tts.map((p) => p.id), ['mimo', 'openai', 'edge', 'say']);
  assert.equal((await req('GET', '/../package.json', { raw: true })).status, 404);
});

test('project lifecycle: create, upload, read, settings, guards', async () => {
  const bad = await req('POST', '/api/projects', { body: { name: 'Bad Name', course: { series: { zh: 'x' } } } });
  assert.equal(bad.status, 400);
  const created = await req('POST', '/api/projects', { body: { name: NAME, course: { series: { zh: '测试', en: 'Test' }, lang: 'zh', style: 'exam-review' } } });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  assert.equal(created.body.data.course.style, 'exam-review');
  assert.equal(created.body.data.dir, undefined, 'absolute paths are not exposed');
  assert.equal((await req('POST', '/api/projects', { body: { name: NAME, course: { series: { zh: 'x' } } } })).status, 409);

  const up = await req('PUT', `/api/projects/${NAME}/sources?path=${encodeURIComponent('Week 1/notes.md')}`, { body: Buffer.from('# hi\n') });
  assert.equal(up.status, 201);
  assert.deepEqual(up.body.data.map((s) => s.path), ['Week 1/notes.md']);
  for (const p of ['../evil.txt', '.env', 'a/../../x']) {
    assert.equal((await req('PUT', `/api/projects/${NAME}/sources?path=${encodeURIComponent(p)}`, { body: Buffer.from('x') })).status, 400, p);
  }
  assert.ok(!fs.existsSync(path.join(projectDir(NAME), 'evil.txt')));

  const set = await req('POST', `/api/projects/${NAME}/settings`, { body: { agent: { id: 'codex', model: 'gpt-6.2-sol' }, tts: { provider: 'edge' } } });
  assert.equal(set.status, 200);
  assert.equal(set.body.data.agent.id, 'codex');
  assert.equal((await req('POST', `/api/projects/${NAME}/settings`, { body: { parallel: 100 } })).status, 400);

  fs.writeFileSync(path.join(projectDir(NAME), '.env'), 'SECRET=1');
  for (const p of ['.env', '.ENV', '.coursereel/settings.json', '.COURSEREEL/settings.json', 'sources/Week%201/notes.md', 'SOURCES/Week%201/notes.md', 'package.json', 'engine/../.env']) {
    assert.equal((await req('GET', `/p/${NAME}/${p}`, { raw: true, on: pbase })).status, 403, p);
  }
  assert.equal((await req('GET', `/p/${NAME}/engine/player.html`, { raw: true, on: pbase })).status, 200);
  assert.equal((await req('GET', `/p/${NAME}/course.json`, { raw: true, on: pbase })).status, 200);

  // uploading over a folder (or into a "folder" that is a file) fails cleanly and the server keeps running
  assert.equal((await req('PUT', `/api/projects/${NAME}/sources?path=Week%201`, { body: Buffer.from('x') })).status, 409);
  assert.equal((await req('PUT', `/api/projects/${NAME}/sources?path=${encodeURIComponent('Week 1/notes.md/x.txt')}`, { body: Buffer.from('x') })).status, 409);
  const unreadable = path.join(projectDir(NAME), 'out', 'locked.mp4');
  fs.mkdirSync(path.dirname(unreadable), { recursive: true });
  fs.writeFileSync(unreadable, 'x');
  fs.chmodSync(unreadable, 0o000);
  if (process.getuid?.() !== 0) assert.equal((await req('GET', `/p/${NAME}/out/locked.mp4`, { raw: true, on: pbase })).status, 403);
  fs.rmSync(unreadable, { force: true });
  assert.equal((await req('GET', '/api/meta')).status, 200, 'server still alive');

  // a bad source path is rejected before the project is created
  const badName = `${NAME}-bad`;
  assert.equal((await req('POST', '/api/projects', { body: { name: badName, course: { series: { zh: 'x' } }, sourcesPath: '/definitely/not/here' } })).status, 400);
  assert.ok(!fs.existsSync(projectDir(badName)));

  // logs: tail by default, then incremental
  const logs = path.join(projectDir(NAME), '.coursereel', 'logs');
  fs.mkdirSync(logs, { recursive: true });
  fs.writeFileSync(path.join(logs, 'big.log'), `${'line 中文\n'.repeat(20000)}END\n`);
  const first = (await req('GET', `/api/projects/${NAME}/log?name=big`)).body.data;
  assert.ok(first.text.endsWith('END\n') && first.text.length < 70000, 'starts near the end');
  assert.ok(first.text.startsWith('line'), 'starts at a line boundary');
  fs.appendFileSync(path.join(logs, 'big.log'), 'MORE\n');
  assert.equal((await req('GET', `/api/projects/${NAME}/log?name=big&offset=${first.offset}`)).body.data.text, 'MORE\n');
  assert.equal((await req('GET', `/api/projects/${NAME}/file?path=.env`)).status, 403);
  assert.equal((await req('GET', `/api/projects/${NAME}/file?path=docs/../.env`)).status, 403);
  assert.equal((await req('GET', `/api/projects/${NAME}/file?path=docs/PLAN.md`)).status, 404);
  assert.equal((await req('GET', `/api/projects/${NAME}/log?name=../../x`)).status, 400);
  assert.equal((await req('GET', '/api/projects/nope-nope')).status, 404);

  const approve = await req('POST', `/api/projects/${NAME}/approve`, { body: { feedback: 'shorter', start: false } });
  assert.equal(approve.body.data.approval.status, 'revise');
});

test('range requests for video seeking', async () => {
  const f = path.join(projectDir(NAME), 'out', 'clip.mp4');
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, Buffer.alloc(1000, 7));
  const r = await req('GET', `/p/${NAME}/out/clip.mp4`, { raw: true, on: pbase, headers: { range: 'bytes=100-199' } });
  assert.equal(r.status, 206);
  assert.equal(r.body.length, 100);
  assert.equal(r.headers['content-range'], 'bytes 100-199/1000');
  const view = await req('GET', `/api/projects/${NAME}`);
  assert.deepEqual(view.body.data.videos.map((v) => v.path), ['out/clip.mp4']);
});

test('env: secrets are write-only, unknown keys rejected', async () => {
  assert.equal((await req('POST', '/api/env', { body: { PATH: '/tmp' } })).status, 400);
  const r = await req('POST', '/api/env', { body: { MIMO_API_KEY: 'sk-test-123', COURSEREEL_PYTHON: 'python3' } });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.data.MIMO_API_KEY, { secret: true, set: true });
  assert.equal(r.body.data.COURSEREEL_PYTHON.value, 'python3');
  assert.ok(!JSON.stringify(r.body).includes('sk-test-123'));
  assert.match(fs.readFileSync(envFile, 'utf8'), /^MIMO_API_KEY=sk-test-123$/m);
  assert.equal(fs.statSync(envFile).mode & 0o777, 0o600);
  await req('POST', '/api/env', { body: { MIMO_API_KEY: '' } });
  assert.doesNotMatch(fs.readFileSync(envFile, 'utf8'), /MIMO_API_KEY/);
  assert.equal((await req('POST', '/api/env', { body: { COURSEREEL_PYTHON: 'a\nb' } })).status, 400);
});

test('two simultaneous Start requests launch exactly one runner', { timeout: 60000 }, async () => {
  process.env.COURSEREEL_CLAUDE_BIN = path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..', 'pipeline', 'test', 'fixtures', 'stub-agent.mjs');
  const name = `${NAME}-race`;
  try {
    assert.equal((await req('POST', '/api/projects', { body: { name, course: { series: { zh: '竞争' } } } })).status, 201);
    await req('PUT', `/api/projects/${name}/sources?path=notes.md`, { body: Buffer.from('# notes\n') });
    const [a, b] = await Promise.all([req('POST', `/api/projects/${name}/run`, { body: {} }), req('POST', `/api/projects/${name}/run`, { body: {} })]);
    assert.deepEqual([a.status, b.status].sort(), [202, 409]);
    // the runner transcribes (copy), plans with the stub agent and stops at the approval gate
    let state;
    for (let i = 0; i < 100; i++) {
      state = (await req('GET', `/api/projects/${name}`)).body.data.state;
      if (state.status === 'waiting' && !state.running) break;
      await new Promise((r) => setTimeout(r, 300));
    }
    assert.equal(state.status, 'waiting', state.message);
    assert.equal(Object.keys(state.jobs).filter((j) => j === 'plan').length, 1);
    assert.ok(!fs.existsSync(path.join(projectDir(name), '.coursereel', 'run.lock')), 'lock released');
  } finally {
    delete process.env.COURSEREEL_CLAUDE_BIN;
    fs.rmSync(projectDir(name), { recursive: true, force: true });
  }
});
