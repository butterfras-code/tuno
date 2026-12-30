// Use the Board's own launch and teacher tab with a saved v1 Hot Dog lesson.
import assert from 'node:assert/strict';
import { chromium } from '../scripts/test-browsers.mjs';
const base = process.env.CLASSROOM_URL ?? 'http://localhost:8787';
const browser = await chromium.launch();
const context = await browser.newContext();
context.setDefaultTimeout(7000);
const board = await context.newPage();
const button = (p, name) => p.getByRole('button', { name, exact: true });
const click = (p, name) => button(p, name).click();
const pages = [];
try {
  const editor = await context.newPage();
  await editor.goto(base + '/notes/?game=hot-dog&lesson=new');
  const delivery = editor.getByLabel('Class delivery');
  await delivery.waitFor();
  const pace = editor.locator('.relay-pace');
  assert.equal(await pace.isVisible(), false);
  await delivery.selectOption('independent');
  await pace.waitFor();
  await delivery.selectOption('live');
  await pace.waitFor({ state: 'hidden' });
  await editor.getByLabel('Class range').selectOption('assigned');
  await editor.getByLabel('Favorite name').fill('Band rehearsal');
  await click(editor, 'Save favorite');
  await editor.getByText(/Saved. Return/).waitFor();
  // An older snapshot disabled recovery and used a local speed and roster.
  await editor.evaluate(() => {
    const key = 'tuno.lessons.v1.favorites';
    const [saved] = JSON.parse(localStorage.getItem(key));
    const legacy = structuredClone(saved);
    legacy.id = crypto.randomUUID();
    legacy.name = 'Old favorite';
    Object.assign(legacy.lesson.settings, { doghouse: false, speed: 'Classic', players: 4 });
    localStorage.setItem(key, JSON.stringify([saved, legacy]));
  });
  await editor.close();
  await board.goto(base + '/board/');
  await click(board, 'Classroom');
  const launch = async (name) => {
    await click(board, 'Favorites');
    const card = board.locator('.lesson-list article').filter({ hasText: name });
    assert.match(await card.innerText(), /Team Survival/);
    assert.doesNotMatch(await card.innerText(), /4 players|Classic/);
    await card.getByRole('button', { name: /launch/i }).click();
  };
  await click(board, 'Start class');
  const code = await board.locator('.join-code').innerText();
  for (let i = 0; i < 2; i++) {
    const p = await browser.newPage();
    p.setDefaultTimeout(7000);
    pages.push(p);
    await p.goto(base + '/join/?room=' + code);
  }
  await board.getByText('2 connected', { exact: true }).waitFor();
  await launch('Old favorite');
  await board.locator('.current-lesson').waitFor();
  const tab = context.waitForEvent('page');
  await click(board, 'Teacher controls ↗');
  const teacher = await tab;
  const returns = teacher.getByLabel('Doghouse returns');
  assert.equal(await returns.inputValue(), '0');
  await returns.selectOption('1');
  await Promise.all(pages.map(p => click(p, 'I’m ready')));
  await teacher.getByText('2 ready · 2 joined').waitFor();
  assert.equal(await returns.inputValue(), '1');
  await click(teacher, 'Start relay');
  await pages[0].locator('[data-mode=turn]').waitFor();
  await launch('Band rehearsal');
  await click(board, 'Replace activity');
  await teacher.getByText('0 ready · 2 joined').waitFor();
  assert.equal(await returns.inputValue(), '3');
  await Promise.all(pages.map(p => click(p, 'I’m ready')));
  await click(teacher, 'Start relay');
  await pages[1].locator('[data-mode=turn]').waitFor();
  assert.equal(await board.locator('.survival-summary,.teacher-seat').count(), 0);
  await teacher.locator('.suite-menu summary').click();
  await click(teacher, 'End class');
  await teacher.locator('dialog.class-confirm[open] [data-confirm]').click();
  console.log('Legacy and new favorites, teacher overrides, fresh readiness, student turns and Board privacy passed.');
} finally {
  await browser.close();
}
