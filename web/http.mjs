// Minimal HTTP helpers (no framework): JSON responses, body reading, static files with Range support.
import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream';

export const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8', '.srt': 'text/plain; charset=utf-8', '.log': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf',
  '.mp4': 'video/mp4', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.aiff': 'audio/aiff',
};

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(body);
}

/** Consistent envelope: { ok, data } on success, { ok: false, error } on failure. */
export const ok = (res, data, status = 200) => sendJson(res, status, { ok: true, data });
export const fail = (res, status, error) => sendJson(res, status, { ok: false, error });

export function readBody(req, limit = 1 << 20) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new HttpError(413, `request body too large (max ${Math.round(limit / 1e6)} MB)`));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

export async function readJsonBody(req) {
  const buf = await readBody(req);
  if (!buf.length) return {};
  try {
    const v = JSON.parse(buf.toString('utf8'));
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('not an object');
    return v;
  } catch {
    throw new HttpError(400, 'request body must be a JSON object');
  }
}

/** Stream a body to a file without holding it in memory. Never throws outside the returned promise. */
export function bodyToFile(req, file, limit) {
  return new Promise((resolve, reject) => {
    try {
      if (fs.existsSync(file) && fs.statSync(file).isDirectory()) throw new HttpError(409, 'a folder with that name already exists');
      // the nearest existing parent must be a folder (uploading "a" and then "a/b.txt" must fail cleanly)
      let d = path.dirname(file);
      while (!fs.existsSync(d) && d !== path.dirname(d)) d = path.dirname(d);
      if (!fs.statSync(d).isDirectory()) throw new HttpError(409, `${path.basename(d)} is a file, not a folder`);
      fs.mkdirSync(path.dirname(file), { recursive: true });
    } catch (e) {
      req.resume();
      reject(e instanceof HttpError ? e : new HttpError(400, e.message));
      return;
    }
    const tmp = `${file}.upload`;
    const out = fs.createWriteStream(tmp);
    let size = 0;
    let failed = false;
    const abort = (err) => {
      if (failed) return;
      failed = true;
      req.unpipe(out);
      req.resume();
      out.destroy();
      fs.rmSync(tmp, { force: true });
      reject(err);
    };
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) abort(new HttpError(413, `file too large (max ${Math.round(limit / 1e6)} MB)`));
    });
    req.pipe(out);
    out.on('finish', () => {
      if (failed) return;
      try {
        fs.renameSync(tmp, file);
        resolve(size);
      } catch (e) {
        fs.rmSync(tmp, { force: true });
        reject(new HttpError(409, `could not save the file: ${e.code || e.message}`));
      }
    });
    out.on('error', (e) => abort(new HttpError(500, `could not write the file: ${e.code || e.message}`)));
    req.on('error', (e) => abort(e));
  });
}

/** Resolve a user-supplied relative path inside root; throws on traversal. */
export function safeJoin(root, rel) {
  const clean = String(rel || '').replace(/\\/g, '/');
  if (clean.includes('\0')) throw new HttpError(400, 'invalid path');
  const full = path.resolve(root, `.${path.posix.sep}${clean}`);
  if (full !== root && !full.startsWith(root + path.sep)) throw new HttpError(403, 'path outside the allowed folder');
  return full;
}

/** Serve a file; supports HTTP Range so <video> can seek. */
export function serveFile(req, res, file) {
  let st;
  try {
    st = fs.statSync(file);
  } catch {
    throw new HttpError(404, 'not found');
  }
  if (!st.isFile()) throw new HttpError(404, 'not found');
  const type = TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (range) {
    const start = range[1] ? Number(range[1]) : Math.max(0, st.size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), st.size - 1) : st.size - 1;
    if (start > end || start >= st.size) {
      res.writeHead(416, { 'content-range': `bytes */${st.size}` }).end();
      return;
    }
    try {
      fs.accessSync(file, fs.constants.R_OK);
    } catch {
      throw new HttpError(403, 'file is not readable');
    }
    res.writeHead(206, { 'content-type': type, 'content-length': end - start + 1, 'content-range': `bytes ${start}-${end}/${st.size}`, 'accept-ranges': 'bytes', 'cache-control': 'no-store' });
    pipeline(fs.createReadStream(file, { start, end }), res, () => {});
    return;
  }
  try {
    fs.accessSync(file, fs.constants.R_OK);
  } catch {
    throw new HttpError(403, 'file is not readable');
  }
  res.writeHead(200, { 'content-type': type, 'content-length': st.size, 'accept-ranges': 'bytes', 'cache-control': 'no-store' });
  if (req.method === 'HEAD') res.end();
  else pipeline(fs.createReadStream(file), res, () => {}); // errors (e.g. client gone) just end the response
}
