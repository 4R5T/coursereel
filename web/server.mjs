#!/usr/bin/env node
// Local web UI:  npm start  →  http://localhost:4173  (preview server for players and videos on :4174)
//
// Security model (local tool, but agents write code that runs in the browser):
// - both servers bind to 127.0.0.1 and only answer requests whose Host header is localhost (DNS-rebinding guard);
// - every /api request must carry "X-Coursereel: 1" — a cross-site page cannot add that header without a CORS preflight,
//   which this server never grants (CSRF guard);
// - episode code written by agents (the player) and rendered videos are served from a SEPARATE origin (another port)
//   that has no API at all, so agent-written JavaScript can never call the control API;
// - the preview server serves an allowlist of project folders only (never .env, .coursereel, sources/).
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { REPO, projectDir, PROJECT_NAME_RE } from '../pipeline/paths.mjs';
import { files, readJson } from '../pipeline/store.mjs';
import { loadDotEnv } from '../kit/tools/lib.mjs';
import { HttpError, fail, safeJoin, serveFile } from './http.mjs';
import { handleApi } from './api.mjs';

const WEB = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.COURSEREEL_PORT || 4173);
const PREVIEW_PORT = Number(process.env.COURSEREEL_PREVIEW_PORT || PORT + 1);
const HOST = '127.0.0.1';
const STATIC = new Set(['index.html', 'app.js', 'ui.js', 'i18n.js', 'panels.js', 'dialogs.js', 'style.css', 'favicon.svg']);
const PREVIEW_DIRS = new Set(['engine', 'episodes', 'out', 'vendor']);

/** Files the preview server may serve: engine/, episodes/, out/, vendor/, course.json and module output folders. */
export function previewFile(name, rel) {
  if (!PROJECT_NAME_RE.test(name)) throw new HttpError(404, 'not found');
  let clean;
  try {
    clean = decodeURIComponent(rel);
  } catch {
    throw new HttpError(400, 'bad path');
  }
  const parts = clean.split('/').filter(Boolean);
  if (!parts.length || parts.some((p) => p.startsWith('.') || p === '..')) throw new HttpError(403, 'forbidden');
  const dir = projectDir(name);
  const modules = Object.values(readJson(files(dir).course, {})?.modules || {}).map((m) => m.outDir).filter(Boolean);
  const top = parts[0];
  const allowed = (PREVIEW_DIRS.has(top) && parts.length > 1) || (parts.length === 1 && top === 'course.json') || (modules.includes(top) && parts.length > 1);
  if (!allowed) throw new HttpError(403, 'forbidden');
  const full = safeJoin(dir, parts.join('/'));
  // symlinks and case-insensitive file systems: the real path must stay inside the project too
  if (fs.existsSync(full) && !fs.realpathSync(full).startsWith(fs.realpathSync(dir) + path.sep)) throw new HttpError(403, 'forbidden');
  return full;
}

function guard(server, req) {
  const port = server.address()?.port;
  if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(String(req.headers.host || ''))) throw new HttpError(421, 'unexpected Host header');
  return new URL(req.url, `http://${req.headers.host}`);
}

function onError(req, res, e) {
  const status = e.status || 500;
  if (status >= 500) console.error(`[${new Date().toISOString()}] ${req.method} ${req.url}\n`, e);
  if (!res.headersSent) fail(res, status, status >= 500 ? `internal error: ${e.message}` : e.message);
  else res.destroy();
}

/** The UI and its JSON API. `previewPort()` tells the UI where players and videos are served. */
export function createServer({ previewPort = () => PREVIEW_PORT } = {}) {
  const server = http.createServer(async (req, res) => {
    try {
      const url = guard(server, req);
      if (url.pathname.startsWith('/api/')) {
        if (req.headers['x-coursereel'] !== '1') throw new HttpError(403, 'missing X-Coursereel header');
        await handleApi(req, res, url, { previewPort: previewPort() });
        return;
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'method not allowed');
      if (url.pathname === '/' || url.pathname === '/index.html') return serveFile(req, res, path.join(WEB, 'index.html'));
      const name = url.pathname.slice(1);
      if (STATIC.has(name)) return serveFile(req, res, path.join(WEB, name));
      throw new HttpError(404, 'not found');
    } catch (e) {
      onError(req, res, e);
    }
  });
  return server;
}

/** Players and videos: /p/<project>/<allowed path>. There is no API on this origin. */
export function createPreviewServer() {
  const server = http.createServer((req, res) => {
    try {
      const url = guard(server, req);
      if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'method not allowed');
      const p = /^\/p\/([^/]+)\/(.+)$/.exec(url.pathname);
      if (!p) throw new HttpError(404, 'not found');
      serveFile(req, res, previewFile(p[1], p[2]));
    } catch (e) {
      onError(req, res, e);
    }
  });
  return server;
}

function listen(server, port, label) {
  return new Promise((resolve) => {
    server
      .on('error', (e) => {
        console.error(e.code === 'EADDRINUSE' ? `Port ${port} (${label}) is in use. Start with COURSEREEL_PORT=<other port> npm start` : e.message);
        process.exit(1);
      })
      .listen(port, HOST, resolve);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  loadDotEnv(path.join(REPO, '.env'));
  await listen(createPreviewServer(), PREVIEW_PORT, 'preview');
  await listen(createServer(), PORT, 'UI');
  console.log(`Coursereel → http://localhost:${PORT}   (previews on :${PREVIEW_PORT})`);
}
