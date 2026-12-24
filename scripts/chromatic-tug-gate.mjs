// Run against an ordinary hosted build, or pass --local with dev:official running.
import assert from 'node:assert/strict';
import { chromium } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { notesMode, openCustom, useRange } from './notes-setup-helpers.mjs';

const local = process.argv.includes('--local');
const host = local ? undefined : await hostBuild();
const browser = await chromium.launch();
try {
  for (const query of local ? [''] : ['', '?tug']) {
    const page = await browser.newPage();
    page.setDefaultTimeout(5000);
    await page.goto(new URL('/notes/' + query, host?.url ?? 'http://127.0.0.1:5173').href);
    await notesMode(page, 'Practice');
    await openCustom(page);
    await useRange(page);
    await page.waitForFunction(() => localStorage.getItem('tunotes:class-personal-range'));
    assert.equal(await page.locator('.chromatic-tug').count(), 0);
    const range = await page.evaluate(() => JSON.parse(localStorage.getItem('tunotes:class-personal-range')));
    assert.ok(range.source && !('collection' in range.source));
    console.log(local ? 'Local' : 'Hosted', '/notes/' + query, 'classic Custom applied without a collection');
    await page.close();
  }
} finally {
  await browser.close();
  await host?.close();
}
