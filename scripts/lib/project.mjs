// Build metadata embedded in the game (revision, branch, source digest, build time).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export const projectRoot = fileURLToPath(new URL('../../', import.meta.url));
export function git(root, args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}
export function repositoryInfo(root = projectRoot) {
  const top = git(root, ['rev-parse', '--show-toplevel']);
  if (relative(resolve(root), resolve(top))) throw Error('Skrypt musi należeć do głównego katalogu tego checkoutu.');
  return {
    revision: git(root, ['rev-parse', 'HEAD']),
    branch: git(root, ['branch', '--show-current']) || '(detached HEAD)',
    dirty: !!git(root, ['status', '--porcelain', '--untracked-files=normal']),
  };
}
export function trackedAndNewFiles(root = projectRoot) {
  return [...new Set(git(root, ['ls-files', '--cached', '--others', '--exclude-standard']).split('\n'))].filter(Boolean).sort();
}
export function sourceDigest(root = projectRoot) {
  let files = [];
  try { files = trackedAndNewFiles(root); } catch { /* Outside Git the digest covers nothing. */ }
  files = files.filter(p => /^(src|server|public)\//.test(p) || /^(index\.html|package(-lock)?\.json|tsconfig\.json|vite\.config\.ts|scripts\/lib\/project\.mjs)$/.test(p));
  const hash = createHash('sha256');
  for (const file of files) if (existsSync(resolve(root, file))) {
    const bytes = readFileSync(resolve(root, file));
    hash.update(`${file}\0${bytes.length}\0`).update(bytes).update('\0');
  }
  return hash.digest('hex');
}
export function buildInfo(root = projectRoot) {
  let repo = { revision: 'unknown', branch: '', dirty: true };
  try { repo = repositoryInfo(root); } catch { /* Builds outside Git still work. */ }
  return { ...repo, source: sourceDigest(root), builtAt: new Date().toISOString() };
}
