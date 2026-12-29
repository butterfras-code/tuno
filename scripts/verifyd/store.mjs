import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve, sep } from 'node:path';

export const MAX_JOB_HISTORY = 200;
const MOST_CRASHES = 3;

export function resolveVerifydHome(env = process.env) {
  return env.TUNO_VERIFYD_HOME || join(env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'tuno-verifyd');
}

export function resolveEvidenceStore(env = process.env) {
  return env.TUNO_EVIDENCE || join(env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'tuno-verification-evidence');
}

export function ensureLayout(home) {
  const dirs = {
    home,
    previews: join(home, 'previews'),
    logs: join(home, 'logs'),
    artifacts: join(home, 'artifacts'),
    stateFile: join(home, 'state.json'),
    worktree: join(home, 'worktree'),
    depsFile: join(home, 'worktree-deps.json'),
  };
  for (const dir of [dirs.home, dirs.previews, dirs.logs, dirs.artifacts]) {
    mkdirSync(dir, { recursive: true });
  }
  return dirs;
}

const shortHash = value => createHash('sha256').update(String(value)).digest('hex').slice(0, 8);

/**
 * Converts a branch name, ref, or SHA into a safe filesystem slug (max 48 chars).
 */
export function slugifyBranch(input) {
  const raw = typeof input === 'string' ? input.trim() : '';
  if (!raw) return 'default';
  let cleaned = raw;
  if (cleaned.startsWith('refs/heads/')) cleaned = cleaned.slice('refs/heads/'.length);
  else if (cleaned.startsWith('refs/remotes/origin/')) cleaned = cleaned.slice('refs/remotes/origin/'.length);
  else if (cleaned.startsWith('origin/')) cleaned = cleaned.slice('origin/'.length);

  let slug = cleaned.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (!slug) return `b-${shortHash(raw)}`;
  if (slug.length > 48) {
    slug = `${slug.slice(0, 39).replace(/-+$/g, '')}-${shortHash(raw)}`;
  }
  return slug;
}

/**
 * Detects raw or encoded path traversal sequences before URL normalization strips them.
 */
export function hasTraversalSequence(rawPathname) {
  if (typeof rawPathname !== 'string') return true;
  if (rawPathname.includes('\0') || rawPathname.includes('\\')) return true;
  if (/%00|%5c|%2f/i.test(rawPathname)) return true;
  if (/%2e%2e/i.test(rawPathname)) return true;
  if (/(^|\/)\.\.(\/|$)/.test(rawPathname)) return true;
  let decoded;
  try {
    decoded = decodeURIComponent(rawPathname);
  } catch {
    return true;
  }
  if (decoded.includes('\0') || decoded.includes('\\')) return true;
  if (/(^|\/)\.\.(\/|$)/.test(decoded)) return true;
  return false;
}

/**
 * Resolves `segments` inside `rootDir`, returning null if the result escapes `rootDir`.
 */
export function safeResolveWithin(rootDir, ...segments) {
  const root = resolve(rootDir);
  for (const segment of segments) {
    if (typeof segment !== 'string' || segment.includes('\0') || segment.includes('\\')) return null;
  }
  const target = resolve(root, ...segments);
  if (target === root || target.startsWith(root + sep)) return target;
  return null;
}

/**
 * Validates a single filename or check directory segment for the Evidence API.
 */
export function validateEvidenceSegment(segment) {
  if (typeof segment !== 'string' || !segment.length) return false;
  if (segment === '.' || segment === '..' || segment.startsWith('.') || segment.includes('..')) return false;
  return /^[a-zA-Z0-9_.-]+$/.test(segment);
}

/**
 * Writes arbitrary bytes atomically via a temporary sibling file and rename.
 */
export function atomicWriteFile(filePath, data, mode) {
  const parent = resolve(filePath, '..');
  mkdirSync(parent, { recursive: true });
  const tmp = `${filePath}.${process.pid}.${Math.random().toString(36).slice(2, 8)}.tmp`;
  writeFileSync(tmp, data, { mode });
  renameSync(tmp, filePath);
}

/**
 * Writes formatted JSON atomically.
 */
export function atomicWriteJson(filePath, value) {
  atomicWriteFile(filePath, JSON.stringify(value, null, 2) + '\n');
}

export function createEmptyState() {
  return {
    version: 1,
    lastGreenDev: null, secondTries: {}, release: { tries: [], promotion: null },
    previews: [], cloudflare: {},
    jobs: [],
  };
}

/**
 * Loads persisted daemon state. Queued jobs keep their place. A job that was running on this computer goes back to the
 * queue; one on another computer is still running there, and its lease decides.
 */
export function loadState(home) {
  const { stateFile } = ensureLayout(home);
  if (!existsSync(stateFile)) return createEmptyState();
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(stateFile, 'utf8'));
  } catch {
    return createEmptyState();
  }
  const jobs = Array.isArray(parsed.jobs) ? parsed.jobs : [];
  let recovered = false;
  for (const job of jobs) {
    // Whoever was starting this thread is gone. The button must work again.
    if (job?.fix?.status === 'starting') { job.fix = null; recovered = true; }
    if (job?.status === 'running' && (!job.workerId || job.workerId === 'local')) {
      job.status = 'queued';
      job.phase = 'requeued';
      job.workerId = null;
      job.workerName = null;
      job.startedAt = null;
      job.attempts = Math.max(0, (job.attempts || 1) - 1);
      job.failoverReason = 'Daemon restarted before job completed';
      // A planned restart says so first. A job that takes the daemon down with it must not do that for ever.
      job.crashes = job.interrupted ? (job.crashes || 0) : (job.crashes || 0) + 1;
      if (job.crashes >= MOST_CRASHES) Object.assign(job, { status: 'failed', phase: 'failed', finishedAt: new Date().toISOString(), error: `The daemon stopped unexpectedly ${job.crashes} times while this job ran, so it was not started again.` });
      recovered = true;
    }
    if (job) delete job.interrupted;
  }
  const state = {
    version: 1,
    lastGreenDev: parsed.lastGreenDev ?? null,
    release: { tries: parsed.release?.tries ?? [], promotion: parsed.release?.promotion ?? null },
    secondTries: parsed.secondTries && typeof parsed.secondTries === 'object' ? parsed.secondTries : {},
    previews: Array.isArray(parsed.previews) ? parsed.previews : [],
    // Links to branches that nothing has asked about for long go with their jobs.
    cloudflare: Object.fromEntries(Object.entries(parsed.cloudflare ?? {}).filter(([branch]) => jobs.some(job => job?.branch === branch))),
    jobs: jobs.slice(0, MAX_JOB_HISTORY),
  };
  if (recovered) atomicWriteJson(stateFile, state);
  return state;
}

export function saveState(home, state) {
  const { stateFile } = ensureLayout(home);
  const trimmed = {
    version: 1,
    lastGreenDev: state.lastGreenDev ?? null,
    release: state.release,
    secondTries: state.secondTries ?? {},
    previews: Array.isArray(state.previews) ? state.previews : [],
    cloudflare: state.cloudflare ?? {},
    jobs: Array.isArray(state.jobs) ? state.jobs.slice(0, MAX_JOB_HISTORY) : [],
  };
  atomicWriteJson(stateFile, trimmed);
}
