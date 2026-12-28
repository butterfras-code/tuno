import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
const engine = process.env.TUNO_BROWSER || 'chromium';
const host = await hostBuild(), browser = await ({ chromium, firefox })[engine].launch();
const output = `dist/validation/rhythm-patterns-${engine}`;
await mkdir(output, { recursive: true });
const results = [];
try {
  for (const width of [320, 580, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, serviceWorkers: 'block' });
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(new URL('/rhythm/?testing=1', host.url).href);
    // /rhythm is the integrated app; exercise controls belong to its shared activity.
    await page.getByRole('button', { name: 'Choose rhythms', exact: true }).click();
    const dialog = page.locator('#custom-exercise');
    await dialog.waitFor({ state: 'visible' });
    await dialog.getByRole('tab', { name: 'Uno’s Choice', exact: true }).click();
    assert.equal(await dialog.locator('.rhythm-preset-card').count(), 5);
    await dialog.getByRole('button', { name: 'Customize Uno1', exact: true }).click();
    assert.deepEqual(await dialog.locator('[data-ingredient]:checked').evaluateAll(nodes => nodes.map(n => n.dataset.ingredient).sort()), ['half','quarter','quarter-rest']);
    await dialog.getByRole('tab', { name: 'Uno’s Choice', exact: true }).click();
    await dialog.getByRole('button', { name: 'Customize Uno4', exact: true }).click();
    const patterns = dialog.locator('[data-sixteenth-pattern]');
    assert.equal(await patterns.count(), 5);
    assert.equal(await dialog.locator('[data-value="16th"] .ingredient-row:first-child .rhythm-pattern-preview').count(), 5);
    assert.equal(await dialog.locator('[data-value="16th"]').evaluate(row => row.scrollWidth <= row.clientWidth + 1), true);
    assert.equal(await dialog.locator('[data-ingredient="sixteenth"]').count(), 0);
    const identity = await page.locator('.passage').getAttribute('data-exercise-id');
    for (const pattern of await patterns.all()) await pattern.uncheck();
    await dialog.locator('[data-sixteenth-pattern="16-8-16"]').check();
    const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('tuno.rhythm-walk.preferences.v1')).generation);
    await page.getByRole('button', { name: 'Use these rhythms', exact: true }).click();
    await page.getByRole('button', { name: 'Start practice', exact: true }).click();
    assert.deepEqual((await read()).sixteenthPatterns, ['16-8-16']);
    assert.equal((await read()).teachingPreset.customized, true);
    assert.notEqual(await page.locator('.passage').getAttribute('data-exercise-id'), identity, 'custom settings immediately replace the exercise');
    await page.getByRole('button', { name: 'Choose rhythms', exact: true }).click();
    assert.equal(await dialog.evaluate(d => d.scrollWidth <= d.clientWidth + 1), true);
    await reviewScreenshot(page, { path: `${output}/${width}.png`, fullPage: true });
    await page.reload();
    assert.deepEqual((await read()).sixteenthPatterns, ['16-8-16']);
    await page.getByRole('button', { name: 'Choose rhythms', exact: true }).click();
    assert.equal(await page.locator('[data-sixteenth-pattern]:checked').count(), 1);
    assert.equal(await page.locator('[data-sixteenth-pattern="16-8-16"]').isChecked(), true);
    await dialog.getByRole('tab', { name: 'Uno’s Choice', exact: true }).click();
    await dialog.getByRole('button', { name: 'Customize Uno1', exact: true }).click();
    await page.locator('#custom-exercise [name="exercise-length"][value="1"]').check();
    await page.getByRole('button', { name: 'Use these rhythms', exact: true }).click();
    await page.getByRole('button', { name: 'Start practice', exact: true }).click();
    const events = await page.locator('.passage g[data-event]').evaluateAll(nodes => nodes.map(n => [n.dataset.value, n.dataset.kind]));
    assert.deepEqual(events, Array.from({ length: 4 }, () => ['quarter', 'note']));
    assert.deepEqual(errors, []);
    results.push({ width, passed: true });
    await page.close();
  }
  await writeFile(`${output}/report.json`, JSON.stringify(results, null, 2));
  console.log(results);
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally { await browser.close(); await host.close(); }
