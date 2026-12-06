// Coding-agent harnesses the pipeline can drive headlessly. Each adapter turns one job
// (prompt + working directory + model) into a command line, and optionally parses the
// harness's streaming output into readable log lines.
//
// Adding a harness: add an entry with { id, label, bin, install, docs, models, efforts, build(job) }.
// build() returns { args, stdin? }; the prompt goes to stdin when the harness supports it (no argv limits).

/** Tools Claude Code may use without asking in "standard" autonomy (everything the briefs need). */
const CLAUDE_STANDARD_TOOLS = [
  'Read', 'Write', 'Edit', 'MultiEdit', 'Glob', 'Grep', 'LS', 'TodoWrite',
  'Bash(node:*)', 'Bash(npm test:*)', 'Bash(pdftoppm:*)', 'Bash(pdftotext:*)', 'Bash(pdfinfo:*)',
  'Bash(ls:*)', 'Bash(mkdir:*)', 'Bash(cat:*)', 'Bash(head:*)', 'Bash(tail:*)', 'Bash(wc:*)', 'Bash(sed:*)',
  'Bash(grep:*)', 'Bash(rg:*)', 'Bash(find:*)', 'Bash(cp:*)', 'Bash(mv:*)', 'Bash(file:*)', 'Bash(python3:*)',
  'Bash(textutil:*)', 'Bash(unzip:*)',
];

