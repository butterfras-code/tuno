import { openRange } from './notes-setup-helpers.mjs';
import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { viewportProfiles } from './viewport-profiles.mjs';
import { bandInstruments } from '../src/apps/tunotes/domain/presets.ts';

export async function checkMalletPicker(browser, url, theme) {
  const page = await browser.newPage({ reducedMotion:'reduce' });
  page.setDefaultTimeout(5000);
  try {
    await page.goto(new URL('/notes/?theme=' + theme, url).href);
    const button = name => page.getByRole('button',{name,exact:true});
    await openRange(page);
    await button('Band instruments').click();
    await page.mouse.move(0,0);
    assert.equal(await page.locator('html').getAttribute('data-theme'), theme);
    const tiles = page.locator('.range-picker-instruments:visible button');
    assert.deepEqual(await tiles.allTextContents(), bandInstruments.map(i => i.name));
    const mallets = button('Mallet Percussion');
    await page.evaluate(() => document.fonts.ready);
    for (const {id,viewport} of viewportProfiles) {
      await page.setViewportSize(viewport);
      await mallets.scrollIntoViewIfNeeded();
      assert.ok(await mallets.evaluate(tile => {
        const label = tile.lastElementChild.getBoundingClientRect();
        const box = tile.getBoundingClientRect();
        return label.left >= box.left && label.right <= box.right && label.bottom <= box.bottom &&
          tile.scrollWidth <= tile.clientWidth && getComputedStyle(tile.firstElementChild).maskImage !== 'none';
      }), id);
      await reviewScreenshot(page, {path:'screenshots/mallet/' + browser.browserType().name() + '-' + theme + '-' + id + '.png'});
    }
    await mallets.click();
    await page.getByRole('heading',{name:'Mallet Percussion presets'}).waitFor();
    assert.deepEqual(await page.locator('.range-picker-dialog[open] [data-preset-id]').evaluateAll(
      tiles => tiles.map(tile => tile.dataset.presetId)), [
      'keyboards-starter','keyboards-one-octave','keyboards-one-and-half-octaves','keyboards-two-octaves',
    ]);
  } catch (error) {
    await captureFailure(browser, error);
    throw error;
  } finally { await page.close(); }
}
