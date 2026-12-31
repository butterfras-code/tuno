// Keep the same two browser seats through a live exercise and an independent game.
import assert from 'node:assert/strict';
import { chromium, firefox } from '../scripts/test-browsers.mjs';
import { viewportProfiles } from '../scripts/viewport-profiles.mjs';

const origin = process.env.CLASSROOM_URL ?? 'http://localhost:8787';
const browser = await (process.env.TUNO_BROWSER === 'firefox' ? firefox : chromium).launch();
const button = (page, name) => page.getByRole('button', { name, exact: true });
const confirm = page => page.locator('dialog.class-confirm[open] [data-confirm]').click();
async function appearance(page, theme) {
  await page.locator('.suite-footer .theme-toggle').click();
  await page.locator(`[data-choice="${theme}"]`).click();
  assert.equal(await page.locator('html').getAttribute('data-theme'), theme);
}

const capture = (page, name) => page.screenshot({ path: 'dist/validation/shared-shell/' + name + '.png' });
try {
  const teacher = await browser.newPage({ viewport: { width: 1366, height: 650 } });
  const student = await browser.newPage({ viewport: { width: 390, height: 844 } });
  for (const page of [teacher, student]) page.setDefaultTimeout(10000);
  await teacher.goto(origin);
  await button(teacher, 'Start class').click();
  const join = teacher.locator('.suite-menu-body a[href*="/join/"]');
  const url = await join.getAttribute('href');
  await student.goto(url);
  await student.locator('.student-lobby').waitFor();
  const identity = await student.locator('.student-room').innerText();
  assert.equal(await student.locator('.student-lobby h1').innerText(), 'You’re ' + identity.split(' · ')[0] + '!');
  assert.equal(await student.locator('.shell-home, .class-student-bar .area-navigation').count(), 0);
  await capture(teacher, 'teacher-lobby');
  await appearance(student, 'classic');
  await appearance(teacher, 'sunny');
  await teacher.goto(origin + '/resources/worksheets/');
  await teacher.locator('.shell-back').click();
  await teacher.waitForURL('**/resources/');
  assert.equal(await join.getAttribute('href'), url);
  assert.equal(await teacher.locator('.teacher-primary button:visible, .suite-entry').count(), 0);
  await teacher.getByRole('link', { name: 'tUno home', exact: true }).click();
  await teacher.waitForURL(origin + '/');
  assert.equal(await join.getAttribute('href'), url);
  await teacher.locator('.shell-bar a[href="/rhythm/"]').click();
  await button(teacher, 'Start with class').waitFor();
  await capture(teacher, 'prepare');
  await button(teacher, 'Start with class').click();
  await confirm(teacher);
  await button(student, 'Submit').waitFor();
  assert.equal(await student.locator('.student-room').innerText(), identity);
  await capture(student, 'student-rhythm');
  await capture(teacher, 'teacher-rhythm');
  await button(student, 'Submit').click();
  await student.getByText('Received by teacher', { exact: true }).waitFor();
  await button(teacher, 'Close submissions').click();
  await button(teacher, 'Start next round').waitFor();
  await teacher.locator('.shell-bar a[href="/arcade/"]').click();
  await teacher.getByRole('link', { name: 'Play Mutt Merge' }).click();
  const send = button(teacher, 'Send to class');
  await send.waitFor();
  assert.equal(await join.getAttribute('href'), url);
  await teacher.locator('.suite-menu > summary').click();
  await capture(teacher, 'room-menu');
  await teacher.keyboard.press('Escape');
  // 200% browser zoom halves the Chromebook's available CSS viewport.
  const zoom = { id: 'chromebook-zoom', viewport: { width: 683, height: 325 } };
  for (const { id, viewport } of [...viewportProfiles, zoom]) {
    await teacher.setViewportSize(viewport);
    await teacher.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const box = await send.boundingBox();
    assert(box && box.y >= 0 && box.y + box.height <= viewport.height &&
      box.x >= 0 && box.x + box.width <= viewport.width, id);
    assert(await teacher.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), id);
    await teacher.screenshot({ path: 'dist/validation/shared-shell/' + id + '.png' });
  }
  await send.click();
  await confirm(teacher);
  await student.locator('.dw-board').waitFor();
  assert.equal(await student.locator('.suite-entry, .teacher-primary').count(), 0);
  assert.equal(await student.locator('.student-room').innerText(), identity);
  await capture(student, 'student-merge');
  const board = student.locator('.dw-board');
  await board.focus();
  await student.keyboard.press('ArrowLeft');
  await student.keyboard.press('ArrowDown');
  // The slide animation temporarily adds moving tiles over the settled cells.
  const positions = () => board.locator('.dw-cell').evaluateAll(cells => cells.map(cell => cell.ariaLabel));
  // The game holds a quick second move for a moment, so wait until the board stops changing.
  let state = await positions();
  for (let still = 0; still < 5; still++) {
    await student.waitForTimeout(100);
    const next = await positions();
    if (next.join() !== state.join()) { state = next; still = -1; }
  }
  assert(state.length > 0);
  await appearance(student, 'under');
  assert.deepEqual(await positions(), state);
  await student.setViewportSize({ width: 844, height: 390 });
  assert.equal(await student.locator('.class-student-bar .class-leave').count(), 1);
  assert.equal(await join.getAttribute('href'), url);
  console.log('Live rhythm to independent Mutt Merge, room continuity, appearance and shared shell layouts passed.');
} finally {
  await browser.close();
}
