// The Time signature row on a selected level: keyboard, layout, contrast, saved and shared choices. Rhythm Craft and worksheets stay without it.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import { primaryViewports } from './viewport-profiles.mjs';
import { THEMES } from '../src/shared/theme/registry.ts';

const engine = process.env.TUNO_BROWSER || 'chromium';
const out = `dist/validation/time-signature-${engine}`; mkdirSync(out, { recursive: true });
const host = await hostBuild(), browser = await ({ chromium, firefox })[engine].launch();
const at = path => new URL(path, host.url).href;
const levels = { 'Uno’s Choice': { Uno1: '2/4 3/4 4/4*', Uno2: '2/4 3/4 4/4* 6/8', Uno3: 'any* 2/4 3/4 4/4 6/8', Uno4: 'any* 2/4 3/4 4/4 6/8', Uno5: 'any* 2/4 3/4 4/4 6/8' }, 'UIL Sight Reading': { 'UIL I': '', 'UIL II': '', 'UIL III': 'any* 2/4 3/4 4/4', 'UIL IV': 'any* 2/4 3/4 4/4' } };

async function contrasts(page) {
  return page.evaluate(() => {
    const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const luminance = color => {
      context.fillStyle = color; context.fillRect(0, 0, 1, 1);
      const [r, g, b] = [...context.getImageData(0, 0, 1, 1).data].map(v => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const behind = node => { for (; node; node = node.parentElement) { const fill = getComputedStyle(node).backgroundColor; if (!/, 0\)$|transparent/.test(fill)) return fill; } };
    return ['legend', '.level-meter-any', '[role=status]', '.time-signature-preview'].map(part => {
      const node = document.querySelector('.level-meter ' + part), a = luminance(getComputedStyle(node).color), b = luminance(behind(node));
      return [part, (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)];
    });
  });
}
try {
  for (const { id, viewport } of [...primaryViewports, { id: 'small', viewport: { width: 320, height: 568 } }]) {
    const page = await browser.newPage({ viewport, serviceWorkers: 'block', reducedMotion: 'reduce' }); page.setDefaultTimeout(10_000);
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await page.goto(at('/rhythm/?testing=1'));
    const dialog = page.getByRole('dialog', { name: 'Choose rhythms', exact: true }), row = dialog.locator('.level-meter'), card = dialog.locator('.rhythm-preset-card.is-selected');
    const press = (name, from = page) => from.getByRole('button', { name, exact: true }).click();
    const open = () => press('Choose rhythms'), use = async () => { await press('Use these rhythms', dialog); await press('Start practice'); };
    const state = () => row.locator('input').evaluateAll(nodes => nodes.map(n => n.value + (n.checked ? '*' : '') + (n.disabled ? '-' : '')).join(' '));
    const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('tuno.rhythm-walk.preferences.v1')).generation);
    await open();
    for (const [tab, names] of Object.entries(levels)) {
      await dialog.getByRole('tab', { name: tab, exact: true }).click();
      for (const [name, expected] of Object.entries(names)) {
        await press(name, dialog); assert.equal(await state(), expected, name);
        if (!expected) { assert.equal(await row.count(), 0); continue; }
        // Whichever is chosen, neither the card nor anything under it moves.
        const box = () => card.evaluate(node => { const r = node.getBoundingClientRect(); return [r.top + node.closest('dialog').scrollTop, r.height].map(Math.round); });
        await row.scrollIntoViewIfNeeded(); const before = await box();
        for (const input of await row.locator('input').all()) { await input.check(); assert.deepEqual(await box(), before, `${id} ${name} ${await input.inputValue()}`); }
        assert.equal(await dialog.evaluate(d => d.scrollWidth <= d.clientWidth + 1), true);
        assert.ok((await row.locator('.segmented-option').evaluateAll(nodes => nodes.map(n => { const r = n.getBoundingClientRect(); return Math.min(r.width, r.height); }))).every(size => size >= 44), `${id} ${name} targets`);
        assert.deepEqual(await row.locator('[role=status]').evaluate(n => [n.scrollWidth <= n.clientWidth, n.getBoundingClientRect().bottom <= n.closest('.rhythm-preset-card').getBoundingClientRect().bottom]), [true, true]);
      }
    }
    // Keyboard only, from the level's button to 3/4 and on to practice.
    await dialog.getByRole('tab', { name: 'UIL Sight Reading', exact: true }).click();
    await dialog.getByRole('button', { name: 'UIL III', exact: true }).focus(); await page.keyboard.press('Enter');
    await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); assert.equal(await page.evaluate(() => document.activeElement.value), 'any');
    const focused = async value => { assert.equal(await page.evaluate(() => document.activeElement.value), value, 'focus follows the arrow keys'); assert.match(await state(), new RegExp(value.replace('/', '\\/') + '\\*')); };
    await page.keyboard.press('ArrowRight'); await focused('2/4'); await page.keyboard.press('ArrowRight'); await focused('3/4');
    assert.notEqual(await row.locator('.segmented-option:has(:focus-visible)').evaluate(n => getComputedStyle(n).outlineStyle), 'none');
    assert.equal(await row.getByRole('status').textContent(), 'Every exercise is in 3/4. Faded symbols won’t appear in 2 measures of 3/4.');
    assert.equal(await dialog.getByRole('group', { name: 'Time signature' }).count(), 1);
    assert.deepEqual(await card.locator('.is-unused').evaluateAll(nodes => nodes.map(n => n.dataset.symbol)), ['QR', 'W']);
    assert.ok(await card.locator('.is-unused').evaluateAll(nodes => nodes.every(n => Number(getComputedStyle(n).opacity) < .5)));
    for (const { id: theme } of THEMES) {
      await page.evaluate(theme => { document.documentElement.dataset.theme = theme; }, theme);
      for (const [part, ratio] of await contrasts(page)) assert.ok(ratio >= 4.5, `${id} ${theme} ${part}: ${ratio.toFixed(2)}:1`);
      await row.scrollIntoViewIfNeeded(); await reviewScreenshot(page, { path: `${out}/${id}-${theme}.png` });
    }
    await use();
    const trigger = page.locator('.rhythm-preset-trigger');
    assert.equal(await trigger.locator('.config-detail').textContent(), 'UIL III · 3/4 · 2 bars');
    assert.equal(await trigger.getAttribute('data-compact'), 'UIL III · 3/4');
    assert.match(await page.locator('.exercise-summary').textContent(), /^Current exercise: UIL III · 3\/4 · general · figure practice · 2 measures · 3\/4\.$/);
    assert.ok(await trigger.evaluate(n => n.scrollWidth <= n.clientWidth + 1));
    const kept = await saved(); assert.deepEqual(kept.meters, ['3/4']); assert.equal(kept.teachingPreset.customized, false); assert.deepEqual(kept.figureProfile, { version: 1, level: 3, scope: 'general' });
    for (let n = 0; n < 6; n++) { await press('Next Exercise'); assert.match(await page.locator('.exercise-summary').textContent(), /· 3\/4\.$/); }
    await page.reload(); assert.deepEqual(await saved(), kept);
    await open(); assert.equal(await state(), 'any 2/4 3/4* 4/4');
    // The pencil and Custom are views. Any is the level as it came.
    await press('Customize UIL III', dialog); assert.match(await dialog.locator('.rhythm-preset-panel > .setting-hint').textContent(), /^UIL III · 3\/4\. /);
    await use(); assert.deepEqual(await saved(), kept);
    // The share preview and the recipient's notice name it. The recipient's own settings stay.
    await page.getByRole('button', { name: /^Share/ }).first().click();
    const share = page.locator('.activity-share-dialog'); await share.getByText('UIL III · 3/4 · general').waitFor(); const field = share.getByLabel('Activity link');
    await page.waitForFunction(() => document.querySelector('.activity-share-dialog textarea').value); const link = await field.inputValue();
    const guest = await (await browser.newContext({ viewport, serviceWorkers: 'block' })).newPage(); await guest.goto(at(new URL(link).pathname + new URL(link).search + new URL(link).hash));
    assert.match(await guest.locator('.shared-activity-notice').textContent(), /UIL III · 3\/4/);
    for (let n = 0; n < 4; n++) { await guest.getByRole('button', { name: 'Next Exercise', exact: true }).click(); assert.match(await guest.locator('.exercise-summary').textContent(), /UIL III · 3\/4 .*· 3\/4\.$/); }
    assert.equal(await guest.evaluate(() => JSON.parse(localStorage.getItem('tuno.rhythm-walk.preferences.v1') ?? '{}').generation?.teachingPreset?.id), undefined);
    await guest.context().close(); await share.getByRole('button', { name: 'Close' }).click();
    // A length that cannot be filled: off, with the reason, and never swapped for something else.
    await open(); await dialog.getByRole('tab', { name: 'Uno’s Choice', exact: true }).click(); await press('Uno1', dialog);
    await dialog.getByRole('tab', { name: 'Custom', exact: true }).click(); await dialog.locator('[name="exercise-length"][value="1"]').check();
    await dialog.getByRole('tab', { name: 'Uno’s Choice', exact: true }).click(); assert.equal(await state(), '2/4- 3/4- 4/4*');
    assert.equal(await row.getByRole('status').textContent(), 'Every exercise is in 4/4. 2/4 and 3/4 need at least 2 measures.');
    await row.scrollIntoViewIfNeeded(); await reviewScreenshot(page, { path: `${out}/${id}-one-measure.png` });
    await page.keyboard.press('Escape'); assert.deepEqual(await saved(), kept, 'Cancel keeps the saved level');
    if (id === 'phone' || id === 'chromebook') {
      await page.goto(at('/resources/worksheets/'));
      // The worksheet check covers how the page gets here. This asks only what the dialog offers.
      await page.locator('#rhythm button').first().evaluate(button => button.click()); await dialog.getByRole('button', { name: 'Uno3', exact: true }).click(); assert.equal(await row.count(), 0);
      assert.match(await dialog.locator('[data-preset-id="uno-3"] .rhythm-preset-meta').textContent(), /^4\/4 · 2\/4 · 3\/4/);
    }
    assert.deepEqual(errors, []); await page.close(); console.log(`Time signature row passed at ${id}`);
  }
} catch (error) { await captureFailure(browser, error); throw error; }
finally { await browser.close(); await host.close(); }
