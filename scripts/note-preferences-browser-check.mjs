import { openRange, applyDraft, choosePreset } from './notes-setup-helpers.mjs';
import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import { checkCustomIdentity, checkProfileChoices } from './note-preference-scenarios.mjs';
import assert from 'node:assert/strict';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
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
    await reviewScreenshot(page, {path:`dist/validation/preferences-${engine}/` + id + '.png'});
    await openRange(page);
    await page.getByRole('button',{name:/^Use .*Clarinet/}).waitFor();
    await reviewScreenshot(page, {path:`dist/validation/preferences-${engine}/` + id + '-picker.png'});
    await page.keyboard.press('Escape');
  }
  await button('Continue').click();
  await page.locator('.practice-play:visible').waitFor();
  await go();
  await openRange(page);
  await page.getByRole('button',{name:/^Use .*Clarinet/}).click(); await applyDraft(page);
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
  await openRange(page);
  await button('Forget my note choices').click();
  await Promise.all([page.waitForEvent('load'), button('Forget choices').click()]);
  await button('Start Practice').waitFor();
  assert.equal(await saved(), undefined);
  assert.equal(await page.evaluate(() => localStorage.getItem('tunotes:input-method')), null);

  // A returning student can have both an old picker hint and a serialized catalog title.
  await choosePreset(page, 'keyboards-one-octave');
  assert.equal(await saved(), 'keyboards-one-octave');
  await page.evaluate(() => {
    const key = 'tunotes:class-personal-range';
    const range = JSON.parse(localStorage.getItem(key));
    range.source.instrument = 'Xylophone';
    range.source.name = 'Keyboards — 1 octave';
    localStorage.setItem(key, JSON.stringify(range));
    localStorage.setItem('tunotes:input-instrument', 'Xylophone');
  });
  await go();
  const malletTitle = 'Mallet Percussion — 1 octave';
  await page.getByText(malletTitle, {exact:true}).filter({visible:true}).waitFor();
  await button('Continue').click();
  await page.locator('.practice-play:visible').waitFor();
  for (const game of ['memory', 'yard-guard']) {
    await go('?game=' + game);
    assert.ok((await page.locator('body').innerText()).includes(malletTitle), game);
    assert.equal(await saved(), 'keyboards-one-octave');
  }
  await go();
  await choosePreset(page, 'flute-starter');
  await go();
  await openRange(page);
  await button('Use ' + malletTitle).click(); await applyDraft(page);
  const restored = await page.evaluate(() => JSON.parse(localStorage.getItem('tunotes:class-personal-range')).source);
  assert.equal(restored.id, 'keyboards-one-octave');
  assert.equal(restored.instrument, 'keyboards');
  assert.equal(restored.name, malletTitle);
  assert.deepEqual(restored.range, ['C4','C5']);
  for (const check of [checkProfileChoices, checkCustomIdentity]) {
    const student = await browser.newPage();
    student.setDefaultTimeout(6000);
    student.on('pageerror', error => errors.push(error.message));
    await student.goto(new URL('/notes/', host.url).href);
    await check(student);
    await student.close();
  }
  assert.deepEqual(errors, []);
  console.log('Note preferences passed across ' + viewportProfiles.length + ' viewports.');
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally { await browser.close(); await host.close(); }
