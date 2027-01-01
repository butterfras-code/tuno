// The check for every commit while working: typecheck, related unit tests and a few browser checks closest to what
// changed since the branch last passed. `smart` covers everything a branch affects; this only looks for early trouble.
//
// The daemon runs its own copy of this file inside the checkout under test, so it also works for commits from before it.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, fstatSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { browserChecks as ownChecks } from '../browser-checks.mjs';
import { parts } from '../parts.mjs';
import { planSmartCheck, selectBrowserChecks } from '../smart-check.mjs';
import { VerificationPool } from '../verification-runner.mjs';
import { canMovePool } from './more-runners.mjs';

const MOST = 8, ENOUGH = 4;
/** Far more than it needs even on a busy computer. The usual limit is for a single check. */
export const PASSING_MINUTES = 40;
export const OUT_OF_TIME = 124;

/**
 * At most eight checks. Checks this change edits come first, then ones the branch edits, then the ones that test the
 * changed parts of tUno (parts.mjs). Only a change that no part covers gets a general sample: the most specific checks,
 * and at least four. Checks that must run alone wait for `smart`.
 */
export function quickChecks({ checks, closest, sources, claims = NO_CLAIMS }, { own = [], alone = new Set() } = {}) {
  const usable = names => names.filter(name => checks.includes(name) && !alone.has(name));
  const chosen = new Set(usable([...sources.direct, ...own, ...claims.checks]));
  if (needsSample(claims)) {
    for (const name of usable(closest)) chosen.add(name);
    for (const name of usable([...sources.evidence, ...checks])) if (chosen.size < ENOUGH) chosen.add(name);
  }
  return [...chosen].slice(0, MOST);
}

const NO_CLAIMS = { parts: [], checks: [], untested: [], unlisted: [] };
const appFiles = files => files.filter(file => file.startsWith('src/'));
// A shared piece without a check of its own is reported instead: four screens at random would say little about it.
const needsSample = ({ checks, untested, unlisted }) => appFiles(unlisted).length > 0 || untested.some(id => !parts[id].shared) || (!checks.length && !untested.length);

/** What a pass does not say, in plain words. `ran` are the checks that quickChecks chose. */
export function quickNotes({ claims = NO_CLAIMS }, ran, alone = new Set()) {
  const notes = [], name = id => parts[id].name, unlisted = appFiles(claims.unlisted);
  const rehearsed = claims.untested.filter(id => parts[id].rehearsed), bare = claims.untested.filter(id => !parts[id].rehearsed);
  if (bare.length) notes.push(`No browser check directly tests: ${bare.map(name).join(', ')}.`);
  if (rehearsed.length) notes.push(`Only the class rehearsals directly test: ${rehearsed.map(name).join(', ')}.`);
  if (unlisted.length) notes.push(`Nothing here directly tests: ${unlisted.slice(0, 5).join(', ')}${unlisted.length > 5 ? ` and ${unlisted.length - 5} more` : ''}. If it is a part of tUno, list it in scripts/parts.mjs.`);
  const left = claims.checks.filter(check => !ran.includes(check)), tooSlow = left.filter(check => alone.has(check)), noRoom = left.filter(check => !alone.has(check));
  if (tooSlow.length) notes.push(`Tests this change but must run alone, so it waits for smart: ${tooSlow.join(', ')}.`);
  if (noRoom.length) notes.push(`Tests this change too, but there was no room: ${noRoom.join(', ')}.`);
  return notes;
}

