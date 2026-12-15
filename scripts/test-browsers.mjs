import { availableParallelism } from 'node:os';
import { hostBuild } from './test-host.mjs';

// Chromium's headless launch already mutes speaker output. Apply the Firefox
// playback preference before launch so it also covers the first audio frame.
import { firefox as playwrightFirefox } from 'playwright';
export { chromium, webkit } from 'playwright';

export const firefox = {
  name: () => playwrightFirefox.name(),
  launch(options = {}) {
    const percent = process.env.TUNO_TEST_VOLUME ?? '0';
    if (!/^(?:\d{1,2}|100)$/.test(percent)) {
      throw new Error('TUNO_TEST_VOLUME must be a whole percentage from 0 to 100');
    }
    return playwrightFirefox.launch({
      ...options,
      firefoxUserPrefs: { ...options.firefoxUserPrefs, 'media.volume_scale': String(Number(percent) / 100) },
    });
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
