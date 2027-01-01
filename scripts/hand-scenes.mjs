import { availableParallelism } from 'node:os';
import { chromium, firefox } from './test-browsers.mjs';

// A blur cancels held fingers. Firefox tabs in the same browser take focus
// from each other, so give each worker a browser of its own there.
export async function runHandScenes(scenes, engine, chromiumWorkers) {
  if (!scenes.length) throw Error('No matching hand scenes');
  const separate = engine === 'firefox';
  const count = separate ? Math.min(3, Math.ceil(availableParallelism() / 10)) : chromiumWorkers;
  const launcher = { chromium, firefox }[engine];
  const shared = separate ? null : await launcher.launch();
  try {
    await Promise.all(Array.from({ length: Math.min(scenes.length, count) }, async () => {
      const browser = shared ?? await launcher.launch();
      try {
        while (scenes.length) await scenes.shift()(browser);
      } finally {
        if (!shared) await browser.close();
      }
    }));
  } finally { await shared?.close(); }
}
