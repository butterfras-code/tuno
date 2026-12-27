import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { browserPlan, validateBrowserChecks } from './browser-checks.mjs';
import { activeBrowserOverrides, releaseBrowserJobs } from './verification-browser.mjs';
import { createRun, runJobs, VerificationPool, withCheckoutLock, writeReport, GLOBAL_RUNNERS, PAIR_ENGINES, RELEASE_RUNNERS } from './verification-runner.mjs';

await withCheckoutLock(async signal => {
  if (process.argv.length > 2) throw Error('verify always runs the full release matrix. Use browser-suite.mjs --check/--engine for focused checks.');
  const overrides = activeBrowserOverrides(process.env);
  if (overrides.length) throw Error(`Unset ${overrides.join(', ')} before release verification. Use browser-suite.mjs for focused checks.`);
  const directory = createRun('release');
  const screenshots = process.env.TUNO_SCREENSHOTS === '1' ? 'all' : 'failures';
  const pool = new VerificationPool({ signal, slots: Math.max(GLOBAL_RUNNERS, RELEASE_RUNNERS) });
  const started = Date.now();
  let results = [], automatedChecksPassed = false, failure;
  const save = () => {
    let release = {};
    try { release = JSON.parse(readFileSync('dist/release.json', 'utf8')); } catch { /* Preserve pre-build failures. */ }
    const report = {
      build: release.build, revision: release.revision, dirty: release.dirty,
      checkedAt: new Date().toISOString(), elapsedMs: Date.now() - started,
      automatedChecksPassed, screenshots, physicalAcceptance: 'pending', failure, results,
      runners: { global: pool.slots, perTask: RELEASE_RUNNERS }, runDirectory: directory,
      untested: ['Managed Chromebook', 'Physical Safari', 'Real microphone/speakers/headphones', 'OS installation', 'Production HTTPS deployment', 'Classroom projection', 'Galaxy Z Fold8 measured viewports and physical fold/unfold transition'],
      unavailable: ['Automated WebKit: required system libraries absent on this host'],
    };
    writeReport(join(directory, 'summary.json'), report);
    mkdirSync('dist/validation', { recursive: true });
    writeReport('dist/validation/summary.json', report);
  };
  console.log(`Release verification: ${RELEASE_RUNNERS} runners / ${pool.slots} shared. Reports: ${directory}`);
  try {
    validateBrowserChecks();
    results.push({ check: 'browser check registry', result: 'passed' });
    for (const job of [
      // Named as Cloudflare names tuno.cc's build, so the checks see what production gets, Chromatic Tug included.
      { check: 'typecheck, unit tests, build', command: 'npm', args: ['run', 'check'], env: { TUNO_EXHAUSTIVE_GENERATION: '1', CF_PAGES: '1', CF_PAGES_BRANCH: 'main' } },
      { check: 'extended synthetic pitch benchmark', command: process.execPath, args: ['scripts/pitch-benchmark.ts', '--check'] },
      { check: 'release integrity', command: process.execPath, args: ['scripts/release-check.mjs'] },
    ]) {
      // Build/unit subprocesses and benchmark measurements share the same pool.
      const checked = await runJobs([{ ...job, exclusive: true }], { directory: join(directory, `preflight-${results.length}`), pool });
      results.push(...checked); save();
      if (checked.some(item => item.result !== 'passed')) throw Error(`Preflight failed: ${job.check}. See ${checked[0].log}`);
    }
    const preflight = [...results];
    const jobs = releaseBrowserJobs(browserPlan(), { pairEngines: PAIR_ENGINES }).map(job => ({
      ...job,
      env: {
        ...job.env,
        TUNO_FAILURE_DIR: join(directory, 'failures', job.check.replace(/[^a-zA-Z0-9_.-]/g, '-')),
      },
    }));
    await runJobs(jobs, {
      directory: join(directory, 'browser'), pool, workers: RELEASE_RUNNERS,
      onUpdate: browser => { results = [...preflight, ...browser.map(item => ({ ...item }))]; save(); },
    });
    automatedChecksPassed = results.length === preflight.length + jobs.length && results.every(item => item.result === 'passed');
    if (!automatedChecksPassed) failure = 'One or more browser checks failed or were cancelled. See individual logs; all checks were collected.';
  } catch (error) { failure = error.message; }
  finally {
    save();
    console.log(`Release verification ${automatedChecksPassed ? 'passed' : 'FAILED'} in ${((Date.now() - started) / 60000).toFixed(1)} minutes. ${join(directory, 'summary.json')}`);
    if (failure) console.error(failure);
    if (!automatedChecksPassed) process.exitCode = 1;
  }
});
