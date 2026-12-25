// Official build and local Wrangler. A strong round in Class Mode ends as before, with no invitation to change the input.
import assert from 'node:assert/strict';
import { chromium, firefox } from '../scripts/test-browsers.mjs';
import { captureRange } from '../src/apps/tunotes/sharing.ts';
import { presets } from '../src/apps/tunotes/domain/presets.ts';

const base = process.env.CLASSROOM_URL ?? 'http://localhost:8787';
const engine = process.env.TUNO_BROWSER || 'chromium';
const browser = await ({ chromium, firefox })[engine].launch();
const btn = (page, name) => page.getByRole('button', { name, exact: true });
const errors = [];
const seat = async () => {
  const page = await (await browser.newContext({ viewport: { width: 1366, height: 650 } })).newPage();
  page.setDefaultTimeout(10000); page.on('pageerror', error => errors.push(error.message));
  return page;
};
const names = page => page.locator('.answer:visible');
/** Class practice shows the note's name on the staff label, so read it there. */
async function strongRound(page) {
  await page.locator('.practice-view[data-screen="playing"] .practice-play').waitFor();
  for (let i = 1; i <= 20; i++) {
    const note = (await page.locator('.practice-play .doghouse-chart:visible').getAttribute('aria-label')).match(/practice note ([A-G](?: sharp| flat)?)/)[1];
    await names(page).and(btn(page, note)).first().click();
    await page.waitForFunction(n => document.querySelector('#practice-counts').textContent.includes(`${n} correct / ${n} attempts`), i);
  }
  await btn(page, 'Finish').click(); await page.locator('.practice-results').waitFor();
  assert.equal(await page.locator('#recommendation').innerText(), 'Ready for more? Try a broader preset next time.');
  assert.equal(await page.locator('[data-invitation]').count(), 0);
  assert.equal(await btn(page, 'Not now').count(), 0);
}
try {
  const [teacher, student] = await Promise.all([seat(), seat()]);
  await student.addInitScript(range => localStorage.setItem('tunotes:class-personal-range', JSON.stringify(range)),
    captureRange(presets.find(p => p.id === 'trumpet-bb-starter'), false, false));
  await teacher.goto(base);
  await btn(teacher, 'Start class').click();
  await student.goto(await teacher.locator('.suite-menu-body a').getAttribute('href'));
  await student.getByRole('link', { name: /Practice/ }).first().click();
  await strongRound(student);
  console.log(`${engine}: lobby practice unchanged.`);

  await teacher.goto(base + '/notes/');
  await btn(teacher, 'Independent practice').click(); await btn(teacher, 'Send to class').click(); await btn(teacher, 'Send activity').click();
  await btn(student, 'Begin').click();
  await student.locator('.practice-play:visible, .preview-start:visible').first().waitFor();
  if (await student.locator('.preview-start').isVisible()) await student.locator('.preview-start').click();
  await strongRound(student);
  assert.deepEqual(errors, []);
  console.log(`${engine}: assigned practice unchanged.`);
} finally { await browser.close(); }
