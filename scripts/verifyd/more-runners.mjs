// Loaded with `node --import` when a job tests a commit whose check scripts cannot use the whole computer yet.
// It raises that commit's fixed limits in memory; the files under test stay as committed.
import { registerHooks } from 'node:module';
import { basename } from 'node:path';

const runners = Number(process.env.TUNO_VERIFYD_RUNNERS);

export function raiseLimits(source, count) {
  return source
    .replace(/(export const TASK_RUNNERS = )3;/, `$1${count};`)
    .replace(/(export const GLOBAL_RUNNERS = )6;/, `$1${Math.max(6, count)};`);
}

// browser-suite.mjs starts itself again once it holds the checkout, and only that second process runs checks.
// Naming the checkout leaves alone the small copies of the suite that unit tests run.
if (runners > 3 && basename(process.argv[1] ?? '') === 'browser-suite.mjs' && process.env.TUNO_VERIFYD_CHECKOUT
  && process.env.TUNO_VERIFICATION_CHECKOUT === process.env.TUNO_VERIFYD_CHECKOUT) {
  registerHooks({
    load(url, context, nextLoad) {
      const loaded = nextLoad(url, context);
      if (!url.endsWith('/scripts/verification-runner.mjs')) return loaded;
      return { ...loaded, source: raiseLimits(Buffer.from(loaded.source).toString('utf8'), runners) };
    },
  });
  // The checks themselves run as they always do.
  const rest = (process.env.NODE_OPTIONS ?? '').split(' ').filter(option => option && !option.endsWith('/more-runners.mjs'));
  if (rest.length) process.env.NODE_OPTIONS = rest.join(' '); else delete process.env.NODE_OPTIONS;
}
