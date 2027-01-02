// Classes in which some pages are from an earlier release: every release the rehearsal knows, in both browsers. Run by
// the daemon in the commit's folder, before that commit can go to tuno.cc.
//
//   node class-releases.mjs --live <the commit that tuno.cc shows> [--only <check>]…
//
// `--only` runs the named checks again, after a try of the same commit in which all the others passed.
import { execFileSync, spawn } from 'node:child_process';
import { closeSync, mkdirSync, openSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

const REHEARSAL = 'classroom/mixed-version-rehearsal.mjs';
const LONGEST_MS = 10 * 60_000;

export const plan = (releases, live) => {
  if (!releases.includes(live)) throw new Error(`The rehearsal does not know ${live.slice(0, 8)}, the release on tuno.cc. Read docs/releasing.md#classes-with-mixed-releases, then add its class formats to the releases table in ${REHEARSAL}.`);
  return releases.toReversed().flatMap(release => ['chromium', 'firefox'].map(browser => ({ release, browser, check: `old and new: ${release.slice(0, 8)} in ${browser}` })));
};

/** What is left to run. In a second try, the checks that passed in the first one keep their result. */
export function remaining(runs, only = []) {
  const unknown = only.filter(name => !runs.some(({ check }) => check === name));
  if (unknown.length) throw new Error(`No such check: ${unknown.join(', ')}`);
  return runs.map(({ check }) => only.length && !only.includes(check) ? { check, result: 'passed', reused: true } : { check, result: 'pending' });
}

function run(command, args, { env = process.env, log } = {}) {
  return new Promise(resolve => {
    const file = log && openSync(log, 'w');
    const child = spawn(command, args, { env, stdio: ['ignore', file ?? 'inherit', file ?? 'inherit'] });
    const timer = setTimeout(() => child.kill('SIGTERM'), LONGEST_MS);
    const finish = code => { clearTimeout(timer); if (file) closeSync(file); resolve(code); };
    child.once('error', () => finish(1));
    child.once('close', finish);
  });
}

async function main() {
  const { values: { live = '', only } } = parseArgs({ options: { live: { type: 'string' }, only: { type: 'string', multiple: true } } });
  if (!/^[a-f0-9]{40}$/.test(live)) throw new Error('Pass --live <full commit>.');
  const runs = plan(JSON.parse(execFileSync(process.execPath, [REHEARSAL, '--releases'], { encoding: 'utf8' })), live);
  const folder = 'dist/validation/class-releases', results = remaining(runs, only).map(item => item.reused ? item : { ...item, log: join(folder, item.check.replace(/[^\w.-]+/g, '-') + '.log') });
  if (await run('npm', ['run', 'build:official'])) throw new Error('The official build failed.');

  mkdirSync(folder, { recursive: true });
  const save = () => writeFileSync('dist/validation/summary.json', JSON.stringify({ live, results }, null, 2) + '\n');
  save();
  // One at a time: each holds six classes at once, and more than that make Firefox miss its timeouts.
  for (const [i, { release, browser, check }] of runs.entries()) {
    const item = results[i], started = Date.now();
    if (item.reused) continue;
    item.result = 'running'; save();
    item.result = await run(process.execPath, [REHEARSAL, '--previous', release], { env: { ...process.env, TUNO_BROWSER: browser }, log: item.log }) === 0 ? 'passed' : 'failed';
    item.elapsedMs = Date.now() - started; save();
    console.log(`${check}: ${item.result} (${Math.round(item.elapsedMs / 1000)} s)`);
  }
  if (results.some(item => item.result !== 'passed')) process.exitCode = 1;
}

if (import.meta.main) await main().catch(error => { console.error(error.message); process.exitCode = 1; });