/** What the branch itself changed since `base`. Leaves out what came in by merging dev, which was checked there. */
export function changedSince(root, base) {
  const names = args => execFileSync('git', ['diff', '--name-only', ...args], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\n').filter(Boolean);
  let branch;
  try { branch = names(['origin/dev...HEAD']); } catch { branch = names(['HEAD~1', 'HEAD']); }
  if (!base) return { files: branch, branch };
  try {
    const recent = new Set(names([base, 'HEAD']));
    return { files: branch.filter(file => recent.has(file)), branch };
  } catch { return { files: branch, branch }; } // This computer may not have that commit.
}

/**
 * Runs a command as one of the checks of the longer job beside it, so never during a check that must run alone. The
 * whole quick check is one such turn: it waits for at most one of those, and then goes through without waiting again.
 */
export async function takeTurn(command, args, { pool: options, env } = {}) {
  // The pool starts a process group of its own, which a stopped job would otherwise leave behind.
  const controller = new AbortController(), abort = () => controller.abort(), signals = ['SIGTERM', 'SIGINT'];
  for (const signal of signals) process.on(signal, abort);
  const pool = new VerificationPool({ timeoutMs: PASSING_MINUTES * 60_000, ...options, signal: controller.signal });
  const directory = mkdtempSync(join(tmpdir(), 'tuno-quick-'));
  // The daemon gives a job its log file as output. Write there at once, so that the log can be followed.
  const live = fstatSync(1).isFile(), log = live ? '/dev/stdout' : join(directory, 'log');
  try {
    const outcome = await pool.run({ command, args, env: { ...env, TUNO_VERIFYD_POOL: join(directory, 'pool') } }, log, join(directory, 'started'));
    if (!live) process.stdout.write(readFileSync(log, 'utf8'));
    if (outcome.waitMs > 1000) console.log(`Waited ${(outcome.waitMs / 1000).toFixed(0)}s for the check that had to run alone.`);
    return outcome.timedOut ? 'out of time' : outcome.result;
  } finally {
    for (const signal of signals) process.off(signal, abort);
    rmSync(directory, { recursive: true, force: true });
  }
}

async function main() {
  const { values } = parseArgs({ options: { base: { type: 'string' }, fresh: { type: 'boolean', default: false }, passing: { type: 'boolean', default: false } } });
  if (values.passing && !process.env.TUNO_VERIFYD_POOL && canMovePool(readFileSync('scripts/verification-runner.mjs', 'utf8'))) {
    const result = await takeTurn(process.execPath, [fileURLToPath(import.meta.url), ...process.argv.slice(2)]);
    if (result === 'out of time') console.log(`Quick check ran out of time after ${PASSING_MINUTES} minutes beside a longer job. That says nothing about the change.`);
    if (result !== 'passed') process.exitCode = result === 'out of time' ? OUT_OF_TIME : 1;
    return;
  }
  const root = process.cwd(), started = Date.now();
  const load = file => import(pathToFileURL(join(root, 'scripts', file)));
  const { browserChecks } = await load('browser-checks.mjs');
  const { exclusiveChecks } = await load('verification-browser.mjs');
  const active = browserChecks.filter(entry => entry.status === 'active').map(entry => entry.file);
  // A commit from before parts.mjs does not say what its checks test. This copy knows most of them.
  const entries = browserChecks.some(entry => entry.parts) ? browserChecks : ownChecks;
  const { files, branch } = changedSince(root, values.base);
  // A deleted file has no tests of its own, and would otherwise select them all.
  const present = files.filter(file => existsSync(join(root, file)));
  const plan = planSmartCheck(root, present, { active, entries });
  console.log(`Quick check: ${files.length} file${files.length === 1 ? '' : 's'} changed since ${values.base ? `the last pass (${values.base.slice(0, 10)})` : 'dev'}.`);

  const run = (command, ...args) => {
    const result = spawnSync(command, args, { cwd: root, stdio: 'inherit' });
    if (result.error) throw result.error;
    if (result.status === 0) return;
    console.log(`Quick check FAILED in ${((Date.now() - started) / 1000).toFixed(0)}s at: ${[command === process.execPath ? 'node' : command, ...args].join(' ').slice(0, 120)}`);
    process.exit(1);
  };
  const done = checks => console.log(`Quick check passed in ${((Date.now() - started) / 1000).toFixed(0)}s. ${checks} Run smart once before merging.`);

  if (files.length && plan.docsOnly && present.length === files.length) {
    run('git', 'diff', '--check', 'origin/dev...HEAD');
    return done('Documentation only.');
  }
  // Beside a longer job, these can use whatever processor time its checks leave.
  const yielding = (command, ...args) => values.passing ? run('nice', '-n', '10', command, ...args) : run(command, ...args);
  // Even a commit that only merges dev should still compile and build.
  yielding('npm', 'run', 'typecheck');
  if (plan.unit.mode === 'full') yielding('npm', 'test');
  else if (plan.unit.tests.length) yielding(process.execPath, '--test', ...plan.unit.tests);
  yielding('npm', 'run', 'build:official');

  // The build tells which pages a file ends up in, so choose after it.
  const selected = selectBrowserChecks(root, present, { active, entries });
  const own = branch.filter(file => file.startsWith('scripts/')).map(file => file.slice('scripts/'.length));
  const checks = quickChecks(selected, { own, alone: exclusiveChecks });
  const notes = quickNotes(selected, checks, exclusiveChecks);
  if (selected.claims.parts.length) console.log(`Changed: ${selected.claims.parts.map(id => parts[id].name).join(', ')}.`);
  if (checks.length) {
    const suite = readFileSync(join(root, 'scripts/browser-suite.mjs'), 'utf8');
    if (process.env.TUNO_VERIFYD_POOL) {
      process.env.TUNO_VERIFYD_CHECKOUT = realpathSync(root);
      process.env.NODE_OPTIONS = [process.env.NODE_OPTIONS, `--import=${new URL('./more-runners.mjs', import.meta.url).href}`].filter(Boolean).join(' ');
    }
    run(process.execPath, 'scripts/browser-suite.mjs', '--engine', 'chromium',
      ...(values.fresh ? ['--fresh'] : []), ...(!values.passing && suite.includes('wholeMachine') ? ['--whole-machine'] : []), ...checks.flatMap(name => ['--check', name]));
  }
  done([`Ran ${checks.length} of the ${selected.checks.length} browser checks this change can affect, and no class rehearsals.`, ...notes].join(' '));
}

if (import.meta.main) await main();
