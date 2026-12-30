import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import { names as brand } from './built-brand.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';

// Every note value keeps one color, the full tile shows it, and the ink on it stays readable.
const readTiles = nodes => nodes.map(node => {
  const channels = color => color.match(/[\d.]+/g).slice(0, 3).map(Number);
  const luminance = color => channels(color).map(v => v / 255)
    .map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const style = getComputedStyle(node);
  const [light, dark] = [luminance(style.backgroundColor), luminance(style.color)].sort((a, b) => b - a);
  return {
    color: style.backgroundColor, luminance: luminance(style.backgroundColor), contrast: (light + 0.05) / (dark + 0.05),
    paper: getComputedStyle(node.querySelector('svg')).backgroundColor, value: node.querySelector('.dw-value').textContent,
  };
});
const values = ['1/32', '1/16', '1/8', '1/4', '1/2', '1', '2'];
let palette;

const engine = process.env.TUNO_BROWSER || 'chromium';
const browser = await ({ chromium, firefox })[engine].launch();
const host = await hostBuild();
const out = 'dist/validation/double-whole-' + engine;
await mkdir(out, { recursive: true });
try {
  for (const { id, viewport, hasTouch } of viewportProfiles) {
    const page = await browser.newPage({ viewport, hasTouch, reducedMotion: id === 'narrow' ? 'reduce' : 'no-preference' });
    try {
      await page.addInitScript(theme => {
        Math.random = () => 0;
        localStorage.setItem('tuno.theme.v1', theme);
      }, id === 'phone' || id === 'chromebook' ? 'default' : 'fireside');
      await page.goto(new URL('/arcade/', host.url).href);
      const link = page.getByRole('link', { name: 'Play ' + brand.merge });
      await link.scrollIntoViewIfNeeded();
      await reviewScreenshot(page, { path: out + '/' + id + '-menu.png' });
      await link.click();
      const counter = page.locator('.dw-counter');
      await counter.waitFor();
      await page.getByRole('heading', { level: 1, name: brand.merge }).waitFor();
      assert.equal(new URL(page.url()).search, '?game=mutt-merge');
      await page.getByRole('heading', { name: '3×3 board' }).waitFor();
      assert.equal(await page.locator('.dw-cell').count(), 9);
      const pill4 = page.getByRole('button', { name: '4×4', exact: true });
      const pill3 = page.getByRole('button', { name: '3×3', exact: true });
      const newGame = page.getByRole('button', { name: 'New Game', exact: true });
      assert.equal(await pill3.getAttribute('aria-pressed'), 'true');
      assert.equal(await pill4.getAttribute('aria-pressed'), 'false');
      assert.equal(await newGame.isVisible(), true);
      assert.equal(await page.getByRole('button', { name: 'Game options' }).count(), 0);
      const quarter = page.getByRole('button', { name: 'Quarter rest', exact: true });
      assert.equal(await quarter.isDisabled(), true);
      const restHint = page.getByText('Use a matching rest to clear a square and keep playing.', { exact: true });
      assert.equal(await restHint.isVisible(), true);
      await page.evaluate(() => document.fonts.ready);
      const controls = page.locator('.dw-options button, .dw-rests button, .dw-pad button:visible, .dw-menu button');
      for (const control of await controls.all()) {
        const box = await control.boundingBox();
        // Firefox can report a 48 CSS pixel target as 47.99997 at fractional positions.
        assert.ok(box && box.height >= 48 - 0.001 && box.y >= 0 && box.y + box.height <= viewport.height, id + ': first-screen control ' + await control.textContent());
      }
      const [box4, box3, boxNew] = await Promise.all([pill4.boundingBox(), pill3.boundingBox(), newGame.boundingBox()]);
      assert.ok(box4 && box3 && boxNew, id + ': option row boxes');
      const centerY = box => box.y + box.height / 2;
      assert.ok(
        Math.abs(centerY(box4) - centerY(box3)) <= 6 &&
        Math.abs(centerY(box3) - centerY(boxNew)) <= 6 &&
        box4.x + box4.width <= box3.x + 1 &&
        box3.x + box3.width <= boxNew.x + 1,
        id + ': 4×4, 3×3, and New Game share a single row'
      );
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), id + ': no horizontal overflow on opening');
      const board = await page.locator('.dw-board').boundingBox();
      const goal = await page.locator('.dw-goal').boundingBox();
      assert.ok(goal.y >= 0 && goal.y + goal.height <= board.y + 1 && board.y + board.height <= viewport.height, id + ': goal and board');
      await reviewScreenshot(page, { path: out + '/' + id + '-opening.png' });
      await page.getByRole('button', { name: 'How to play' }).click();
      const dialog = page.getByRole('dialog', { name: 'How to play' });
      const rect = await dialog.boundingBox();
      assert.ok(rect && rect.y >= 0 && rect.y + rect.height <= viewport.height + 1, id + ': How to play');
      await page.keyboard.press('ArrowLeft');
      assert.equal(await counter.textContent(), '0 moves');
      const ladder = await page.locator('.dw-example').evaluateAll(readTiles);
      assert.deepEqual(ladder.map(tile => tile.value), values);
      for (const [i, tile] of ladder.entries()) {
        assert.equal(tile.paper, 'rgba(0, 0, 0, 0)', id + ': no paper over the ' + tile.value + ' tile');
        assert.ok(tile.contrast >= 4.5, id + ': ' + tile.value + ' ink contrast ' + tile.contrast.toFixed(2));
        assert.ok(!i || tile.luminance < ladder[i - 1].luminance, id + ': ' + tile.value + ' is deeper than the note before it');
      }
      palette ??= ladder.map(tile => tile.color);
      assert.deepEqual(ladder.map(tile => tile.color), palette, id + ': the same colors in every theme');
      await reviewScreenshot(page, { path: out + '/' + id + '-help.png' });
      await dialog.getByRole('button', { name: 'Close' }).click();
      await page.locator('.dw-board').focus();
      for (let i = 0; i < 48; i++) await page.keyboard.press('Arrow' + ['Left','Down','Right','Down'][i % 4]);
      await page.getByRole('heading', { name: 'Use a rest to continue' }).waitFor();
      const settleTiles = () => page.locator('.dw-board').evaluate(async board => {
        await Promise.allSettled(board.getAnimations({ subtree: true }).map(animation => animation.finished));
      });
      await settleTiles();
      await quarter.scrollIntoViewIfNeeded();
      await reviewScreenshot(page, { path: out + '/' + id + '-rest-rescue.png' });
      const note = page.locator('.dw-cell[aria-label$="Quarter"]').last();
      const before = await counter.textContent();
      if (hasTouch && engine === 'chromium') {
        const client = await page.context().newCDPSession(page);
        const center = async element => {
          const box = await element.boundingBox();
          return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        };
        const start = await center(quarter);
        const end = await center(note);
        await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
        await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [end] });
        await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await client.detach();
      } else if (hasTouch) {
        await quarter.tap();
        await page.getByRole('button', { name: /Clear .*Quarter/ }).last().tap();
      } else {
        await quarter.dragTo(note);
      }
      assert.equal(await page.locator('.dw-cell[aria-label$="empty"]').count(), 1);
      assert.equal(await counter.textContent(), before);
      assert.equal(await page.getByRole('button', { name: 'Quarter · used' }).isDisabled(), true);
      await page.getByRole('button', { name: 'Half rest', exact: true }).focus();
      await page.keyboard.press('Enter');
      await page.keyboard.press('Enter');
      assert.equal(await page.locator('.dw-cell[aria-label$="empty"]').count(), 2);
      await pill3.click();
      assert.equal(await page.getByRole('dialog').count(), 0);
      assert.equal(await counter.textContent(), before);
      await pill4.click();
      await page.getByRole('dialog', { name: 'Change board size?' }).waitFor();
      await page.keyboard.press('ArrowDown');
      assert.equal(await counter.textContent(), before);
      await page.getByRole('button', { name: 'Cancel' }).click();
      assert.equal(await page.locator('.dw-cell').count(), 9);
      assert.equal(await pill3.getAttribute('aria-pressed'), 'true');
      await pill4.click();
      await page.getByRole('button', { name: 'Change size', exact: true }).click();
      await page.getByRole('heading', { name: '4×4 board' }).waitFor();
      assert.equal(await page.locator('.dw-cell').count(), 16);
      assert.equal(await counter.textContent(), '0 moves');
      assert.equal(await pill4.getAttribute('aria-pressed'), 'true');
      assert.equal(await pill3.getAttribute('aria-pressed'), 'false');
      assert.equal(await quarter.isVisible(), false);
      assert.equal(await page.locator('.dw-goal').isVisible(), true);
      const beforeMerge = await page.locator('.dw-board').evaluate(board => [board.offsetTop, board.offsetHeight]);
      if (hasTouch && engine === 'chromium') {
        const client = await page.context().newCDPSession(page);
        const box = await page.locator('.dw-board').boundingBox();
        const x = box.x + box.width * 0.7;
        const y = box.y + box.height / 2;
        await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - 80, y }] });
        await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await client.detach();
      } else if (hasTouch) {
        await page.getByRole('button', { name: 'Slide left' }).tap();
      } else {
        await page.keyboard.press('ArrowLeft');
      }
      assert.equal(await counter.textContent(), '1 move');
      assert.equal(await page.locator('.dw-cell[aria-label$="16th"]').count(), 1);
      assert.equal(await page.locator('.dw-sum').textContent(), '1/32 + 1/32 = 1/16 Two 32nds make a 16th.');
      assert.equal(await page.locator('.dw-goal').isVisible(), false);
      const afterMerge = await page.locator('.dw-board').evaluate(board => [board.offsetTop, board.offsetHeight]);
      assert.deepEqual(afterMerge, beforeMerge, id + ': the sum leaves the board in place');
      await newGame.click();
      const restart = page.getByRole('dialog', { name: 'Start a new game?' });
      await restart.waitFor();
      assert.deepEqual(await restart.getByRole('button').allTextContents(), ['Cancel', 'Start new game']);
      assert.equal(await restart.evaluate(d => d.querySelector('button') === document.activeElement), true);
      await reviewScreenshot(page, { path: out + '/' + id + '-restart.png' });
      await page.keyboard.press('Enter');
      await restart.waitFor({ state: 'hidden' });
      assert.equal(await counter.textContent(), '1 move');
      await newGame.click();
      await restart.getByRole('button', { name: 'Start new game' }).click();
      assert.equal(await page.locator('.dw-cell').count(), 16);
      assert.equal(await counter.textContent(), '0 moves');
      assert.equal(await pill4.getAttribute('aria-pressed'), 'true');
      await pill3.click();
      assert.equal(await page.getByRole('dialog').count(), 0);
      await page.getByRole('heading', { name: '3×3 board' }).waitFor();
      assert.equal(await page.locator('.dw-cell').count(), 9);
      assert.equal(await pill3.getAttribute('aria-pressed'), 'true');
      await pill4.click();
      assert.equal(await page.getByRole('dialog').count(), 0);
      await page.getByRole('heading', { name: '4×4 board' }).waitFor();
      assert.equal(await page.locator('.dw-cell').count(), 16);
      assert.equal(await pill4.getAttribute('aria-pressed'), 'true');
      await page.locator('.dw-board').focus();
      for (let i = 0; i < 8; i++) await page.keyboard.press('Arrow' + ['Left','Down','Right','Down'][i % 4]);
      await page.evaluate(() => scrollTo(0, 0));
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await settleTiles();
      await reviewScreenshot(page, { path: out + '/' + id + '-board.png' });
      for (let i = 8; i < 77; i++) await page.keyboard.press('Arrow' + ['Left','Down','Right','Down'][i % 4]);
      await page.getByRole('heading', { name: 'You made a double whole!' }).waitFor();
      assert.equal(await page.getByRole('button', { name: 'Slide up' }).count(), 0);
      assert.equal(await newGame.isVisible(), true);
      assert.equal(await page.locator('.dw-sum').textContent(), '1 + 1 = 2 Two wholes make a double whole.');
      await settleTiles();
      await reviewScreenshot(page, { path: out + '/' + id + '-win.png' });
      await page.getByRole('button', { name: 'Play again' }).click();
      assert.equal(await counter.textContent(), '0 moves');
    } catch (error) {
      await captureFailure(browser, error);
      throw error;
    } finally { await page.close(); }
  }
  console.log('Mutt Merge passed at all ' + viewportProfiles.length + ' profiles (' + engine + ').');
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally {
  await browser.close();
  await host.close();
}
