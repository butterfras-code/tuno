import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { promisify } from 'node:util';

const run = promisify(execFile);
export const VALID_KINDS = new Set([
  'preview',
  'quick',
  'smart',
  'browser',
  'classroom',
  'full',
  'dev-train',
  'verify-only',
  'classroom-only',
  'releases',
]);
const KIND_MINUTES = { preview: 1, quick: 3, releases: 4, 'classroom-only': 4, classroom: 4, smart: 12, 'verify-only': 20, browser: 25, full: 25, 'dev-train': 25 };

export const usualMinutes = kind => KIND_MINUTES[kind] ?? 15;
const minutes = job => job.estimateMinutes ?? usualMinutes(job.kind);

export const LONGEST_HOLD_MS = 10 * 60_000;

/**
 * How long a job must still wait before it may start; 0 is now. With two or more computers, big jobs leave one free,
 * so that quick checks do not wait for them. That lasts ten minutes at most: a slow computer must not hold up the rest.
 */
export function holdMs(job, jobs, computers, now) {
  const big = item => minutes(item) > 6;
  if (!big(job) || jobs.filter(item => item.status === 'running' && big(item)).length < Math.max(1, computers - 1)) return 0;
  return Math.max(0, (Date.parse(job.queuedAt || '') || 0) + LONGEST_HOLD_MS - now);
}

/** The commit a quick check compares with: the newest one of this branch that passed something wider than a preview. */
export function lastPassedSha(job, jobs) {
  if (!job.branch) return null;
  const passed = jobs.filter(item => item.branch === job.branch && item.status === 'passed' && ['quick', 'smart', 'full', 'verify-only'].includes(item.kind) && item.sha && item.sha !== job.sha);
  return passed.sort((a, b) => Date.parse(b.queuedAt) - Date.parse(a.queuedAt))[0]?.sha ?? null;
}

/**
 * Queued jobs in the order they should run. A job's turn is when it was queued plus how long it should take, so a
 * small job passes a big one, but only one queued at most that much earlier. Nothing can be passed forever.
 */
export function inTurn(jobs) {
  const turn = job => (Date.parse(job.queuedAt || '') || 0) + minutes(job) * 60_000;
  // Newest jobs come first in the state file; equal turns go to the older one.
  return jobs.filter(job => job.status === 'queued').reverse().sort((a, b) => turn(a) - turn(b));
}

/** Minutes a smart job should take, from what its diff selects. Null when that cannot be told. */
export async function estimateSmartMinutes(job, repoPath) {
  if (job.kind !== 'smart' || !job.sha) return null;
  const cwd = job.repoPath && existsSync(job.repoPath) ? job.repoPath : repoPath;
  try {
    const diff = await run('git', ['diff', '--name-only', `origin/dev...${job.sha}`], { cwd, timeout: 10_000 });
    const files = diff.stdout.split('\n').filter(Boolean);
    if (!files.length) return 1;
    const plan = await run(process.execPath, ['scripts/smart-check.mjs', '--dry-run', '--files', files.join(',')], { cwd: repoPath, timeout: 60_000 });
    if (/Docs-only change/.test(plan.stdout)) return 1;
    const count = pattern => Number(pattern.exec(plan.stdout)?.[1] ?? 0);
    return Math.round(3 + count(/(\d+) check\(s\)/) * 0.1 + count(/(\d+) filter\(s\)/) * 0.3);
  } catch { return null; }
}
