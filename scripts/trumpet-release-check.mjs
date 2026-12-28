// TUNODEVELO-101. Set TUNO_RELEASE_MATRIX=1 for the boundary and busy-page study.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { choosePreset, printedNote } from './notes-setup-helpers.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium';
const matrix = engine === 'chromium' && process.env.TUNO_RELEASE_MATRIX === '1';
const browser = await ({ chromium, firefox })[engine].launch();
const host = await hostBuild();

async function start(page, second) {
  await page.addInitScript(second => {
    localStorage.setItem('tunotes:input-method', 'instrument');
    localStorage.setItem('tunotes:input-instrument', 'trumpet-bb');
    // ShuffledBag pops from [C D E F G]. Both samples pick index 3 of 5,
    // then index 3 (G swapped into F's slot) or 2 (E) of 4.
    Math.random = () => second === 'G4' ? .79 : .65;
  }, second);
  await page.goto(new URL('/notes/', host.url).href);
  // Saving the range would start a round, and that round would use up the first warm-up.
  await choosePreset(page, 'trumpet-bb-starter', false, { commit: false });
  await page.locator('#notes-practice .start-split-main').click();
  const warm = page.locator('.warm-up');
  await warm.waitFor();
  if (await warm.locator('.hand-stage[data-phase="rest"]').count()) await warm.getByRole('button', { name: 'Place them for me' }).click();
  const done = n => page.waitForFunction(n => document.querySelectorAll('.warm-up-note.is-done').length === n, n);
  const keys = page.keyboard;
  await keys.down('j'); await done(1);
  await keys.down('k'); await done(2);
  await keys.up('k'); await keys.up('j'); await done(3);
  await keys.down('j'); await keys.down('l'); await done(4);
  await keys.up('l'); await keys.up('j');
  await warm.getByRole('button', { name: 'Start Practice', exact: true }).click();
  await page.locator('.preview-start:visible, .practice-play:visible').first().waitFor();
  if (await page.locator('.preview-start').isVisible()) await page.locator('.preview-start').click();
  await page.locator('.practice-play .fingering-valve').first().waitFor();
  assert.equal(await printedNote(page), 'F4');
}

// User Timing and renderer Paint events share Chromium's monotonic trace clock.
// A DOM mutation or a requestAnimationFrame callback alone does not prove paint.
function observe(busy) {
  for (const type of ['keydown', 'keyup', 'pointerdown', 'pointerup']) {
    addEventListener(type, () => performance.mark('study-' + type), true);
  }
  const counts = () => document.querySelector('#practice-counts').textContent.match(/\d+ correct \/ \d+ attempts/)[0];
  let score = counts(), staff;
  if (score !== '0 correct / 0 attempts') throw Error(score);
  window.prompts = [];
  function read() {
    const next = document.querySelector('.practice-play .staff');
    if (score !== counts()) {
      score = counts();
      performance.mark('study-' + score);
    }
    if (staff === next) return;
    staff = next;
    // Natural notes on the starter's treble staff, relative to bottom-line E4.
    const y = Number(/translate\(\S+ (\S+)\)/.exec(next.querySelector('.notehead').getAttribute('transform'))[1]);
    const note = 'CDEFG'[(160 - y) / 10] + '4';
    window.prompts.push(note);
    performance.mark('study-prompt-' + window.prompts.length + '-' + note);
    if (window.prompts.length === 2) {
      if (busy) {
        const until = performance.now() + 120;
        while (performance.now() < until) { /* stall before rendering the new staff */ }
      }
      requestAnimationFrame(() => requestAnimationFrame(() => { window.readable = true; }));
    }
  }
  read();
  new MutationObserver(read).observe(document.body, { childList: true, subtree: true });
}

