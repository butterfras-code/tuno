import { captureFailure } from './verification-screenshots.mjs';
import { startPractice } from './notes-setup-helpers.mjs';
import assert from 'node:assert/strict';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { setToggle, setPacing, notesMode } from './notes-setup-helpers.mjs';
const browser = await ({chromium,firefox})[process.env.TUNO_BROWSER || 'chromium'].launch();
const host = await hostBuild();
try {
  const page = await browser.newPage(); page.setDefaultTimeout(10000);
  const errors=[]; page.on('pageerror',e=>errors.push(e.message));
  await page.goto(new URL('/notes/', host.url).href);

  const action = name => page.getByRole('button',{name,exact:true});
  const stats = () => page.locator('#practice-counts').textContent();
  const pitch = () => page.locator('.staff').getAttribute('aria-label');
  const answer = async (miss = false) => {
    const label = await pitch();
    const positions = ['first line','first space','second line','second space','third line','third space','fourth line','fourth space','fifth line'];
    const letter = 'efgabcdef'[positions.findIndex(value=>label.includes(value))];
    await page.keyboard.press(miss ? (letter === 'a' ? 'b' : 'a') : letter);
  };
  await startPractice(page);
  for (let i=0;i<5;i++) { await answer(); await page.waitForTimeout(300); }
  assert.match(await stats(),/5 correct \/ 5 attempts.*Streak 5 \(best 5\)/);
  assert.match(await page.locator('.answer-feedback').textContent(),/5 in a row/);
  await page.waitForTimeout(2300); assert.equal(await page.locator('.answer-feedback').evaluate(text=>Number(getComputedStyle(text).opacity)),0);
  const before = await pitch();
  await answer(true);
  assert.match(await stats(),/5 correct \/ 6 attempts.*Streak 0 \(best 5\)/);
  assert.match(await page.locator('.answer-feedback-announcement').textContent(),/That note is/);
  await page.waitForTimeout(850); assert.notEqual(await pitch(),before);
  // Keyboard and assistive clicks ignore out-of-pool guesses.
  await page.keyboard.down('ArrowDown'); await page.keyboard.press('d'); await page.keyboard.up('ArrowDown');
  assert.match(await stats(),/5 correct \/ 6 attempts/); await page.waitForTimeout(850);
  await page.locator('.answer[data-letter="F"][data-accidental="1"]').evaluate(b=>b.click());
  assert.match(await stats(),/5 correct \/ 6 attempts/); await page.waitForTimeout(850);
  await action('Finish').click(); await action('Edit setup').click();
  await setPacing(page,'Correct Only'); await page.reload(); await notesMode(page,'Practice');
  assert.equal(await action('Correct Only').getAttribute('aria-pressed'),'true'); await notesMode(page,'Practice');
  await startPractice(page);
  const retry = await pitch();
  await answer(true);
  assert.match(await stats(),/0 correct \/ 1 attempts.*Streak 0/);
  await page.waitForTimeout(850); assert.equal(await pitch(),retry);
  await answer(); assert.match(await stats(),/1 correct \/ 2 attempts.*Streak 1/);
  await page.waitForTimeout(300); assert.notEqual(await pitch(),retry);
  assert.deepEqual(errors,[]);
  console.log('Unavailable guesses are ignored and in-pool misses score; default advances; streak resets, best streak persists, floating feedback expires; Correct retries and persists.');
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally { await browser.close(); await host.close(); }
