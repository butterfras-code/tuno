import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { activeBrowserOverrides, selectedBrowserPlan, browserJobs, releaseBrowserJobs } from './verification-browser.mjs';
import { Evidence } from './verification-evidence.mjs';
import { createRun, runJobs, VerificationPool, withCheckoutLock, writeReport, GLOBAL_RUNNERS, PAIR_ENGINES, RELEASE_RUNNERS, TASK_RUNNERS } from './verification-runner.mjs';

await withCheckoutLock(async signal => {
  const { plan, build, fresh, wholeMachine, first, focused } = selectedBrowserPlan(process.argv.slice(2));
  // The same parts as a release, so that these results count there. Local overrides choose their own parts.
  const jobs = (activeBrowserOverrides(process.env).length ? browserJobs(plan) : releaseBrowserJobs(plan, { pairEngines: wholeMachine && PAIR_ENGINES }))
    .map(job => first.includes(job.file) ? { ...job, first: true } : job);
  const workers = wholeMachine ? RELEASE_RUNNERS : TASK_RUNNERS;
  const directory = createRun('browser');
  const screenshots = process.env.TUNO_SCREENSHOTS === '1' ? 'all' : 'failures';
  const started = Date.now();
  const pool = new VerificationPool({ signal, slots: Math.max(GLOBAL_RUNNERS, workers) });
  let results = [], passed = false, failure;
  const save = () => {
    let release = {};
    try { release = JSON.parse(readFileSync('dist/release.json', 'utf8')); } catch { /* Retain preflight failures. */ }
    const report = {
      build: release.build, revision: release.revision, dirty: release.dirty, checkedAt: new Date().toISOString(),
      elapsedMs: Date.now() - started, passed, focused, screenshots, failure,
      reused: results.filter(item => item.reused).length,
      unsteady: results.filter(item => item.earlierFailures).map(item => item.check),
      results,
      runners: { global: pool.slots, perTask: workers }, runDirectory: directory,
      pending: jobs.filter(job => !results.some(r => r.check === job.check && !['pending', 'queued'].includes(r.result))).map(({ check, engine, file }) => ({ check, engine, file })),
    };
    writeReport(join(directory, 'browser-summary.json'), report);
    mkdirSync('dist/validation', { recursive: true });
    writeReport('dist/validation/browser-summary.json', report);
  };
  console.log(`Browser verification (${focused ? 'focused' : 'full'}): ${workers} at a time. Reports: ${directory}`);
  try {
    if (build) {
      const built = await runJobs([{ check: 'build', command: 'npm', args: ['run', 'build:official'], exclusive: true }], { directory: join(directory, 'build'), pool });
      if (built[0].result !== 'passed') { results = built; throw Error(`Build failed. See ${built[0].log}`); }
    }
    // Fail before scheduling browser checks when there is no build to serve.
    JSON.parse(readFileSync('dist/release.json', 'utf8'));
    const evidence = new Evidence({ reuse: !fresh && screenshots !== 'all' });
    await runJobs(jobs, { directory: join(directory, 'browser'), pool, workers, evidence, onUpdate: current => { results = current.map(item => ({ ...item })); save(); } });
    const kept = results.filter(item => item.reused), unsteady = results.filter(item => item.earlierFailures);
    if (kept.length) console.log(`${kept.length} of ${jobs.length} browser checks were reused: each passed on exactly this code, the oldest on ${kept.map(item => item.reused.passedAt).sort()[0]}. --fresh runs them all.`);
    for (const item of unsteady) console.log(`Unsteady: ${item.check} also failed ${item.earlierFailures} time${item.earlierFailures === 1 ? '' : 's'} on exactly this code.`);
    passed = results.length === jobs.length && results.every(item => item.result === 'passed');
    if (!passed) failure = 'One or more checks failed or were cancelled. See individual logs.';
  } catch (error) { failure = error.message; }
  finally {
    const reusedCount = results.filter(item => item.reused).length;
    const unsteadyCount = results.filter(item => item.earlierFailures).length;
    save();
    console.log(`Browser verification ${passed ? 'passed' : 'FAILED'} in ${((Date.now() - started) / 60000).toFixed(1)} minutes (${results.length - reusedCount} executed, ${reusedCount} reused${unsteadyCount ? `, ${unsteadyCount} unsteady` : ''}). ${join(directory, 'browser-summary.json')}`);
    if (failure) console.error(failure);
    if (!passed) process.exitCode = 1;
  }
});
