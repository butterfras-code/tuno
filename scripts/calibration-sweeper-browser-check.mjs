import { pastDig } from './rhythm-browser-controls.mjs';
import assert from 'node:assert/strict';
import { THEMES } from '../src/shared/theme/registry.ts';
import { generateYard, yards } from '../src/apps/tunotes/engine/yard-sweeper.ts';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';
import { captureFailure } from './verification-screenshots.mjs';
import { comparePixels } from './controls/pixels.mjs';

const browser = await (process.env.TUNO_BROWSER === 'firefox' ? firefox : chromium).launch();
const host = await hostBuild();

function contrast(a, b) {
  const luminance = rgb => rgb.reduce((total, byte, i) => {
    const c = byte / 255;
    return total + [0.2126, 0.7152, 0.0722][i] * (c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
  }, 0);
  const [low, high] = [a, b].map(luminance).sort((x, y) => x - y);
  return (high + .05) / (low + .05);
}

async function checkDialog(dialog) {
  const pairs = await dialog.evaluate(root => {
    // Resolve transparent ancestors and color-mix() on the actual dialog surface.
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    function paint(...colors) {
      ctx.clearRect(0, 0, 1, 1);
      for (const color of colors) {
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, 1, 1);
      }
      const [r, g, b, alpha] = ctx.getImageData(0, 0, 1, 1).data;
      if (alpha !== 255) throw Error('Expected an opaque dialog');
      return [r, g, b];
    }
    const results = [];
    for (const node of root.querySelectorAll('h2, p, .field-label, button, select, input')) {
      if (!node.getClientRects().length) continue;
      const layers = [];
      for (let el = node; el !== root.parentElement; el = el.parentElement) {
        const style = getComputedStyle(el);
        if (el !== node && style.opacity !== '1') throw Error('Unexpected dimming of ' + node.outerHTML);
        layers.unshift(style.backgroundColor);
      }
      const s = getComputedStyle(node);
      const label = node.textContent || node.type;
      const surface = paint(...layers.slice(0, -1));
      // Element opacity composites the entire control over its parent.
      const composite = rgb => rgb.map((value, i) => Math.round(value * s.opacity + surface[i] * (1 - s.opacity)));
      const fill = composite(paint(...layers));
      if (!node.matches('input')) results.push([label, composite(paint(...layers, s.color)), fill, 4.5]);
      if (node.matches('button, select')) {
        const edge = composite(paint(...layers, s.borderTopColor));
        results.push([label + ' border', edge, surface, 3], [label + ' inner edge', edge, fill, 3]);
      }
      if (node.matches(':focus-visible')) {
        if (s.outlineStyle === 'none') throw Error('Missing focus on ' + label);
        results.push([label + ' focus', paint(...layers.slice(0, -1), s.outlineColor), surface, 3]);
      }
    }
    return results;
  });
  for (const [name, fg, bg, minimum] of pairs) {
    assert(contrast(fg, bg) >= minimum, name + ' contrast ' + contrast(fg, bg));
  }
}

async function calibration(page, url) {
  await page.goto(url);
  await page.getByRole('button', { name: 'Perform', exact: true }).click();
  const trigger = page.getByRole('button', { name: 'Calibrate', exact: true });
  const dialog = page.locator('.timing-dialog[open]');
  // Focus returns before the queued close handler cancels calibration. Let that
  // handler finish before reopening the dialog for the next independent case.
  async function dismiss(key) {
    await dialog.evaluate(el => {
      window.timingDialogClosed = false;
      el.addEventListener('close', () => { window.timingDialogClosed = true; }, { once: true });
    });
    await page.keyboard.press(key);
    await page.waitForFunction(() => window.timingDialogClosed);
    assert(await trigger.evaluate(el => el === document.activeElement));
  }
  await trigger.press('Enter');
  await dialog.waitFor();
  await page.evaluate(() => document.fonts.ready);
  const close = dialog.getByRole('button', { name: 'Close timing setup' });
  const start = dialog.getByRole('button', { name: 'Tap-along calibration' });
  const reset = dialog.getByRole('button', { name: 'Reset timing' });
  const checkbox = dialog.getByRole('checkbox');
  assert(await reset.isDisabled());
  for (const target of [checkbox, dialog.locator('select'), start, close]) {
    assert(await target.evaluate(el => el.matches(':focus-visible')), 'Expected keyboard focus on ' + target);
    await checkDialog(dialog);
    if (target !== close) await page.keyboard.press('Tab');
  }
  await dismiss('Enter');
  await trigger.press('Enter');
  await dialog.locator('select').selectOption('keyboard');
  await start.press('Enter');
  const pad = dialog.locator('.pad');
  await pad.waitFor();
  await page.keyboard.down('Space');
  assert.equal(await pad.getAttribute('aria-pressed'), 'true');
  await checkDialog(dialog);
  await page.keyboard.up('Space');
  await dismiss('Escape');
  await trigger.press('Enter');
  for (const id of ['phone-landscape', 'narrow']) {
    await page.setViewportSize(viewportProfiles.find(p => p.id === id).viewport);
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    await dialog.locator('input').focus();
    await close.focus();
    assert(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1 &&
      el.getBoundingClientRect().height <= innerHeight && el.lastElementChild.getBoundingClientRect().bottom <= innerHeight));
  }
  await dismiss('Escape');
  await trigger.tap();
  await checkbox.tap();
  assert(!await checkbox.isChecked());
  await dialog.locator('select').selectOption('pointer');
  await start.tap();
  await pad.waitFor();
  assert(await start.isDisabled() && await checkbox.isDisabled());
  await checkDialog(dialog);
  await pad.tap();
  await dialog.getByText('Cancel calibration').tap();
  await dialog.getByText(/Calibration cancelled/).waitFor();
  await checkDialog(dialog);
  await close.tap();

  // Exercise a saved result and audio failure without waiting for a full tapping run.
  await page.evaluate(() => sessionStorage.setItem('tuno.rhythm-walk.timing.v1', JSON.stringify({
    version: 1, input: 'keyboard', method: 'tap', seconds: .1, samples: 12, spread: .02,
  })));
  await page.reload();
  await page.getByRole('button', { name: 'Perform', exact: true }).click();
  await trigger.press('Enter');
  await dialog.getByText(/100 ms for keyboard/).waitFor();
  await reset.focus();
  await checkDialog(dialog);
  await reset.press('Enter');
  assert(await reset.isDisabled());
  await page.evaluate(() => { AudioContext.prototype.resume = async () => { throw Error('Unavailable'); }; });
  await start.press('Enter');
  await dialog.getByText(/Audio could not start/).waitFor();
  await checkDialog(dialog);
  await close.tap();
}

