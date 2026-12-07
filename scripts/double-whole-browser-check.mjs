import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';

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
      const link = page.getByRole('link', { name: 'Play Double Whole' });
      await link.scrollIntoViewIfNeeded();
      await page.screenshot({ path: out + '/' + id + '-menu.png' });
      await link.click();
      const counter = page.locator('.dw-counter');
      await counter.waitFor();
      await page.getByRole('heading', { name: '3×3 Rest Rescue' }).waitFor();
      assert.equal(await page.locator('.dw-cell').count(), 9);
      const quarter = page.getByRole('button', { name: 'Quarter rest', exact: true });
      assert.equal(await quarter.isDisabled(), true);
      const restHint = page.getByText('Use a matching rest to clear a square and keep playing.', { exact: true });
      assert.equal(await restHint.isVisible(), true);
      await page.evaluate(() => document.fonts.ready);
      const controls = page.locator('.dw-rests button, .dw-pad button:visible, .dw-menu button');
      for (const control of await controls.all()) {
        const box = await control.boundingBox();
        // Firefox can report a 48 CSS pixel target as 47.99997 at fractional positions.
        assert.ok(box && box.height >= 48 - 0.001 && box.y >= 0 && box.y + box.height <= viewport.height, id + ': first-screen control ' + await control.textContent());
      }
      const board = await page.locator('.dw-board').boundingBox();
      const goal = await page.locator('.dw-goal').boundingBox();
      assert.ok(goal.y >= 0 && goal.y + goal.height <= board.y + 1 && board.y + board.height <= viewport.height, id + ': goal and board');
      await page.screenshot({ path: out + '/' + id + '-opening.png' });
      for (const name of ['How to play', 'Game options']) {
        await page.getByRole('button', { name }).click();
        const dialog = page.getByRole('dialog', { name });
        const rect = await dialog.boundingBox();
        assert.ok(rect && rect.y >= 0 && rect.y + rect.height <= viewport.height + 1, id + ': ' + name);
        await page.keyboard.press('ArrowLeft');
        assert.equal(await counter.textContent(), '0 moves');
        await page.screenshot({ path: out + '/' + id + (name === 'How to play' ? '-help.png' : '-options.png') });
        await dialog.getByRole('button', { name: 'Close' }).click();
      }
      await page.locator('.dw-board').focus();
      for (let i = 0; i < 48; i++) await page.keyboard.press('Arrow' + ['Left','Down','Right','Down'][i % 4]);
      await page.getByRole('heading', { name: 'Use a rest to continue' }).waitFor();
      const settleTiles = () => page.locator('.dw-board').evaluate(async board => {
        await Promise.allSettled(board.getAnimations({ subtree: true }).map(animation => animation.finished));
      });
      await settleTiles();
      await quarter.scrollIntoViewIfNeeded();
      await page.screenshot({ path: out + '/' + id + '-rest-rescue.png' });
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
      await page.getByRole('button', { name: 'Game options' }).click();
      await page.getByRole('button', { name: 'Play 4×4 Corner Rests' }).click();
      await page.getByRole('button', { name: 'End run', exact: true }).click();
      await page.getByRole('heading', { name: '4×4 Corner Rests' }).waitFor();
      assert.equal(await page.locator('.dw-cell').count(), 16);
      const rests = page.locator('.dw-cell[aria-label$="fixed corner rest"]');
      const corners = ['Row 1, column 1, fixed corner rest', 'Row 4, column 4, fixed corner rest'];
      const restLabels = () => rests.evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label')));
      assert.deepEqual(await restLabels(), corners);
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
      await page.getByRole('button', { name: 'Game options' }).click();
      await page.getByRole('button', { name: 'Play 4×4 Classic' }).click();
      await page.keyboard.press('ArrowDown');
      assert.equal(await counter.textContent(), '1 move');
      await page.getByRole('button', { name: 'Keep playing' }).click();
      await page.locator('.dw-board').focus();
      for (const key of ['Down', 'Right', 'Down', 'Left', 'Down', 'Right']) await page.keyboard.press('Arrow' + key);
      await page.evaluate(() => scrollTo(0, 0));
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await settleTiles();
      await page.screenshot({ path: out + '/' + id + '-board.png' });
      assert.deepEqual(await restLabels(), corners);
      await page.getByRole('button', { name: 'Game options' }).click();
      await page.getByRole('button', { name: 'Play 3×3 Challenge' }).click();
      await page.getByRole('button', { name: 'End run', exact: true }).click();
      assert.equal(await rests.count(), 0);
      for (let i = 0; i < 48; i++) await page.keyboard.press('Arrow' + ['Left','Down','Right','Down'][i % 4]);
      await page.getByRole('heading', { name: 'No moves left' }).waitFor();
      await page.getByRole('button', { name: 'Play again' }).click();
      assert.equal(await page.locator('.dw-cell').count(), 9);
      await page.keyboard.press('ArrowLeft');
      await page.getByRole('button', { name: 'Game options' }).click();
      await page.getByRole('button', { name: 'Play 4×4 Classic' }).click();
      await page.getByRole('button', { name: 'End run', exact: true }).click();
      assert.equal(await page.locator('.dw-cell').count(), 16);
      assert.equal(await counter.textContent(), '0 moves');
      for (let i = 0; i < 77; i++) await page.keyboard.press('Arrow' + ['Left','Down','Right','Down'][i % 4]);
      await page.getByRole('heading', { name: 'You made a double whole!' }).waitFor();
      assert.equal(await page.getByRole('button', { name: 'Slide up' }).count(), 0);
      await settleTiles();
      await page.screenshot({ path: out + '/' + id + '-win.png' });
      await page.getByRole('button', { name: 'Play again' }).click();
      assert.equal(await counter.textContent(), '0 moves');
    } finally { await page.close(); }
  }
  console.log('Double Whole passed at all ' + viewportProfiles.length + ' profiles (' + engine + ').');
} finally {
  await browser.close();
  await host.close();
}
