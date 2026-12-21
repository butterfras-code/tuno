import { chromium } from '../scripts/test-browsers.mjs';
import { classActivities } from '../src/shared/classroom/activities.ts';
import assert from 'node:assert/strict';
const base = process.env.CLASSROOM_URL ?? 'http://localhost:8787';
const browser = await chromium.launch();
const context = await browser.newContext();
const board = await context.newPage();
board.setDefaultTimeout(5000);
const button = (page, name) => page.getByRole('button', { name, exact: true });
const failures = [];
try {
  await board.goto(base + '/board/');
  await button(board, 'Classroom').click();
  for (const [id, item] of Object.entries(classActivities)) {
    const page = await context.newPage();
    page.setDefaultTimeout(4000);
    try {
      const url = new URL(item.path, base);
      url.searchParams.set('lesson', 'new');
      await page.goto(url.href);
      if (id === 'challenge') await button(page, 'Challenge').click();
      const bar = page.locator('.lesson-editor');
      if (id === 'rhythm-practice') await bar.getByLabel('Class delivery').selectOption('independent');
      await bar.getByLabel('Favorite name').fill('Test ' + id);
      await button(page, 'Save favorite').click();
      await bar.getByText(/Saved. Return/).waitFor();
      const saved = () =>
        page.evaluate(() => JSON.parse(localStorage.getItem('tuno.lessons.v1.favorites')).at(-1).lesson);
      const before = await saved();
      await button(board, 'Favorites').click();
      const card = board
        .locator('.lesson-list article')
        .filter({ has: board.getByText('Test ' + id, { exact: true }) });
      const opening = context.waitForEvent('page', { timeout: 5000 });
      await card.getByRole('button', { name: 'Edit settings' }).click();
      const edit = await opening;
      edit.setDefaultTimeout(4000);
      await button(edit, 'Update favorite').click();
      await edit.getByText(/Saved. Return/).waitFor();
      await edit.close();
      const after = await saved();
      assert.deepEqual(after, before);
      await button(board, 'Favorites').click();
      await card.getByRole('button', { name: /Launch/i }).click();
      if (await button(board, 'Replace activity').count()) await button(board, 'Replace activity').click();
      await board.waitForFunction(
        (id) => JSON.parse(localStorage.getItem('tuno.lessons.v1.recent') ?? '[]')[0]?.activity === id,
        id,
      );
      assert.equal(await board.locator('.current-lesson').textContent(), item.name);
      console.log(id, 'prepared, reopened, launched, acknowledged');
    } catch (error) {
      failures.push(id);
      console.log(
        id,
        error.message.slice(0, 210),
        (await page.locator('.lesson-editor').allInnerTexts()).join(),
        (await board.locator('.widget-body').innerText()).slice(0, 120),
      );
      await board.keyboard.press('Escape');
    } finally {
      await page.close();
    }
  }
  assert.deepEqual(failures, []);
} finally {
  await browser.close();
}