// Sample both bands in the painted tile, including theme overrides and inset shadows.
async function checkRing(cell, state) {
  assert.equal(await cell.getAttribute('data-state'), state);
  assert(await cell.evaluate(el => el.matches(':focus-visible')));
  const png = await cell.screenshot();
  const sides = await cell.evaluate(async (el, data) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + data;
    await img.decode();
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    const pixel = (x, y) => [...ctx.getImageData(x, y, 1, 1).data].slice(0, 3);
    const x = Math.floor(img.width / 2), y = Math.floor(img.height / 2);
    return [i => pixel(i, y), i => pixel(img.width - 1 - i, y),
      i => pixel(x, i), i => pixel(x, img.height - 1 - i)].map(side => [side(1), side(3)]);
  }, png.toString('base64'));
  for (const side of sides) {
    assert(contrast(...side) >= 3, state + ' focus ' + JSON.stringify(side));
  }
}

async function sweeper(page, url) {
  await page.goto(url);
  await page.evaluate(() => { Math.random = () => 0.42; });
  const cell = i => page.locator('.sweeper-cell[data-index="' + i + '"]');
  for (const [size, { width }] of Object.entries(yards)) {
    await page.getByLabel('Board size').selectOption(size);
    await cell(1).press('ArrowLeft');
    await checkRing(cell(0), 'covered');
    if (size === 'Small') {
      // Press the keyboard target, then release outside so the board stays covered.
      await cell(0).hover();
      const focused = await cell(0).screenshot();
      await page.mouse.down();
      assert(await cell(0).evaluate(el => el.matches(':active')));
      const { changed } = await comparePixels(page, focused, await cell(0).screenshot());
      assert(changed > 0, 'Press should remain visible over keyboard focus');
      await page.mouse.move(0, 0);
      await page.mouse.up();
    }
    await page.keyboard.press('ArrowRight');
    await checkRing(cell(1), 'covered');
    await page.keyboard.press('f');
    await checkRing(cell(1), 'marked');
    await page.keyboard.press('f');
    await cell(width - 2).press('ArrowRight');
    await checkRing(cell(width - 1), 'covered');
    await cell(width ** 2 - width + 1).press('ArrowLeft');
    await checkRing(cell(width ** 2 - width), 'covered');
    await cell(width ** 2 - 2).press('ArrowRight');
    await checkRing(cell(width ** 2 - 1), 'covered');
    await cell(0).press('Enter');
    await checkRing(cell(0), 'cleared');
    const clue = page.locator('.sweeper-cell:has(.sweeper-note)').first();
    await clue.focus();
    await checkRing(clue, 'cleared');
    const hazard = cell(generateYard(size, 'Easy', 0, () => 0.42).indexOf(-1));
    await hazard.press('Enter');
    await checkRing(hazard, 'hazard');
  }
}

try {
  for (const { id } of THEMES) {
    const page = await browser.newPage({ viewport: { width: 1366, height: 650 }, hasTouch: true, reducedMotion: 'reduce' });
    await pastDig(page);
    page.setDefaultTimeout(6000);
    await calibration(page, new URL('/rhythm/?theme=' + id, host.url).href);
    await page.setViewportSize({ width: 390, height: 844 });
    await sweeper(page, new URL('/notes/?game=yard-sweeper&theme=' + id, host.url).href);
    await page.close();
    console.log(id, 'calibration and Yard Sweeper contrast passed');
  }
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally {
  await browser.close();
  await host.close();
}
