/** Proves in a browser whether Chromatic Tug and its result screen are open in one build, and that the page works either way.
 *   node scripts/chromatic-tug-gate.mjs closed        an ordinary build, or the one that tuno.cc gets
 *   node scripts/chromatic-tug-gate.mjs open          a build made as beta makes it: see `tugHost`
 *   TUNO_URL=<address> node scripts/chromatic-tug-gate.mjs open       a deployed site */
import assert from 'node:assert/strict';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { notesMode, expandRange as openRange, startPractice } from './notes-setup-helpers.mjs';

const expected = process.argv[2]; assert.ok(['open', 'closed'].includes(expected), 'Say which one to expect: open or closed.');
const host = process.env.TUNO_URL ? undefined : await hostBuild(), site = process.env.TUNO_URL ?? host.url;
try {
  for (const [engine, type] of Object.entries({ chromium, firefox })) {
    const browser = await type.launch();
    try {
      // The old address switch must not open it either.
      for (const query of ['', '?tug']) {
        const page = await browser.newPage(), errors = []; page.setDefaultTimeout(15000); page.on('pageerror', error => errors.push(error.message));
        await page.goto(new URL('/notes/' + query, site).href); await notesMode(page, 'Practice');
        if (expected === 'open') await page.locator('.chromatic-tug:not(.tug-outro)').waitFor({ state: 'attached' });
        await openRange(page);
        assert.equal(await page.locator('.chromatic-tug:modal').count(), expected === 'open' ? 1 : 0); assert.equal(await page.locator('.range-picker-dialog[open]').count(), expected === 'open' ? 0 : 1);
        await page.keyboard.press('Escape'); await startPractice(page); await page.keyboard.press('c');
        await page.getByRole('button', { name: 'Finish', exact: true }).click(); await page.locator(expected === 'open' ? '.tug-outro[open]' : '.practice-results:visible').first().waitFor();
        assert.equal(await page.locator('.tug-outro').count(), expected === 'open' ? 1 : 0); assert.deepEqual(errors, []); await page.close();
      }
    } finally { await browser.close(); }
  }
  console.log(`Chromatic Tug and its result screen are ${expected} at ${process.env.TUNO_URL ? site : 'this build'}, in both browsers.`);
} finally { await host?.close(); }
