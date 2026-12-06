// Run agent jobs and tool commands as child processes, streaming their output into log files.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { buildCommand, getAgent } from './agents.mjs';

const JOB_TIMEOUT_MS = Number(process.env.COURSEREEL_JOB_TIMEOUT_MIN || 240) * 60 * 1000;
const TAIL_BYTES = 16000;

// eslint-disable-next-line no-control-regex
const ANSI_RE = /\x1b\[[0-9;?]*[A-Za-z]|\x1b\][^\x07]*\x07/g;
export const stripAnsi = (s) => String(s).replace(ANSI_RE, '');
/** Progress bars redraw with a bare "\r": turn each redraw into its own log line. */
const crToNewline = (s) => s.replace(/\r(?!\n)/g, '\n');

/** Split a stream into lines; calls onLine for each complete line. */
function lineSplitter(onLine) {
  let buf = '';
  return {
    push(chunk) {
      buf += chunk;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        onLine(buf.slice(0, i));
        buf = buf.slice(i + 1);
      }
    },
    end() {
      if (buf) onLine(buf);
      buf = '';
    },
  };
}

/**
 * Spawn a process, append its output to logFile, resolve with { code, tail }.
 * Never rejects for a non-zero exit; rejects only if the binary cannot be started.
 */
export function runProcess({ cmd, args, cwd, logFile, stdin = null, env = process.env, signal, onStdoutLine, timeoutMs = JOB_TIMEOUT_MS }) {
  return new Promise((resolve, reject) => {
    fs.mkdirSync(path.dirname(logFile), { recursive: true });
    const log = fs.createWriteStream(logFile, { flags: 'a' });
    let logOpen = true;
    /** End the log once; `then` runs after it is flushed, so callers can read the log right away. */
    const endLog = (text, then = () => {}) => {
      if (!logOpen) return then();
      logOpen = false;
      log.end(text, then);
    };
    const write = (text) => logOpen && log.write(text);
    write(`\n$ ${cmd} ${args.map((a) => (a.length > 120 ? `${a.slice(0, 117)}…` : a)).map((a) => (/\s/.test(a) ? JSON.stringify(a) : a)).join(' ')}\n`);
    let tail = '';
    const keep = (s) => {
      tail = (tail + s).slice(-TAIL_BYTES);
    };
    let settled = false;
    const settle = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn(value);
    };
    let child;
    try {
      // never through a shell: arguments (prompts, paths) are passed verbatim
      child = spawn(cmd, args, { cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });
    } catch (e) {
      endLog(`\n✗ could not start ${cmd}: ${e.message}\n`);
      reject(e);
      return;
    }
    const kill = () => {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill('SIGTERM');
        setTimeout(() => child.exitCode === null && child.signalCode === null && child.kill('SIGKILL'), 5000).unref();
      }
    };
    const timer = setTimeout(() => {
      write(`\n✗ timed out after ${Math.round(timeoutMs / 60000)} min\n`);
      kill();
    }, timeoutMs);
    timer.unref();
    signal?.addEventListener('abort', kill, { once: true });

    const out = lineSplitter((rawLine) => {
      const line = stripAnsi(rawLine);
      const shown = onStdoutLine ? onStdoutLine(line) : [line];
      for (const l of shown) {
        write(`${l}\n`);
        keep(`${l}\n`);
      }
    });
    child.stdout.setEncoding('utf8').on('data', (d) => out.push(crToNewline(d)));
    child.stderr.setEncoding('utf8').on('data', (d) => {
      const clean = stripAnsi(crToNewline(d));
      write(clean);
      keep(clean);
    });
    // a child that exits without reading its whole brief must not crash the runner with EPIPE
    child.stdin.on('error', (e) => write(`\n(stdin closed early: ${e.code || e.message})\n`));
    let spawnError = null;
    child.on('error', (e) => {
      spawnError = e.code === 'ENOENT' ? new Error(`"${cmd}" was not found on PATH — install it (see npm run doctor)`) : e;
      endLog(`\n✗ could not start ${cmd}: ${e.message}\n`, () => settle(reject, spawnError));
    });
    child.on('close', (code, sig) => {
      if (spawnError) return; // the error handler settles
      out.end();
      const rc = code ?? (sig ? 128 : 1);
      endLog(`\n[exit ${rc}${sig ? ` ${sig}` : ''}]\n`, () => settle(resolve, { code: rc, tail, aborted: !!signal?.aborted }));
    });
    if (stdin !== null) child.stdin.end(stdin);
    else child.stdin.end();
  });
}

/**
 * Run one agent job. Writes the brief to briefFile, logs to logFile and the agent's final message to resultFile.
 * Returns { code, result, costUsd, sessionId, aborted }.
 */
export async function runAgentJob({ agent, model = '', effort = '', autonomy = 'standard', cwd, prompt, briefFile, logFile, resultFile, signal, env }) {
  fs.mkdirSync(path.dirname(briefFile), { recursive: true });
  fs.mkdirSync(path.dirname(resultFile), { recursive: true });
  fs.writeFileSync(briefFile, prompt);
  fs.rmSync(resultFile, { force: true });
  const adapter = getAgent(agent);
  const { cmd, args, stdin } = buildCommand({ agent, model, effort, autonomy, cwd, prompt, resultFile });
  const meta = { result: '', costUsd: undefined, sessionId: undefined };
  let stdoutAll = '';
  const onStdoutLine = adapter.parse
    ? (line) => {
        const p = adapter.parse(line);
        if (p.result !== undefined) meta.result = p.result;
        if (p.costUsd !== undefined) meta.costUsd = p.costUsd;
        if (p.sessionId) meta.sessionId = p.sessionId;
        return p.lines;
      }
    : (line) => {
        stdoutAll = (stdoutAll + line + '\n').slice(-TAIL_BYTES);
        return [line];
      };
  const r = await runProcess({ cmd, args, cwd, logFile, stdin, signal, env, onStdoutLine });
  // Codex writes its own result file (-o); for the others, save what we captured.
  if (!fs.existsSync(resultFile)) fs.writeFileSync(resultFile, meta.result || stdoutAll || r.tail);
  return { code: r.code, aborted: r.aborted, result: fs.readFileSync(resultFile, 'utf8'), costUsd: meta.costUsd, sessionId: meta.sessionId };
}

/** Run a kit tool (node/python) inside a project. */
export function runTool({ cmd, args, cwd, logFile, signal, env, timeoutMs }) {
  return runProcess({ cmd, args, cwd, logFile, signal, env, timeoutMs: timeoutMs ?? JOB_TIMEOUT_MS });
}

/** A counting semaphore: limit how many async tasks run at once. */
export function semaphore(n) {
  let active = 0;
  const queue = [];
  const release = () => {
    active--;
    if (queue.length) {
      active++;
      queue.shift()();
    }
  };
  return async (fn) => {
    if (active >= n) await new Promise((r) => queue.push(r));
    else active++;
    try {
      return await fn();
    } finally {
      release();
    }
  };
}
