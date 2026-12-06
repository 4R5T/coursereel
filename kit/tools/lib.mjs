// Shared helpers for tools: static server, browser launch, episode loading.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Series episode ids: two lowercase letters + two digits, optional "-en" (ep01, mt03, fn12-en …).
 * Reference (ref00) and test (smoke) episodes deliberately do not match, so "all" never includes them. */
export const EPISODE_RE = /^[a-z]{2}\d{2}(-en)?$/;

export const langOf = (ep) => (/-en$/.test(ep) ? 'en' : 'zh');

/** Series episodes in this project, sorted; lang 'zh' | 'en' | undefined (both). */
export function listEpisodes(lang) {
  const dir = path.join(ROOT, 'episodes');
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((d) => EPISODE_RE.test(d) && fs.existsSync(path.join(dir, d, 'episode.js')))
    .filter((d) => !lang || langOf(d) === lang)
    .sort();
}

/** The project's course.json, or {} if it is missing. Throws on invalid JSON so mistakes surface early. */
export function readCourse() {
  const f = path.join(ROOT, 'course.json');
  if (!fs.existsSync(f)) return {};
  try {
    return JSON.parse(fs.readFileSync(f, 'utf8'));
  } catch (e) {
    throw new Error(`course.json is not valid JSON: ${e.message}`);
  }
}

/** API keys: the project's own .env first, then the .env of the repo that holds it (<repo>/projects/<name>/). */
export function loadEnvFiles() {
  loadDotEnv(path.join(ROOT, '.env'), { override: true });
  if (path.basename(path.dirname(ROOT)) === 'projects') loadDotEnv(path.join(ROOT, '..', '..', '.env'));
}

/** Load a .env (KEY=value lines) into process.env; variables already set win unless override is true. */
export function loadDotEnv(file = path.join(ROOT, '.env'), { override = false } = {}) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m || (!override && process.env[m[1]] !== undefined)) continue;
    process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.woff2': 'font/woff2', '.woff': 'font/woff',
  '.ttf': 'font/ttf', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav',
};

/** Serve ROOT on a random localhost port. */
export function startServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        const url = new URL(req.url, 'http://x');
        const file = path.normalize(path.join(ROOT, decodeURIComponent(url.pathname)));
        if (!file.startsWith(ROOT)) {
          res.writeHead(403).end();
          return;
        }
        fs.readFile(file, (err, data) => {
          if (err) {
            res.writeHead(404).end('not found');
            return;
          }
          res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
          res.end(data);
        });
      } catch (e) {
        res.writeHead(500).end(String(e));
      }
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

export async function launch() {
  return chromium.launch({ args: ['--font-render-hinting=none', '--disable-lcd-text', '--force-color-profile=srgb'] });
}

export function episodeDir(ep) {
  const dir = path.join(ROOT, 'episodes', ep);
  if (!/^[a-z0-9_-]+$/i.test(ep) || !fs.existsSync(path.join(dir, 'episode.js'))) {
    throw new Error(`episode "${ep}" not found (expected episodes/${ep}/episode.js)`);
  }
  return dir;
}

/** Open the player for `ep` and wait until the engine is built. Collects page errors. */
export async function openEpisode(browser, port, ep, { estimate = false, timeoutMs = 120000 } = {}) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') errors.push(`console.${m.type()}: ${m.text()}`);
  });
  const q = `ep=${ep}&render=1${estimate ? '&estimate=1' : ''}`;
  await page.goto(`http://127.0.0.1:${port}/engine/player.html?${q}`);
  await page.waitForFunction(() => window.__ENGINE && (window.__ENGINE.ready || window.__ENGINE.error), null, { timeout: timeoutMs });
  const err = await page.evaluate(() => window.__ENGINE.error);
  if (err) throw new Error(`episode ${ep} failed to load:\n${err}\n${errors.join('\n')}`);
  return { page, errors };
}

export function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const nxt = argv[i + 1];
      if (nxt !== undefined && !nxt.startsWith('--')) {
        out[k] = nxt;
        i++;
      } else out[k] = true;
    } else out._.push(a);
  }
  return out;
}

export function fmt(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function safeName(s) {
  return String(s).replace(/[\\/:*?"<>|\s]+/g, '_');
}
