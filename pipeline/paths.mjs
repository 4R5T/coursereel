// Repository layout. Everything the pipeline touches is resolved from here.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const KIT = path.join(REPO, 'kit');
export const PROMPTS = path.join(REPO, 'prompts');
export const PROJECTS = path.join(REPO, 'projects');

/** Project names become folder names and URL parts: keep them boring. */
export const PROJECT_NAME_RE = /^[a-z0-9][a-z0-9-]{0,47}$/;

export function projectDir(name) {
  if (!PROJECT_NAME_RE.test(String(name || ''))) {
    throw new Error(`invalid project name "${name}": use lowercase letters, digits and dashes (max 48 chars)`);
  }
  return path.join(PROJECTS, name);
}

/** Pipeline bookkeeping inside a project (settings, state, logs, briefs). */
export const stateDir = (dir) => path.join(dir, '.coursereel');
