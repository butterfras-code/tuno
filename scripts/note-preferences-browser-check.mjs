import assert from 'node:assert/strict';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { choosePreset } from './notes-setup-helpers.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';
import { mkdir } from 'node:fs/promises';

const host = await hostBuild();
const engine = process.env.TUNO_BROWSER ?? 'chromium';
const browser = await ({chromium, firefox})[engine].launch();
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const go = async (path = '') => {
    await page.goto(new URL('/notes/' + path, host.url).href);
    await page.locator('.start-split-main:visible').first().waitFor();
  };
  const button = name => page.getByRole('button', {name, exact:true});
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('tunotes:class-personal-range'))?.source.id);
  await go();
  await choosePreset(page, 'clarinet-bb-one-octave');
  assert.equal(await saved(), 'clarinet-bb-one-octave');
  await page.locator('.start-split-toggle:visible').click();
  await page.locator('.input-config-popover:popover-open [data-input-tile=solfege]').click();
  await page.keyboard.press('Escape');
  await choosePreset(page, 'alto-sax-starter');
  await go();
  await mkdir(`dist/validation/preferences-${engine}`, {recursive:true});
  for (const {id, viewport} of viewportProfiles) {
    await page.setViewportSize(viewport);
    await button('Continue').waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), id);
    await page.screenshot({path:`dist/validation/preferences-${engine}/` + id + '.png'});
    await button('Change notes').click();
    await page.getByRole('button',{name:/^Use .*Clarinet/}).waitFor();
    await page.screenshot({path:`dist/validation/preferences-${engine}/` + id + '-picker.png'});
    await page.keyboard.press('Escape');
  }
  await button('Continue').click();
  await page.locator('.practice-play:visible').waitFor();
  await go();
  await button('Change notes').click();
  await page.getByRole('button',{name:/^Use .*Clarinet/}).click();
  assert.equal(await saved(), 'clarinet-bb-one-octave');
  for (const game of ['memory', 'yard-guard']) {
    await go('?game=' + game);
    assert.match(await page.locator('body').innerText(), /Clarinet/);
    await page.locator('.start-split-toggle:visible').click();
    assert.equal(await page.locator('.input-config-popover:popover-open [data-input-tile=solfege]').getAttribute('aria-pressed'), 'true');
  }
  await go();
  await button('Continue').click();
  await page.locator('.practice-play:visible').waitFor();
  await go();
  await button('Change notes').click();
  await button('Forget my note choices').click();
  await button('Forget choices').click();
  await button('Start Practice').waitFor();
  assert.equal(await saved(), undefined);
  assert.equal(await page.evaluate(() => localStorage.getItem('tunotes:input-method')), null);
  assert.deepEqual(errors, []);
  console.log('Note preferences passed across ' + viewportProfiles.length + ' viewports.');
} finally { await browser.close(); await host.close(); }