export const AGENTS = {
  claude: {
    id: 'claude',
    label: 'Claude Code',
    bin: 'claude',
    versionArgs: ['--version'],
    install: 'npm install -g @anthropic-ai/claude-code',
    docs: 'https://docs.claude.com/en/docs/claude-code/overview',
    models: ['', 'opus', 'sonnet', 'fable', 'haiku', 'claude-opus-5-5', 'claude-sonnet-5-5', 'claude-fable-5-2'],
    efforts: ['', 'low', 'medium', 'high', 'xhigh', 'max'],
    build({ model, effort, autonomy }) {
      const args = ['-p', '--output-format', 'stream-json', '--verbose'];
      if (model) args.push('--model', model);
      if (effort) args.push('--effort', effort);
      if (autonomy === 'full') args.push('--permission-mode', 'bypassPermissions');
      else args.push('--permission-mode', 'acceptEdits', '--allowedTools', ...CLAUDE_STANDARD_TOOLS);
      return { args, stdin: true };
    },
    parse: parseClaudeStream,
  },
  codex: {
    id: 'codex',
    label: 'Codex CLI',
    bin: 'codex',
    versionArgs: ['--version'],
    install: 'npm install -g @openai/codex',
    docs: 'https://github.com/openai/codex',
    models: ['', 'gpt-6.2-sol', 'gpt-6.2-astra'],
    efforts: ['', 'low', 'medium', 'high', 'xhigh'],
    build({ model, effort, autonomy, cwd, resultFile }) {
      const args = ['exec', '-C', cwd, '--skip-git-repo-check'];
      if (model) args.push('-m', model);
      if (effort) args.push('-c', `model_reasoning_effort="${effort}"`);
      if (autonomy === 'full') args.push('--dangerously-bypass-approvals-and-sandbox');
      else args.push('-s', 'workspace-write');
      if (resultFile) args.push('-o', resultFile);
      args.push('-');
      return { args, stdin: true };
    },
  },
  gemini: {
    id: 'gemini',
    label: 'Gemini CLI',
    bin: 'gemini',
    versionArgs: ['--version'],
    install: 'npm install -g @google/gemini-cli',
    docs: 'https://github.com/google-gemini/gemini-cli',
    models: ['', 'auto', 'gemini-2.5-pro', 'gemini-3.5-flash'],
    listModels: ['models', 'list'], // lines like "gemini-2.5-pro (gemini-2.5-pro)"
    parseModels: (text) => text.split('\n').map((l) => /^([a-z0-9][\w.-]*) \(/.exec(l.trim())?.[1]).filter(Boolean),
    efforts: [''],
    build({ model, autonomy }) {
      // headless mode: the prompt on stdin, -p appends a short instruction to it
      const args = ['-p', 'Carry out the task described above.', '-o', 'text'];
      if (model) args.push('-m', model);
      // shell commands (node tools/check.mjs …) need approval in every mode except yolo
      args.push('--approval-mode', autonomy === 'full' ? 'yolo' : 'auto_edit');
      // one "--allowed-tools=<tool>" per tool: separate values would be parsed as a positional prompt
      if (autonomy !== 'full') for (const t of ['run_shell_command(node)', 'run_shell_command(pdftoppm)', 'run_shell_command(ls)']) args.push(`--allowed-tools=${t}`);
      return { args, stdin: true };
    },
  },
  opencode: {
    id: 'opencode',
    label: 'OpenCode',
    bin: 'opencode',
    versionArgs: ['--version'],
    install: 'curl -fsSL https://opencode.ai/install | bash',
    docs: 'https://opencode.ai/docs/',
    models: [''],
    listModels: ['models'], // `opencode models` prints provider/model ids
    parseModels: (text) => text.split('\n').map((l) => l.trim()).filter((l) => /^[\w.-]+\/[\w.:@-]+$/.test(l)),
    efforts: ['', 'minimal', 'low', 'medium', 'high', 'max'],
    build({ model, effort, autonomy, cwd, prompt }) {
      const args = ['run', '--dir', cwd];
      if (model) args.push('-m', model);
      if (effort) args.push('--variant', effort);
      if (autonomy === 'full') args.push('--auto');
      args.push(prompt);
      return { args, stdin: false };
    },
  },
};

export function getAgent(id) {
  const a = AGENTS[id];
  if (!a) throw new Error(`unknown agent "${id}" (expected one of ${Object.keys(AGENTS).join(', ')})`);
  return a;
}

/** Command line for a job. Pure (no side effects) so it can be unit-tested. */
export function buildCommand(job) {
  const agent = getAgent(job.agent);
  const { args, stdin } = agent.build(job);
  // COURSEREEL_<ID>_BIN overrides the binary (a custom install path, or a stub in tests)
  const cmd = process.env[`COURSEREEL_${agent.id.toUpperCase()}_BIN`] || agent.bin;
  return { cmd, args, stdin: stdin ? job.prompt : null };
}

const short = (s, n = 160) => {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

function describeTool(name, input = {}) {
  if (input.command) return `${name}: ${short(input.command)}`;
  if (input.file_path) return `${name}: ${input.file_path}`;
  if (input.pattern) return `${name}: ${short(input.pattern)}${input.path ? ` in ${input.path}` : ''}`;
  if (input.path) return `${name}: ${input.path}`;
  return name;
}

/**
 * Claude Code stream-json → readable log lines + final result.
 * Returns { lines: string[], result?: string, sessionId?: string, costUsd?: number, isError?: boolean }.
 */
export function parseClaudeStream(line) {
  let ev;
  try {
    ev = JSON.parse(line);
  } catch {
    return { lines: line.trim() ? [line] : [] };
  }
  const out = { lines: [] };
  if (ev.session_id) out.sessionId = ev.session_id;
  if (ev.type === 'system' && ev.subtype === 'init') out.lines.push(`· session ${ev.session_id} (${ev.model || 'default model'})`);
  if (ev.type === 'assistant' && ev.message?.content) {
    for (const c of ev.message.content) {
      if (c.type === 'text' && c.text?.trim()) out.lines.push(c.text.trim());
      if (c.type === 'tool_use') out.lines.push(`→ ${describeTool(c.name, c.input)}`);
    }
  }
  if (ev.type === 'user' && Array.isArray(ev.message?.content)) {
    for (const c of ev.message.content) {
      if (c.type === 'tool_result' && c.is_error) out.lines.push(`  ✗ ${short(typeof c.content === 'string' ? c.content : JSON.stringify(c.content), 240)}`);
    }
  }
  if (ev.type === 'result') {
    out.result = ev.result || '';
    out.isError = !!ev.is_error;
    if (typeof ev.total_cost_usd === 'number') out.costUsd = ev.total_cost_usd;
    out.lines.push(`· finished: ${ev.subtype || 'done'}${typeof ev.total_cost_usd === 'number' ? `, $${ev.total_cost_usd.toFixed(2)}` : ''}${ev.num_turns ? `, ${ev.num_turns} turns` : ''}`);
  }
  return out;
}
