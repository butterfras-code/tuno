import { availableParallelism } from 'node:os';
import { basename } from 'node:path';
import { hostBuild } from './test-host.mjs';

// Opening any page saves the whole suite for offline use, which makes a check depend on every app: a change to
// one would rerun the checks of all the others. So only these checks, which test the offline copy or updates,
// get one. For the rest, saving never finishes. That is a normal state on a first visit; Playwright's own
// `serviceWorkers: 'block'` makes the app report a failure instead, which brings up a footer during practice.
export const offlineCopyChecks = new Set(['animation', 'board', 'board-resources', 'buddy', 'dual-app', 'hot-dog', 'notes-adaptive', 'notes',
  'notes-challenge', 'notes-memory', 'notes-multiplayer', 'notes-saved-presets', 'notes-stage2', 'offline-status', 'pwa', 'release',
  'rhythm-craft', 'rhythm-invitation', 'shared-fonts', 'site', 'suite', 'updates', 'watch', 'yard-sweeper',
].map(name => name + '-browser-check.mjs').concat('browser-check.mjs', 'offline-check.mjs'));

function withoutOfflineCopy(browser, check = basename(process.argv[1] ?? '')) {
  // Class rehearsals and one-off tools keep what a real visitor gets.
  if (!check.endsWith('-check.mjs') || offlineCopyChecks.has(check)) return browser;
  for (const open of ['newContext', 'newPage']) {
    const original = browser[open].bind(browser);
    browser[open] = async options => {
      const opened = await original(options);
      if (!options?.serviceWorkers) await opened.addInitScript(() => {
        if (globalThis.ServiceWorkerContainer) ServiceWorkerContainer.prototype.register = () => new Promise(() => {});
      });
      return opened;
    };
  }
  return browser;
}

// Firefox on Linux can lock up its whole audio service when one page asks how late its sound is while another page's
// sound is starting. Every clock then stops and pages that need sound freeze, until the check runs out of time.
// Answer from the clock instead. Nothing here measures the real delay.
function withSteadyLatency(browser) {
  for (const open of ['newContext', 'newPage']) {
    const original = browser[open].bind(browser);
    browser[open] = async options => {
      const opened = await original(options);
      await opened.addInitScript(() => {
        const late = .03;
        Object.defineProperty(AudioContext.prototype, 'outputLatency', { configurable: true, get() { return this.state === 'running' ? late : 0; } });
        AudioContext.prototype.getOutputTimestamp = function () {
          return { contextTime: Math.max(0, this.currentTime - late), performanceTime: performance.now() };
        };
      });
      return opened;
    };
  }
  return browser;
}

// Chromium's headless launch already mutes speaker output. Apply the Firefox
// playback preference before launch so it also covers the first audio frame.
import { chromium as playwrightChromium, firefox as playwrightFirefox } from 'playwright';
export { webkit } from 'playwright';

export const chromium = {
  name: () => playwrightChromium.name(),
  launch: async options => withoutOfflineCopy(await playwrightChromium.launch(options)),
};

export const firefox = {
  name: () => playwrightFirefox.name(),
  async launch(options = {}) {
    const percent = process.env.TUNO_TEST_VOLUME ?? '0';
    if (!/^(?:\d{1,2}|100)$/.test(percent)) {
      throw new Error('TUNO_TEST_VOLUME must be a whole percentage from 0 to 100');
    }
    const browser = withoutOfflineCopy(await playwrightFirefox.launch({
      ...options,
      firefoxUserPrefs: { ...options.firefoxUserPrefs, 'media.volume_scale': String(Number(percent) / 100) },
    }));
    return process.platform === 'linux' ? withSteadyLatency(browser) : browser;
  },
};

// Exclusive suites own the scheduler gate. Use separate contexts for independent
// cases within that gate, and leave smaller machines on the serial path.
export async function runIsolatedCases(cases, run) {
  const queue = [...cases];
  const workers = Math.min(queue.length, Math.max(1, Math.floor(availableParallelism() / 4)));
  const errors = [];
  await Promise.all(Array.from({ length: workers }, async () => {
    while (queue.length) {
      const item = queue.shift();
      try { await run(item); }
      catch (cause) { errors.push(new Error(JSON.stringify(item), { cause })); }
    }
  }));
  if (errors.length) throw new AggregateError(errors, 'Browser scenario failed');
}

// Each case can take its own origin offline without interrupting its sibling.
export function runHostedModes(check) {
  return runIsolatedCases(['hosted', 'hosted-offline'], async mode => {
    const host = await hostBuild();
    try { await check(host, host.url, mode); }
    finally { await host.close(); }
  });
}
