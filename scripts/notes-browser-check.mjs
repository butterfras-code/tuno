import { practiceResult, startPractice, readyForAnswer, notesMode, openData, setToggle, setPacing, choosePreset } from './notes-setup-helpers.mjs';
import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import { community } from './built-brand.mjs';
import assert from 'node:assert/strict';
import { chromium, firefox } from './test-browsers.mjs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { hostBuild, prepareOfflineContext } from './test-host.mjs';
const name = process.env.TUNO_BROWSER || 'chromium';
const browser = await ({ chromium, firefox })[name].launch();
const host = await hostBuild();
const results = [];
const expected = page => page.locator('.practice-play .staff').getAttribute('aria-label').then(label => {
  const positions = ['first line','first space','second line','second space','third line','third space','fourth line','fourth space','fifth line'];
  const position = positions.findIndex(value => label.includes(value));
  return (label.startsWith('treble') ? 'EFGABCDEF' : 'GABCDEFG A'.replaceAll(' ', ''))[position];
});
const count = async (page, attempts) => assert.match(await page.locator('#practice-counts').textContent(), new RegExp(`/ ${attempts} attempts`));
const running = page => page.waitForFunction(() => document.querySelector('.answer-natural:not(.answer-unavailable)').getAttribute('aria-disabled') === 'false');
async function lostKeyup(page) {
  let attempts = 0;
  for (const loss of ['blur', 'visibility']) for (const [key, code] of [['a', 'KeyA'], ['Enter', 'Enter'], [' ', 'Space']]) {
    const answer = page.getByRole('button', { name: 'A', exact: true }).first();
    await answer.focus();
    const press = repeat => answer.dispatchEvent('keydown', { key, code, repeat, bubbles: true });
    await press(false); await count(page, ++attempts);
    await readyForAnswer(page);
    // Model a release outside the page: deliberately omit document keyup.
    await page.evaluate(loss => {
      if (loss === 'blur') window.dispatchEvent(new Event('blur'));
      else {
        Object.defineProperty(document, 'hidden', { configurable: true, value: true });
        document.dispatchEvent(new Event('visibilitychange'));
        delete document.hidden;
        document.dispatchEvent(new Event('visibilitychange'));
      }
    }, loss);
    if (loss === 'visibility') await page.getByRole('button', { name: 'Resume', exact: true }).first().click();
    await answer.focus();
    await press(true); await count(page, attempts); // still-held auto-repeat remains rejected
    await press(false); await count(page, ++attempts); // first fresh press must work
    await readyForAnswer(page);
    await press(true); await count(page, attempts);
    await answer.dispatchEvent('keyup', { key, code, bubbles: true });
  }
}
async function loop(page, mode) {
  page.setDefaultTimeout(10000);
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  assert.match(await page.locator('#preset-summary').textContent(),/E4–F5/);
  const inline = await page.locator('.tug-inline:visible').isVisible();
  assert.equal(await page.getByRole('button',{name:inline ? 'Expand notes' : 'Choose Notes',exact:true}).getAttribute('aria-haspopup'),'dialog');
  await setPacing(page,'Normal');
  await startPractice(page);
  assert.equal(await page.locator('.answers .answer-natural').allTextContents().then(a => a.join('')), 'CDEFGABC');
  assert.equal(await page.locator('h2:focus').count(), 1);
  const seen = new Set([await page.locator('.practice-play .staff').getAttribute('aria-label')]);
  const answer = await expected(page);
  assert.ok(answer);
  await page.keyboard.down(answer.toLowerCase());
  await count(page, 1);
  await readyForAnswer(page);
  await page.keyboard.down(answer.toLowerCase()); // held through feedback must not submit again
  await count(page, 1); await page.keyboard.up(answer.toLowerCase());
  seen.add(await page.locator('.practice-play .staff').getAttribute('aria-label'));
  const wrongFor = await expected(page); const wrong = wrongFor === 'A' ? 'B' : 'A';
  await page.getByRole('button', { name: wrong, exact: true }).first().click();
  await count(page, 2); assert.match(await page.locator('.answer-feedback-announcement').textContent(), new RegExp(`That was ${wrongFor}`));
  // Normal mode now advances misses immediately. Exercise locked input through
  // Pause; note-entry checks separately verify synchronous correct/miss advance.
  await page.getByRole('button', { name: 'Pause', exact: true }).first().click();
  await page.getByRole('button', { name: wrong, exact: true }).first().click({ force: true }); await count(page, 2);
  // A pointer or keyboard event created while paused cannot submit after Resume.
  await page.evaluate(() => { window.oldPress = new KeyboardEvent('keydown', { key: 'a', code: 'KeyA', bubbles: true }); });
  await page.getByRole('button', { name: 'A', exact: true }).first().dispatchEvent('pointerdown', { pointerId: 1 });
  await page.getByRole('button', { name: 'Resume', exact: true }).first().click();
  await readyForAnswer(page);
  await page.getByRole('button', { name: 'A', exact: true }).first().dispatchEvent('click', { detail: 1 }); await count(page, 2);
  await page.evaluate(() => document.dispatchEvent(window.oldPress)); await count(page, 2); await page.keyboard.up('a');
  await page.getByRole('button', { name: 'Pause', exact: true }).first().click();
  await page.keyboard.press('a'); await count(page, 2); assert.equal(await page.locator('.practice-play .staff').isVisible(), false);
  assert.equal(await page.locator('.notes-pause button:focus').textContent(),'Resume');
  const pausedPitch = await page.locator('.practice-play .staff').getAttribute('aria-label');
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('.practice-play button:focus').textContent(),'Pause');
  assert.equal(await page.locator('.practice-play .staff').getAttribute('aria-label'),pausedPitch);
  // Visibility event fixture: browser hidden state is injected; does not claim physical OS/tab acceptance.
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); });
  assert.equal(await page.getByRole('button', { name: 'Resume', exact: true }).first().count(), 1);
  await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
  assert.equal(await page.getByRole('button', { name: 'Resume', exact: true }).first().count(), 1);
  await page.getByRole('button', { name: 'Resume', exact: true }).first().click();
  for (let i = 0; i < 10; i++) {
    const current = await expected(page); seen.add(await page.locator('.practice-play .staff').getAttribute('aria-label'));
    if (i === 6) assert.equal(seen.size, 9);
    await page.keyboard.press(current.toLowerCase());
    if (i < 9) await readyForAnswer(page);
  }
  assert.equal(seen.size, 9);
  await page.waitForFunction(() => document.querySelector('.uno').dataset.pose === 'happy');
  await page.getByRole('button', { name: 'Finish', exact: true }).first().click();
  assert.deepEqual(await page.locator('#result-summary p').allTextContents(), ['11 correct / 12 attempts','Accuracy 92%','Best streak 10']);
  if (inline) {
    const result = page.locator('.tug-outro[open]');
    assert.match(await result.locator('h2:focus').textContent(), /11 of 12 notes/);
    const more = result.getByRole('button',{name:'Round details',exact:true});
    await more.click();
    assert.deepEqual(await result.locator('.outro-details:visible dt').allTextContents(),['Points','Accuracy','Best streak','Average answer','Practice time','Treats']);
    const values = await result.locator('.outro-details dd').allTextContents();
    assert.deepEqual(values.slice(0,3),['10.08','92%','10']);
    assert.equal(values[5],'1');
    await more.click();
  } else assert.equal(await page.locator('h2:focus').textContent(), 'Practice results');
  assert.equal(await page.locator('#practice-result-score').textContent(), '10.08');
  for (const width of [360,768,1280]) {
    await page.setViewportSize({width,height:900});
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true);
    await reviewScreenshot(page, {path:`dist/validation/notes-results-${name}-${width}.png`,fullPage:true});
  }
  if (inline) {
    const result = page.locator('.tug-outro[open]');
    const paper = await result.locator('.tug-paper').boundingBox(), yard = await result.locator('.tug-yard').boundingBox();
    assert.ok(paper.y + paper.height <= yard.y, 'Result notation clears the rope');
  } else {
  const statsBox = await page.locator('.practice-results .practice-result-stats').boundingBox();
  const rewardBox = await page.locator('.practice-results .result-reward').boundingBox();
  assert.ok(statsBox.x + statsBox.width <= rewardBox.x,'Stats sit to the left of Uno on desktop');
  assert.match(await page.locator('.practice-results .result-treats').textContent(), /^1 treat earned this session$/);
  assert.equal(await page.locator('.practice-results .result-uno').getAttribute('alt'), community ? 'Star earned' : 'Uno sitting with a treat');
  }
  async function retry() {
    await practiceResult(page,'Retry').click();
    await page.locator('.practice-results:visible,.tug-outro[open]').waitFor({state:'hidden'});
    await page.locator('.practice-play:visible,.preview-start:visible').waitFor();
    if (await page.locator('.note-preview').isVisible()) await page.locator('.preview-start').click();
    await readyForAnswer(page);
    await count(page,0);
  }
  await retry();
  await lostKeyup(page);
  await page.getByRole('button', { name: 'Finish', exact: true }).first().click();
  await retry();
  await page.getByRole('button', { name: 'Finish', exact: true }).first().click();
  await practiceResult(page, 'Edit setup').click();
  await choosePreset(page,'bass-spaces'); await setPacing(page,'Normal');
  await startPractice(page);
  const bass = await expected(page); await page.keyboard.press(bass.toLowerCase()); await running(page);
  const bad = (await expected(page)) === 'A' ? 'C' : 'A'; await page.keyboard.press(bad.toLowerCase());
  assert.match(await page.locator('.answer-feedback-announcement').textContent(), /That was/);
  assert.equal(await page.locator('.answer:not(:disabled)').first().getAttribute('aria-disabled'), 'false', 'Normal-mode misses immediately enable the next note');
  await running(page); await count(page, 2);
  await page.getByRole('button', { name: 'A', exact: true }).first().focus(); await page.keyboard.press('Space'); await count(page, 3);
  for (const width of [360, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    const sizes = await page.locator('.answer:visible').evaluateAll(buttons => buttons.map(b => ({ w: b.getBoundingClientRect().width, h: b.getBoundingClientRect().height })));
    assert.ok(sizes.every(s => s.w >= 44 && s.h >= 44));
    await reviewScreenshot(page, { path: `dist/validation/notes-${name}-${mode}-${width}.png` });
  }
  // 200% effective viewport, and browser CSS zoom, both must retain usable controls.
  await page.setViewportSize({ width: 640, height: 450 });
  await page.evaluate(() => { document.documentElement.style.zoom = '2'; });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.getByRole('button', { name: 'Finish', exact: true }).first().click();
  await practiceResult(page, 'Edit setup').click();
  await page.evaluate(() => { document.documentElement.style.zoom = ''; });
  const chooser=page.getByRole('button',{name:/^(?:Choose Notes|Change notes|Expand notes)(?: — .+)?$/});
  await page.keyboard.press('Tab');await chooser.focus();assert.notEqual(await chooser.evaluate(node=>getComputedStyle(node).outlineStyle),'none');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.getByRole('button',{name:'Continue',exact:true}).click(); await readyForAnswer(page);
  for (let i = 0; i < 10; i++) { await page.keyboard.press((await expected(page)).toLowerCase()); await running(page); }
  await page.waitForFunction(() => document.querySelector('.uno').dataset.pose === 'happy');
  assert.equal(await page.locator('.uno').evaluate(node => node.getAnimations({ subtree: true }).filter(a => a.playState === 'running').length), 0);
  const beforeCleanup = await page.evaluate(() => ({ ...window.practiceListeners, timers: window.practiceTimers.size }));
  await page.locator('.practice-view').evaluate(node => node.remove());
  await page.waitForFunction(() => window.practiceListeners.keydown === 0 && window.practiceTimers.size === 0);
  const afterCleanup = await page.evaluate(() => ({ ...window.practiceListeners, timers: window.practiceTimers.size }));
  assert.equal(beforeCleanup.keydown, 1); assert.equal(beforeCleanup.keyup, 1); assert.equal(beforeCleanup.timers, 1);
  assert.equal(beforeCleanup.blur, 1); assert.equal(afterCleanup.blur, 0);
  // Practice, its microphone adapter and official Uno's motion player each
  // release their visibility handler. The community buddy does not add one.
  assert.equal(afterCleanup.keyup, 0); assert.equal(afterCleanup.visibilitychange, beforeCleanup.visibilitychange - (community ? 2 : 3));
  assert.deepEqual(errors, []);
  results.push(`${mode}: full Practice, bag coverage, incorrect reveal, duplicate/held/stale pointer rejection, pause/resume, visibility fixture, lost-keyup recovery and repeat rejection for letters/Enter/Space on blur/visibility loss, results/retry/home, 360/768/1280 layouts, 200% zoom, focus, reduced motion and Practice listener/timer cleanup passed`);
}
const instrument = () => {
  window.practiceListeners = { keydown: 0, keyup: 0, visibilitychange: 0, blur: 0 };
  const add = document.addEventListener.bind(document), remove = document.removeEventListener.bind(document);
  document.addEventListener = (type, ...args) => { if (type in window.practiceListeners) window.practiceListeners[type]++; return add(type, ...args); };
  document.removeEventListener = (type, ...args) => { if (type in window.practiceListeners) window.practiceListeners[type]--; return remove(type, ...args); };
  const addWindow = window.addEventListener.bind(window), removeWindow = window.removeEventListener.bind(window);
  window.addEventListener = (type, ...args) => { if (type === 'blur') window.practiceListeners.blur++; return addWindow(type, ...args); };
  window.removeEventListener = (type, ...args) => { if (type === 'blur') window.practiceListeners.blur--; return removeWindow(type, ...args); };
  window.practiceTimers = new Set(); const set = window.setInterval.bind(window), clear = window.clearInterval.bind(window);
  // The application updater has its own long-lived interval. Track the
  // Practice render loop here so its removal does not require stopping updates.
  window.setInterval = (...args) => { const id = set(...args); if (args[1] === 25) window.practiceTimers.add(id); return id; };
  window.clearInterval = id => { window.practiceTimers.delete(id); clear(id); };
};
try {
  await mkdir('dist/validation', { recursive: true });
  const notation = await build({ stdin: { contents: `import { renderStaff } from './src/apps/tunotes/ui/staff.ts'; import { parsePitch, C_MAJOR } from './src/apps/tunotes/domain/notation.ts'; for (const clef of ['treble','bass','alto','tenor']) { const section = document.createElement('section'); const title = document.createElement('h2'); title.textContent = clef + ' — C4'; section.append(title, renderStaff(parsePitch('C4'), clef, C_MAJOR)); document.body.append(section); }`, resolveDir: process.cwd() }, bundle: true, write: false, format: 'iife' });
  const fixture = await browser.newPage({ viewport: { width: 800, height: 620 } });
  await fixture.setContent('<style>body{display:grid;grid-template-columns:1fr 1fr;font:18px sans-serif;color:#262626}svg{width:360px}</style>');
  await fixture.addScriptTag({ content: notation.outputFiles[0].text });
  assert.equal(await fixture.locator('.ledger').count(), 2);
  await reviewScreenshot(fixture, { path: `dist/validation/notes-${name}-clefs.png` }); await fixture.close();
  const hosted = await browser.newContext(); await hosted.addInitScript(instrument); const page = await hosted.newPage(); await page.goto(new URL('/notes/', host.url).href);
  await page.waitForFunction(() => document.querySelector('#offline-status')?.textContent === 'Offline ready');
  await page.evaluate(() => localStorage.setItem('tuno-test-sentinel', 'preserve'));
  host.setAvailable(false); await hosted.setOffline(true); await page.reload(); await loop(page, 'hosted-offline');
  assert.equal(await page.evaluate(() => localStorage.getItem('tuno-test-sentinel')), 'preserve'); await hosted.close();
  if (name === 'chromium') {
    host.setAvailable(true);
    const touch = await browser.newContext({ hasTouch: true, viewport: { width: 390, height: 844 } });
    const offlineUrl = new URL('/notes/', host.url).href;
    await prepareOfflineContext(touch, offlineUrl);
  host.setAvailable(false);
    const p = await touch.newPage(); await p.goto(offlineUrl);
    await startPractice(p);
    await p.getByRole('button', { name: await expected(p), exact: true }).first().tap(); await count(p, 1);
    await p.getByRole('button', { name: 'Finish', exact: true }).first().tap(); assert.match(await p.locator('#result-summary').textContent(), /1 correct \/ 1 attempts/);
    await touch.close(); results.push('Emulated touch Start → answer → Finish passed');
  }
  const release = JSON.parse(await readFile('dist/release.json', 'utf8'));
  await writeFile(`dist/validation/notes-${name}.json`, JSON.stringify({ build: release.apps.tunotes.build, browser: browser.version(), results }, null, 2));
  console.log(results.join('\n'));
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally { await browser.close(); await host.close(); }
