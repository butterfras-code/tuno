import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import { names as brand } from './built-brand.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { primaryViewports, viewportProfiles } from './viewport-profiles.mjs';
import { generateYard } from '../src/apps/tunotes/engine/yard-sweeper.ts';

const engine = process.env.TUNO_BROWSER || 'chromium';
const browser = await ({ chromium, firefox })[engine].launch();
const host = await hostBuild();
const out = 'dist/validation/yard-sweeper-' + engine;
await mkdir(out, { recursive: true });
try {
  const context = await browser.newContext({ hasTouch: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(8000);
  await page.goto(new URL('/arcade/', host.url).href);
  await page.getByRole('link', { name: 'Play ' + brand.sweeper }).click();
  const first = page.getByRole('gridcell').first();
  const cell = i => page.locator('[data-index="' + i + '"]');
  const key = page.getByRole('button', { name: 'Rhythm Key' });
  const reset = page.getByRole('button', { name: 'New game' });
  const size = page.getByLabel('Board size', { exact: true });
  const level = page.getByLabel('Difficulty', { exact: true });
  const status = page.locator('.sweeper-heading [role=status]');
  const helpBtn = page.getByRole('button', { name: 'How to play' });
  const helpDialog = page.getByRole('dialog', { name: 'How to play' });
  assert.equal(await size.inputValue(), 'Small');
  assert.equal(await level.inputValue(), 'Easy');
  assert.equal(await key.getAttribute('aria-expanded'), 'false');
  assert.equal(await helpDialog.count(), 0);
  // Repeatable layouts keep a rare first-click win from skipping active-play checks.
  await page.evaluate(() => {
    let seed = 19;
    Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  });

  for (const profile of viewportProfiles) {
    await page.setViewportSize(profile.viewport);
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => window.scrollTo(0, 0));
    const scrollBox = page.locator('.sweeper-scroll');
    assert.ok(
      await scrollBox.evaluate(e => e.scrollWidth <= e.clientWidth + 1 && e.scrollHeight <= e.clientHeight + 1),
      profile.id + ': Small board should fit without scrolling'
    );
    const gridBox = await page.locator('.sweeper-grid').boundingBox();
    assert.ok(
      gridBox && gridBox.y >= 0 && gridBox.y + gridBox.height <= profile.viewport.height + 1,
      profile.id + ': Small grid should fit above the fold'
    );
    const beforeHelp = await page.locator('.sweeper-play').boundingBox();
    await helpBtn.click();
    await helpDialog.waitFor();
    const dialogBox = await helpDialog.boundingBox();
    assert.ok(
      dialogBox && dialogBox.y >= 0 && dialogBox.y + dialogBox.height <= profile.viewport.height + 1,
      profile.id + ': How to play dialog should fit viewport'
    );
    assert.match(await helpDialog.textContent(), /Puppy Piles/);
    const afterHelp = await page.locator('.sweeper-play').boundingBox();
    assert.ok(
      beforeHelp && afterHelp &&
      Math.abs(afterHelp.y - beforeHelp.y) <= 0.5 &&
      Math.abs(afterHelp.x - beforeHelp.x) <= 0.5,
      profile.id + ': How to play dialog must not move play area'
    );
    if (profile.id === 'chromebook' || profile.id === 'phone') {
      await reviewScreenshot(page, { path: out + '/' + profile.id + '-help.png' });
    }
    await page.keyboard.press('Escape');
    await helpDialog.waitFor({ state: 'hidden' });
    await key.click();
    assert.deepEqual(await page.locator('.sweeper-key li').evaluateAll(items => items.map(item =>
      [item.querySelector('b').textContent, item.querySelectorAll('ellipse').length, item.querySelectorAll('circle').length, item.querySelectorAll('line').length, item.querySelectorAll('path').length])),
      [['1',1,0,1,0], ['2',1,0,1,0], ['3',1,1,1,0], ['4',1,0,0,0], ['6',1,1,0,0], ['7',1,2,0,0], ['8',1,0,0,1]]);
    assert.equal(await page.locator('.sweeper-key li svg').count(), 7);
    await reviewScreenshot(page, { path: out + '/' + profile.id + '-key.png' });
    await page.keyboard.press('Escape');
    await first.click({ button: 'right' });
    await first.click();
    assert.equal(await first.getAttribute('data-state'), 'marked');
    assert.equal(await page.locator('.sweeper-stats span').first().textContent(), 'Puppy Piles left 9');
    await first.press('f');
    await first.press('ArrowRight');
    await page.keyboard.press('Enter');
    assert.equal(await cell(1).getAttribute('data-state'), 'cleared');
    assert.equal(await page.locator('[role=gridcell][tabindex="0"]').count(), 1);
    await page.keyboard.press('Tab');
    assert.ok(await page.evaluate(() => !document.activeElement.closest('[role=grid]')));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), profile.id);
    await page.evaluate(() => window.scrollTo(0, 0));
    await reviewScreenshot(page, { path: out + '/' + profile.id + '-play.png' });
    await reset.click();
    const restart = page.getByRole('dialog', { name: 'Start a new game?' });
    await restart.getByRole('button', { name: 'Cancel' }).click();
    assert.equal(await cell(1).getAttribute('data-state'), 'cleared');
    await reset.click();
    await restart.getByRole('button', { name: 'Start new game' }).click();
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await size.selectOption('Large');
  await level.selectOption('Hard');
  await key.click();
  await page.reload();
  assert.equal(await size.inputValue(), 'Large');
  assert.equal(await level.inputValue(), 'Hard');
  assert.equal(await key.getAttribute('aria-expanded'), 'true');
  await key.click();
  await page.setViewportSize({ width: 768, height: 800 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(async () => {
    document.body.style.zoom = '2';
    await document.fonts.ready;
    // Let Firefox paint the resized viewport and apply its container queries.
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await page.waitForFunction(() => innerWidth === 768 && document.documentElement.scrollWidth <= innerWidth + 1,
    undefined, { timeout: 3000 }).catch(async error => {
    const dimensions = await page.evaluate(() => ({ viewport: innerWidth, content: document.documentElement.scrollWidth }));
    throw new Error('Zoomed page overflow: ' + JSON.stringify(dimensions), { cause: error });
  });
  await page.evaluate(() => { document.body.style.zoom = ''; });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.getByRole('gridcell').count(), 256);
  const scroll = page.locator('.sweeper-scroll');
  assert.ok(await scroll.evaluate(e => e.scrollWidth > e.clientWidth));
  await page.getByRole('button', { name: 'Mark', exact: true }).tap();
  await first.tap();
  assert.equal(await first.getAttribute('data-state'), 'marked');
  await first.press('Enter');
  assert.equal(await first.getAttribute('data-state'), 'marked');
  await first.press('f');
  await first.press('Space');
  assert.equal(await first.getAttribute('data-state'), 'cleared');
  const covered = page.locator('[data-state=covered]').first();
  const heldIndex = await covered.getAttribute('data-index');
  await covered.dispatchEvent('pointerdown', { pointerId: 2, pointerType: 'touch', isPrimary: true });
  await page.waitForFunction(i => document.querySelector('[data-index="' + i + '"]').dataset.state === 'marked', heldIndex);
  await cell(heldIndex).dispatchEvent('pointerup', { pointerId: 2, pointerType: 'touch' });
  await cell(heldIndex).dispatchEvent('click');
  assert.equal(await cell(heldIndex).getAttribute('data-state'), 'marked');
  await level.selectOption('Easy');
  const difficulty = page.getByRole('dialog', { name: 'Change difficulty?' });
  await difficulty.getByRole('button', { name: 'Change difficulty' }).waitFor();
  await page.keyboard.press('Escape');
  await difficulty.waitFor({ state: 'hidden' });
  assert.equal(await cell(heldIndex).getAttribute('data-state'), 'marked');
  assert.equal(await level.inputValue(), 'Hard');
  await size.selectOption('Small');
  await page.getByRole('dialog', { name: 'Change board size?' }).getByRole('button', { name: 'Change size' }).click();
  await level.selectOption('Easy');

  // Control only the source of randomness. Exercise actual click, win and loss paths.
  await page.evaluate(() => { Math.random = () => 0.42; });
  const board = generateYard('Small', 'Easy', 0, () => 0.42);
  await first.tap();
  await page.waitForFunction(() => document.querySelector('[role=timer]').textContent !== 'Time 0:00');
  await cell(board.indexOf(-1)).tap();
  assert.match(await status.textContent(), /Watch your step/);
  for (const profile of primaryViewports) {
    await page.setViewportSize(profile.viewport);
    await page.evaluate(() => scrollTo(0, 0));
    await reviewScreenshot(page, { path: out + '/' + profile.id + '-lost.png' });
  }
  const frozen = await page.getByRole('timer').textContent();
  await page.waitForTimeout(1100);
  assert.equal(await page.getByRole('timer').textContent(), frozen);
  await page.getByRole('button', { name: 'Try another yard' }).click();
  for (const [i, value] of board.entries()) {
    if (value >= 0 && await cell(i).getAttribute('data-state') === 'covered') await cell(i).click();
  }
  assert.match(await status.textContent(), /All clear/);
  for (const profile of primaryViewports) {
    await page.setViewportSize(profile.viewport);
    await page.evaluate(() => scrollTo(0, 0));
    await reviewScreenshot(page, { path: out + '/' + profile.id + '-won.png' });
  }
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await context.setOffline(true);
  await page.reload();
  await first.click();
  assert.equal(await first.getAttribute('data-state'), 'cleared');
  await page.getByRole('link', { name: 'Back to ' + brand.arcade }).click();
  await page.getByRole('dialog', { name: 'Leave this game?' }).getByRole('button', { name: 'Leave game' }).click();
  await page.getByRole('link', { name: 'Play ' + brand.sweeper }).waitFor();
  assert.deepEqual(errors, []);
  console.log(engine + ': Yard Sweeper passed across ' + viewportProfiles.length + ' viewport profiles, including offline play.');
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally {
  await browser.close();
  await host.close();
}
