// A teacher keeps UIL III in 3/4 for the class: the names on the way, every next round, and independent practice.
import assert from 'node:assert/strict';
import { chromium, firefox } from '../scripts/test-browsers.mjs';

const base = process.env.CLASSROOM_URL ?? 'http://localhost:8787';
const browser = await (process.env.TUNO_BROWSER === 'firefox' ? firefox : chromium).launch();
const button = (page, name) => page.getByRole('button', { name, exact: true });
async function client(viewport = { width: 1366, height: 650 }) {
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce', serviceWorkers: 'block' }); context.setDefaultTimeout(10_000);
  await context.addInitScript(() => {
    window.WebSocket = class extends WebSocket { constructor(...args) { super(...args); window.socket = this; this.addEventListener('message', event => { const data = JSON.parse(event.data); if (data.role) window.view = data; }); } };
  });
  const page = await context.newPage(); page.errors = []; page.on('pageerror', error => page.errors.push(error.message)); return page;
}
try {
  const teacher = await client(), student = await client({ width: 390, height: 844 });
  await teacher.goto(base); await button(teacher, 'Start class').click();
  const join = await teacher.locator('.suite-menu-body a[href*="/join/"]').getAttribute('href');
  await student.goto(join); await student.locator('.class-lobby').waitFor(); await teacher.waitForFunction(() => view.roster[0]?.connected);
  await teacher.locator('.teacher-area-navigation a[href="/rhythm/"]').click(); await button(teacher, 'Choose rhythms').click();
  const dialog = teacher.getByRole('dialog', { name: 'Choose rhythms', exact: true });
  await dialog.getByRole('tab', { name: 'UIL Sight Reading' }).click(); await button(dialog, 'UIL III').click(); await dialog.locator('.level-meter input[value="3/4"]').check();
  await button(dialog, 'Use these rhythms').click(); await teacher.getByRole('button', { name: /^Start practice$|^Use settings|^Use / }).last().click();
  await teacher.locator('.teacher-launch-summary', { hasText: 'Rhythms · UIL III · 3/4' }).waitFor();
  await button(teacher, 'Live together').click(); await teacher.locator('.teacher-primary:visible .control--primary').click();
  const confirm = teacher.locator('dialog.class-confirm[open]'); assert.match(await confirm.textContent(), /UIL III · 3\/4 · /); await confirm.locator('[data-confirm]').click();
  const inThree = async (page, round) => {
    const seen = await page.waitForFunction(round => window.view?.round !== round && view.exercise && document.querySelector('.count-slot, .passage') &&
      { round: view.round, measures: view.exercise.score.measures, generation: view.exercise.preferences.generation }, round);
    const { measures, generation, round: current } = await seen.jsonValue();
    assert.ok(measures.every(bar => bar.meter.join('/') === '3/4')); assert.deepEqual(generation.meters, ['3/4']); assert.ok(generation.figureProfile);
    return current;
  };
  // The launch opens the live round's own address on both pages.
  await Promise.all([teacher.waitForURL(/\/rhythm\/\?room=.*host/), student.waitForURL(/\/rhythm\/\?room=/)]);
  let round = await inThree(teacher); await inThree(student); await student.locator('.count-slot').first().waitFor();
  await teacher.getByText('Next round: UIL III · 3/4.').waitFor();
  for (let n = 0; n < 8; n++) {
    await button(teacher, 'Generate preview').click(); await button(teacher, 'Start with class').click(); await confirm.locator('[data-confirm]').click();
    const next = await inThree(teacher, round); assert.equal(await inThree(student, round), next); round = next;
  }
  // Independent practice keeps the choice through the student's own Next Exercise.
  await teacher.locator('.teacher-area-navigation a[href="/rhythm/"]').click(); await button(teacher, 'Independent practice').click();
  await teacher.locator('.teacher-primary:visible .control--primary').click(); await confirm.locator('[data-confirm]').click();
  await student.waitForFunction(() => window.view?.classMode?.mode === 'rhythm-practice'); await button(student, 'Next Exercise').waitFor();
  for (let n = 0; n < 6; n++) { await button(student, 'Next Exercise').click(); assert.match(await student.locator('.exercise-summary').textContent(), /UIL III · 3\/4 .*· 3\/4\.$/); }
  // After a try that needs work, a class offers only Try Again. The teacher decides what is played.
  await button(student, 'Perform').click(); await button(student, 'Performance pad').focus(); await student.keyboard.press('Space');
  await student.waitForFunction(() => document.querySelector('.performance-surface .status').textContent === 'Performing'); await student.waitForTimeout(300); await student.keyboard.press('Space');
  await student.locator('.dig-ending[open][data-state=retry]').waitFor({ timeout: 40_000 });
  assert.equal(await student.locator('.ending-go').textContent(), 'Try Again'); assert.equal(await student.locator('.dig-ending [data-way=hear]').count(), 0);
  assert.deepEqual([...teacher.errors, ...student.errors], []);
  console.log('Class rounds and independent practice stay in UIL III · 3/4, and a missed try offers no Hear It.');
} finally { await browser.close(); }
