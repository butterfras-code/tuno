// What the daemon accepts from outside. A job makes it run git and a commit's own scripts, so a web page open in the
// same browser must not be able to queue one, and nothing in a request may reach git as an option.
import { execFileSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { sep } from 'node:path';

const refuse = (message, statusCode) => Object.assign(new Error(message), { statusCode });

/** The daemon answers to an address, a plain computer name or a Tailscale name. A website's name would be a trick to pass as us. */
export function isOurHost(host) {
  const name = String(host ?? '').replace(/:\d+$/, '').toLowerCase();
  return /^\d+\.\d+\.\d+\.\d+$/.test(name) || /^\[[\da-f:.]+\]$/.test(name) || /^[\w-]+$/.test(name) || name.endsWith('.ts.net');
}

/** Browsers always name the page that sends a change. The command line and other computers send no Origin. */
export function refuseOtherSites({ method, headers }) {
  if (!isOurHost(headers.host)) throw refuse('Unknown host name', 403);
  if (['GET', 'HEAD', 'OPTIONS'].includes(method) || headers.origin === undefined) return;
  let origin = null;
  try { origin = new URL(headers.origin).host; } catch { /* "null", or not an address. */ }
  if (origin !== headers.host.toLowerCase()) throw refuse('Requests from other sites are refused', 403);
}

/** A branch, tag or commit name, or null. Refuses options, refspecs and anything git would not allow in a name. */
export function safeRef(value, what) {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name) return null;
  if (name.length > 250 || !/^[\p{L}\p{N}_.@#][\p{L}\p{N}_.@#/+=,()%!&'-]*$/u.test(name) || name.includes('..') || name.includes('@{')) throw refuse(`Invalid ${what}`, 400);
  return name;
}

export function safeSha(value) {
  const sha = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (sha && !/^[a-f0-9]{7,40}$/.test(sha)) throw refuse('Invalid commit id', 400);
  return sha || null;
}

/**
 * The folder a job came from, when it belongs to this repository. A folder on another computer is not here, and its
 * commits come another way. Asks our own repository for its worktrees, so git never reads another folder's settings.
 */
export function ownFolder(value, repoPath) {
  const folder = typeof value === 'string' ? value.trim() : '';
  if (!folder || !existsSync(folder)) return null;
  const real = path => { try { return realpathSync(path); } catch { return null; } };
  const listed = execFileSync('git', ['worktree', 'list', '--porcelain'], { cwd: repoPath, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 10_000 });
  const own = [...listed.matchAll(/^worktree (.+)$/gm)].map(([, path]) => real(path)).filter(Boolean), path = real(folder);
  if (!own.some(root => path === root || path?.startsWith(root + sep))) throw refuse('That folder is not a worktree of this repository', 400);
  return path;
}
