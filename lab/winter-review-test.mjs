import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';

const dir = process.argv[2] ?? 'lab/results';
const browser = await chromium.launch(),
  page = await browser.newPage({ viewport: { width: 1366, height: 830 } });
const errors = [];
page.on('pageerror', (e) => {
  errors.push(e.message);
  console.log(e.message);
});
page.on('request', (r) => {
  if (!r.url().startsWith('file:')) errors.push(r.url());
});
page.setDefaultTimeout(3000);
try {
  await page.goto(pathToFileURL(join(dir, 'Compare.html')).href);
  for (const id of [0, 1, 2, 3, 4, 5]) {
    await page.locator('#tabs button').nth(id).click();
    if (id === 1) {
      await page.selectOption('#format', 'Hybrid');
      await page.locator('#window').fill('68');
      assert.match(await page.innerText('#now'), /Survive|Showdown/);
      await page.selectOption('#metric', '1');
    }
    if (id === 2) {
      for (const v of ['Relay', 'Survival', 'Hybrid']) {
        await page.selectOption('#format', v);
        await page.selectOption('#seed', '2');
        await page.locator('main button:enabled').first().click();
        assert.ok((await page.locator('#log tbody tr').count()) > 1);
      }
    }
    if (id === 3) await page.selectOption('#segment', 'weak');
    assert.ok((await page.locator('main table').count()) > 0);
    await page.screenshot({ path: join(dir, 'screens', 'offline-' + id + '.png') });
    console.log('Offline view', id, 'passed');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
