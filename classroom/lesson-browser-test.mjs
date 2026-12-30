import { names } from '../scripts/built-brand.mjs';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from '../scripts/test-browsers.mjs';
import { pressInTray } from '../scripts/board-press.mjs';
import { viewportProfiles } from '../scripts/viewport-profiles.mjs';
const base = process.env.CLASSROOM_URL ?? 'http://localhost:8787';
const browser = await chromium.launch();
const dir = 'screenshots/class-review/';
const context = await browser.newContext({
  viewport: { width: 1366, height: 768 },
  hasTouch: true,
  recordVideo: { dir: 'screenshots/raw', size: { width: 1366, height: 768 } },
});
const p = await context.newPage();
const errors = [];
context.on('page', (page) => page.on('pageerror', (e) => errors.push(e.message)));
p.on('pageerror', (e) => errors.push(e.message));
p.setDefaultTimeout(5000);
const button = (name, page = p) => page.getByRole('button', { name, exact: true });
const click = (name, page = p) => button(name, page).click({ timeout: 5000 });
const shot = (name) => p.screenshot({ path: dir + name + '.png' });
const tab = async (name) => {
  const next = context.waitForEvent('page', { timeout: 5000 });
  await click(name);
  const page = await next;
  page.setDefaultTimeout(5000);
  return page;
};
const code = () => p.locator('.join-code').innerText();
const count = (n) => p.getByText(n + ' connected', { exact: true }).waitFor();
const pause = () => p.waitForTimeout(900);
try {
  await p.addInitScript(() => {
    const Native = WebSocket;
    window.WebSocket = class extends Native {
      constructor(...args) {
        super(...args);
        window.socket = this;
      }
    };
  });
  await p.goto(base + '/board/');
  await button('Classroom').tap();
  await shot('empty');
  await click('Prepare');
  const editor = await tab(names.rhythm);
  await editor.getByLabel('Favorite name').fill('Reading warm-up');
  await click('Save favorite', editor);
  await editor.getByText(/Saved. Return/).waitFor();
  await editor.screenshot({ path: dir + 'prepare.png' });
  await editor.close();
  await click('Favorites');
  await click('Pin to board');
  await p.keyboard.press('Escape');
  await pause();
  await button('Start class').press('Enter');
  const first = await code();
  await click('Show QR');
  await pause();
  const students = await Promise.all([browser.newPage(), browser.newPage()]);
  for (const [index, s] of students.entries()) {
    await s.goto(base + '/join/?room=' + first);
    await count(index + 1);
  }
  await shot('lobby');
  await pause();
  await click('Hide QR');
  await pause();
  await click('Reading warm-up');
  await p.getByText('Live together', { exact: true }).waitFor();
  await count(2);
  await shot('live');
  await pause();
  const history = () => p.evaluate(() => JSON.parse(localStorage.getItem('tuno.lessons.v1.recent')));
  const initial = await history();
  assert.equal(initial[0].activity, 'rhythm');
  await click('Run again');
  await pause();
  await click('Replace activity');
  await p.waitForFunction(
    (old) => localStorage.getItem('tuno.lessons.v1.recent') !== old,
    JSON.stringify(initial),
  );
  assert.equal((await history()).length, 1);
  await pause();
  console.log(
    'Keyboard start, touch dock, two isolated joins, launch, replacement, fresh exercise and dedup passed.',
  );
  const stop = await p.video().path();
  console.log(
    'Demo through replay at',
    await p.evaluate(() => Math.round(performance.now() / 1000)),
    'seconds',
    stop,
  );
  const projector = await tab('Projector ↗');
  await projector.waitForURL('**/rhythm/**');
  await projector.waitForFunction(
    () => JSON.parse(sessionStorage.getItem('tuno.class.seat'))?.role === 'projector',
  );
  assert.equal(
    await projector.evaluate(() => Object.keys(sessionStorage).some((k) => k.endsWith('.teacher'))),
    false,
  );
  await projector.close();
  const host = await tab('Teacher controls ↗');
  await host.locator('.suite-toolbar').waitFor();
  assert.equal(await p.locator('.suite-toolbar,.teacher-seat').count(), 0);
  await p.reload();
  await count(2);
  await context.setOffline(true);
  await p.evaluate(() => window.socket.close());
  await p.getByText(/Disconnected/).waitFor();
  await context.setOffline(false);
  await count(2);
  console.log('Projector isolation, teacher controls, board reload and offline recovery passed.');
  await click('Board menu');
  await click('Files & backup');
  await click('Download board');
  const download = p.waitForEvent('download');
  await click('Download');
  const buffer = await readFile(await (await download).path());
  const file = JSON.parse(buffer);
  assert.equal(file.items[0].data.pins[0].name, 'Reading warm-up');
  assert(
    !buffer.includes(first) && !/(roster|teacherToken|projector|response|roundId)/.test(buffer.toString()),
  );
  await click('Board menu');
  await p
    .locator('input[type=file]')
    .setInputFiles({ name: 'Reading.json', mimeType: 'application/json', buffer });
  await click('Import board');
  await count(2);
  await click('Board menu');
  await button('Switch to My board').click({ position: { x: 12, y: 12 } });
  await count(2);
  console.log('Board export, pin import, switch and public data checks passed.');
  await click('Recent');
  await click('Favorite');
  await button('Rename').last().click();
  await p.getByLabel('Favorite name').fill('Second');
  await click('Save');
  await click('Move up');
  await button('Remove favorite').first().click();
  const edit = await tab('Edit settings');
  await edit.getByLabel('Favorite name').fill('Revised');
  await click('Update favorite', edit);
  await edit.getByText(/Saved. Return/).waitFor();
  await edit.close();
  await click('Favorites');
  await click('Update pin');
  await p.keyboard.press('Escape');
  await button('Revised').waitFor();
  console.log('Recent to favorite, rename, reorder, remove, edit and update pin passed.');
  await click('End round', host);
  await host.locator('dialog.class-confirm[open] [data-confirm]').click();
  await code();
  await click('All tools');
  await click('Add another Classroom');
  assert.deepEqual(await p.locator('.join-code').allTextContents(), [first, first]);
  const extra = p.locator('[data-kind=classroom]').last();
  await extra.hover();
  await extra.getByRole('button', { name: 'Remove Classroom' }).click();
  await count(2);
  console.log('Two widgets share one room and removal keeps the class connected.');
  await pressInTray(p, 'Full screen');
  await p.waitForFunction(() => document.fullscreenElement !== null);
  await shot('fullscreen');
  await p.evaluate(() => document.exitFullscreen());
  for (const [index, profile] of viewportProfiles.entries()) {
    await p.setViewportSize(profile.viewport);
    await p.goto(base + '/board/?theme=' + ['sunny', 'under', 'wonderland', 'classic'][index % 4]);
    await count(2);
    await p.waitForTimeout(240);
    await shot(profile.id);
    const box = await p.locator('.join-code').boundingBox();
    assert(box.x >= 0 && box.x + box.width <= profile.viewport.width + 1, profile.id);
  }
  await p.setViewportSize({ width: 1366, height: 768 });
  const expired = await p.evaluate(() => ({ ...sessionStorage }));
  await host.locator('.suite-menu summary').click();
  await click('End room', host);
  await host.locator('dialog.class-confirm[open] [data-confirm]').click();
  await button('Start class').waitFor();
  await p.evaluate((data) => Object.assign(sessionStorage, data), expired);
  await p.reload();
  await p.getByText('Class ended or expired.').waitFor();
  console.log('Restored credentials for ended room returned HTTP 410 and cleared the stale session.');
  await click('Revised');
  await p.getByText('Live together', { exact: true }).waitFor();
  await count(0);
  assert.notEqual(await p.evaluate(() => JSON.parse(sessionStorage.getItem('tuno.class.seat')).code), first);
  await click('Prepare');
  const game = await tab(names.merge);
  await click('Save favorite', game);
  await game.getByText(/Saved. Return/).waitFor();
  await game.close();
  await click('Favorites');
  await button('Launch').last().click();
  await click('Replace activity');
  await p.getByText('Independent practice', { exact: true }).waitFor();
  assert.equal((await history())[0].activity, 'mutt-merge');
  console.log('Independent game saved and launched through the same contract.');
  assert.deepEqual(errors, []);
  console.log('End round, fullscreen, all viewports, four themes, end room and fresh class from pin passed.');
} catch (e) {
  console.log(errors, await p.locator('body').innerText());
  for (const page of context.pages())
    console.log(page.url().split('?')[0], (await page.locator('body').innerText()).slice(0, 350));
  await shot('failure');
  throw e;
} finally {
  await context.close();
  await browser.close();
  console.log(await p.video().path());
}