function timeline(events) {
  events.sort((a, b) => a.ts - b.ts);
  const marks = events.filter(e => e.name.startsWith('study-'));
  const down = marks.find(e => e.name.endsWith('down'));
  const thread = events.filter(e => e.pid === down.pid && e.tid === down.tid);
  const timer = thread.find(e => e.name === 'TimerInstall' && e.ts >= down.ts && e.args.data.timeout === 350);
  assert.ok(timer, 'first-valve settle timer');
  const fire = thread.find(e => e.name === 'TimerFire' && e.args.data.timerId === timer.args.data.timerId && e.ts >= timer.ts);
  const prompt = marks.find(e => e.name.startsWith('study-prompt-2'));
  const paint = prompt && thread.find(e => e.name === 'Paint' && e.ts >= prompt.ts);
  const rows = [...marks, { name: 'armed', ts: timer.ts }];
  if (fire) rows.push({ name: 'settle', ts: fire.ts });
  if (paint) rows.push({ name: 'paint', ts: paint.ts });
  console.log(rows.sort((a,b) => a.ts-b.ts).map(e => e.name.replace('study-', '') + '@' + ((e.ts-down.ts)/1000).toFixed(1)).join(' '));
  const up = marks.find(e => e.name.endsWith('up'));
  assert.ok(up && up.ts > down.ts);
  const credit = marks.filter(e => e.name.includes('correct'));
  if (fire) assert.ok(fire.ts <= credit[0].ts && fire.ts <= up.ts);
  if (credit.length > 1) {
    assert.ok(credit[1].ts > paint.ts, 'Open must be painted before credit');
    assert.ok(credit[1].ts - up.ts >= 350000, 'Open requires a settled lift');
    if (up.ts - prompt.ts < 250000) assert.ok(credit[1].ts - prompt.ts >= 950000, 'quick lift leaves reading time');
  }
  return { fire, paint, scores: credit.map(e => e.name) };
}

async function trial(second, touch, busy, hold) {
  console.log({ second, touch, busy, hold });
  const page = await browser.newPage({ hasTouch: touch, serviceWorkers: 'block' });
  page.setDefaultTimeout(10000);
  page.on('pageerror', e => { throw e; });
  await start(page, second);
  // Firefox has no CDP paint trace or held touch. Exercise the same pair
  // with a sustained keyboard press and verify the staff and score sequence.
  if (engine === 'firefox') {
    await page.evaluate(observe, false);
    await page.keyboard.press('j', { delay: hold });
    await page.waitForTimeout(1300);
    const scores = await page.evaluate(() => performance.getEntriesByType('mark')
      .filter(entry => entry.name.startsWith('study-') && entry.name.includes('correct')).map(entry => entry.name));
    return verifyPair(page, second, scores);
  }
  const cdp = await page.context().newCDPSession(page);
  const events = [];
  cdp.on('Tracing.dataCollected', ({ value }) => events.push(...value));
  const box = await page.getByRole('button', { name: 'Valve 1', exact: true }).boundingBox();
  await cdp.send('Tracing.start', { categories: 'blink.user_timing,devtools.timeline' });
  await page.evaluate(observe, busy);
  if (!touch && typeof hold === 'number') await page.keyboard.press('j', { delay: hold });
  else {
    if (touch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.width/2, y: box.y + box.height/2 }] });
    else await page.keyboard.down('j');
    if (hold === 'read') {
      await page.waitForFunction(() => window.readable);
      assert.equal(await printedNote(page), second);
      await page.waitForTimeout(400);
    } else await page.waitForTimeout(hold);
    if (touch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    else await page.keyboard.up('j');
  }
  await page.waitForTimeout(1300);
  const complete = once(cdp, 'Tracing.tracingComplete');
  await cdp.send('Tracing.end');
  await complete;
  const { fire, paint, scores } = timeline(events);
  if (!fire) {
    const prompts = await page.evaluate(() => window.prompts);
    await page.close();
    assert.ok(hold <= 351);
    assert.deepEqual(prompts, ['F4']);
    assert.deepEqual(scores, []);
    return;
  }
  assert.ok(paint);
  await verifyPair(page, second, scores);
}

async function verifyPair(page, second, scores) {
  const prompts = await page.evaluate(() => window.prompts);
  await page.close();
  assert.deepEqual(prompts.slice(0, 2), ['F4', second]);
  const expected = ['study-1 correct / 1 attempts'];
  if (second === 'G4') expected.push('study-2 correct / 2 attempts');
  assert.deepEqual(scores, expected);
}

try {
  for (const busy of matrix ? [false, true] : [false])
    for (const touch of engine === 'chromium' ? [false, true] : [false])
      for (const hold of matrix ? [350, 349, 351, 250, 500, 'read'] : [500])
        for (const second of ['G4', 'E4']) await trial(second, touch, busy, hold);
} finally {
  await browser.close();
  await host.close();
}
