// One Uno234 visit on a device whose sound delay changes between takes. Input is simulated touch.
import { toFeedback } from './dig-ending.mjs';
import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { workers } from './journeys/workers.mjs';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { primaryViewports } from './viewport-profiles.mjs';
import { defaultPreferences } from '../src/apps/rhythm-walk/activity.ts';

const engine = process.env.TUNO_BROWSER || 'chromium';
const host = await hostBuild();
const launch = () => ({ chromium, firefox })[engine].launch(engine === 'chromium'
  ? { args: ['--autoplay-policy=no-user-gesture-required'] } : { firefoxUserPrefs: { 'media.autoplay.default': 0 } });
const output = `dist/validation/rhythm-delay-${engine}`;
await mkdir(output, { recursive: true });
const errors = [], takes = [], lastTake = new WeakMap();
const btn = (page, name) => page.getByRole('button', { name, exact: true });
const saved = page => page.evaluate(() => JSON.parse(sessionStorage.getItem('tuno.rhythm-walk.timing.v1')));
const summary = page => page.locator('.result-summary').textContent();

async function open(browser, { viewport = { width: 390, height: 844 }, stall = 0, steady = false, preferences = {}, fixture = 'quarters' } = {}) {
  const context = await browser.newContext({ viewport, hasTouch: true });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(({ saved, stall, steady }) => {
    if (!localStorage.getItem('tuno.rhythm-walk.preferences.v1')) localStorage.setItem('tuno.rhythm-walk.preferences.v1', saved);
    // Optionally hold the audio clock still for a moment in the count-in of the first take.
    const clock = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'currentTime');
    let from = Infinity;
    // Optionally run the audio clock evenly. A real one moves in jumps, and the app pairs it with touches only to within 40 ms.
    const paired = new WeakMap(), now = () => performance.now() / 1000;
    const even = context => {
      const t = clock.get.call(context);
      if (!steady || context.state !== 'running') return t;
      if (!paired.has(context)) paired.set(context, t - now());
      return paired.get(context) + now();
    };
    const read = context => { const t = even(context); return t < from ? t : Math.max(from, t - stall); };
    window.steadyClock = steady;
    Object.defineProperty(BaseAudioContext.prototype, 'currentTime', { ...clock, get() { return read(this); } });
    const create = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function (...args) {
      const node = create.apply(this, args), start = node.start.bind(node), context = this;
      node.start = time => {
        window.take ??= { first: time, context };
        if (stall && from === Infinity) from = context.currentTime + .3;
        return start(time);
      };
      return node;
    };
  }, { saved: JSON.stringify({ ...defaultPreferences(), bpm: 180, ...preferences }), stall, steady });
  await page.goto(new URL('/rhythm/?fixture=' + fixture, host.url).href);
  await page.locator('.count-slot').first().waitFor({ state: 'attached' });
  await page.evaluate(() => document.fonts.ready);
  return page;
}
/** Start with a real tap, then press in real time, `delay` after each click on the audio clock. */
async function play(page, delay, { hold = false, start = true, bpm = 180, at = [0, 1, 2, 3, 4, 5, 6, 7], ends, late } = {}) {
  await page.evaluate(() => { window.take = undefined; });
  if (start) await page.locator('.performance-surface .pad').tap();
  else await btn(page, 'Try again').tap();
  await page.waitForFunction(() => window.take).catch(async error => { throw Error('The take did not start: ' + await page.locator('.tap-response').innerText() + ' | ' + await page.evaluate(() => document.hasFocus() + ' ' + document.activeElement?.className), { cause: error }); });
  await page.evaluate(async ({ delay, hold, at, bpm, ends, late }) => {
    const pad = document.querySelector('.performance-surface .pad'), { first, context } = window.take, beat = 60 / bpm;
    pad.setPointerCapture = () => {}; // Synthetic pointers cannot be captured.
    const wait = time => new Promise(resolve => { const poll = setInterval(() => { if (context.currentTime >= time) { clearInterval(poll); resolve(); } }, 4); });
    // A real touch carries the time it happened, even when a busy page hears about it late. With an even clock, so does this one.
    const send = (type, time) => {
      const event = new PointerEvent(type, { pointerId: 9, pointerType: 'touch', button: 0, bubbles: true, cancelable: true });
      if (window.steadyClock && time !== undefined) Object.defineProperty(event, 'timeStamp', { value: performance.now() - (context.currentTime - time) * 1000 });
      pad.dispatchEvent(event);
    };
    for (const [i, n] of at.entries()) {
      const click = first + (4 + n) * beat + delay;
      await wait(click); send('pointerdown', click);
      // `late` replaces the last release: something else happens that long after the written end.
      if (late && i === at.length - 1) {
        await wait(first + (4 + ends[i]) * beat + late.after);
        window.stillPlaying = document.querySelector('.tap-response').classList.contains('active');
        if (late.action === 'stop') document.querySelector('.pad-stop').click();
        if (late.action === 'blur') window.dispatchEvent(new Event('blur'));
        window.closedAtOnce = !document.querySelector('.tap-response').classList.contains('active');
        await new Promise(resolve => { const poll = setInterval(() => { if (!document.querySelector('.tap-response').classList.contains('active')) { clearInterval(poll); resolve(); } }, 4); });
        window.closedAfter = context.currentTime - (first + (4 + ends[i]) * beat);
        send('pointerup');
        return;
      }
      const release = ends ? first + (4 + ends[i]) * beat + delay : click + (hold ? .8 : .3) * beat;
      await wait(release); send('pointerup', release);
    }
  }, { delay, hold, at, bpm, ends, late });
  await toFeedback(page);
  const offset = await saved(page);
  const take = { delay, hold, offset: offset?.seconds, summary: await summary(page) };
  takes.push(take);
  lastTake.set(page, take);
  return offset;
}
async function scored(page, { exact = false } = {}) {
  const take = lastTake.get(page);
  assert.match(take.summary, /You (kept|matched)/, JSON.stringify(take));
  // A tempo compliment alone can hide an ungraded rhythm. The five-note
  // fixture also supplies exact touch timestamps, even at the release cutoff.
  take.grade = await page.locator('.feedback-snapshot:visible .rhythm-grade').innerText();
  if (exact) assert.equal(take.grade, 'Rhythm accuracy 100%', JSON.stringify(take));
  else assert.match(take.grade, /^Rhythm accuracy (?:9\d|100)%$/, JSON.stringify(take));
}

const scenarios = {
  'count, tap, hold and retries while the delay moves': async browser => {
    // At 120 BPM a 180 ms change is under half a beat. At 180 it could also be playing off the beat.
    const page = await open(browser, { preferences: { bpm: 120 } });
    await btn(page, 'Counts').click();
    for (const [i, key] of ['1', '2', '3', '4', '1', '2', '3', '4'].entries()) { await page.locator('.count-slot').nth(i).focus(); await page.keyboard.press(key); }
    await page.locator('.count-check').click(); await page.locator('.dig-ending [data-way=tap]').tap({ timeout: 15_000 });
    await page.locator('.dig-ending[open]').waitFor({ state: 'detached' });
    const corrected = async (delay, options = {}) => {
      const offset = await play(page, delay, { bpm: 120, ...options });
      await scored(page);
      assert.ok(offset && Math.abs(offset.seconds - delay) < .05, JSON.stringify(lastTake.get(page)));
    };
    await corrected(.02);
    await btn(page, 'Perform').tap(); await page.locator('.play-style-option[data-value=hold]').tap();
    for (const delay of [.2, .02, .2]) await corrected(delay, { hold: true, start: false });
  },
  'a last note held to its end keeps its release when the sound is late': async browser => {
    // Five sounds, too few to have been measured before. The last quarter ends 320 ms after the written end.
    // That has to be past the usual 300 ms and under the 350 ms a short take may correct, so the clock runs evenly here.
    const five = { bpm: 100, hold: true, delay: .32, at: [0, 2, 3, 5, 7], ends: [1.8, 2.8, 4.8, 6.8, 8] };
    const open100 = () => open(browser, { steady: true, fixture: 'tie-across-bar', preferences: { mode: 'tap', playStyle: 'hold', bpm: 100 } });
    const evidence = async page => {
      await btn(page, 'Perform').tap();
      await page.locator('.timing-evidence > summary').tap();
      return page.locator('.timing-evidence').textContent();
    };
    const page = await open100();
    await play(page, five.delay, five);
    await scored(page, { exact: true });
    const text = await evidence(page);
    assert.match(text, /this take uses its own measurement/);
    assert.doesNotMatch(text, /no release observed/);
    // Past the usual end the take was finished before this change too, so nothing now interrupts it.
    for (const action of ['stop', 'blur', 'nothing']) {
      const page = await open100();
      await play(page, five.delay, { ...five, late: { action, after: .42 } });
      const waited = await page.evaluate(() => ({ stillPlaying: window.stillPlaying, closedAtOnce: window.closedAtOnce, closedAfter: window.closedAfter }));
      lastTake.get(page).late = { action, ...waited };
      assert(waited.stillPlaying, 'the pad waits for the release: ' + JSON.stringify(waited));
      // Without a release, recording closes 300 ms after the corrected ending. Scoring then takes a moment.
      assert.equal(waited.closedAtOnce, action !== 'nothing', action);
      assert(waited.closedAfter < 1, action + ' ' + JSON.stringify(waited));
      await scored(page, { exact: true });
      const text = await evidence(page);
      assert.match(text, /no release observed/, action);
      assert.doesNotMatch(text, /not graded/, action);
    }
  },
  'an unscored take points to the timing check': async browser => {
    const page = await open(browser, { preferences: { mode: 'tap' } });
    const at = [0, .5, 1, 1.5, 2, 2.5, 3, 3.5];
    await play(page, 0, { at });
    assert.equal(await summary(page), 'We couldn’t line up your taps with the sound.');
    assert.doesNotMatch(await page.locator('.performance-guide').textContent(), /one tap for each/);
    assert.equal(await page.locator('.result-suggestion').textContent(), 'Listen to the count-in. Try again with that beat.');
    assert.equal(await page.locator('.timing-adjustment').count(), 0);
    const check = btn(page, 'Check timing');
    const review = async prefix => {
      for (const { id, viewport } of [...primaryViewports, { id: 'narrow', viewport: { width: 320, height: 568 } }]) {
        await page.setViewportSize(viewport);
        await check.scrollIntoViewIfNeeded();
        const box = await check.boundingBox();
        assert(box.height >= 44 && box.x >= 0 && box.x + box.width <= viewport.width, id);
        const retry = await btn(page, 'Try again').boundingBox(), text = await page.locator('.performance-guide .feedback-guide').boundingBox();
        const apart = (a, b) => a.x + a.width <= b.x + 1 || b.x + b.width <= a.x + 1 || a.y + a.height <= b.y + 1 || b.y + b.height <= a.y + 1;
        assert(apart(box, retry) && apart(box, text) && apart(retry, text), id + ' overlap');
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), id + ' overflow');
        await reviewScreenshot(page, { path: `${output}/${prefix}${id}.png` });
      }
    };
    await review('');
    await btn(page, 'Perform').tap();
    await btn(page, 'Feedback').tap();
    assert.equal(await page.locator('.result-suggestion').textContent(), 'Listen to the count-in. Try again with that beat.');
    await play(page, 0, { at, start: false });
    assert.equal(await page.locator('.result-suggestion').textContent(), 'Sound can arrive late on some phones and headphones. Choose “Check timing” to test it.');
    await review('repeat-');
    await check.focus();
    await page.keyboard.press('Enter');
    await page.locator('.timing-dialog[open]').waitFor();
    await btn(page, 'Close timing setup').tap();
    assert(await page.locator('.performance-surface .pad').evaluate(node => node === document.activeElement), 'the pad is ready afterwards');
    assert.equal(await page.locator('.performance-surface .pad-action').textContent(), 'Tap to start');
    await page.reload();
    await play(page, 0, { at });
    assert.equal(await page.locator('.result-suggestion').textContent(), 'Listen to the count-in. Try again with that beat.');
  },
  'a wrong saved offset is measured again and replaced': async browser => {
    const page = await open(browser, { preferences: { mode: 'tap', playStyle: 'hold', bpm: 100 } });
    await page.evaluate(() => sessionStorage.setItem('tuno.rhythm-walk.timing.v1', JSON.stringify({ version: 1, seconds: .32, input: 'pointer', method: 'estimated', samples: 8, spread: .02 })));
    await page.reload();
    const offset = await play(page, .1, { hold: true, bpm: 100 });
    await scored(page);
    assert(Math.abs(offset.seconds - .1) < .05, JSON.stringify(offset));
    await btn(page, 'Perform').tap();
    await page.locator('.timing-evidence > summary').tap();
    assert.match(await page.locator('.timing-evidence').textContent(), /this take was measured and the new offset saved/);
  },
  'an audio stall in the count-in does not become a delay': async browser => {
    const page = await open(browser, { stall: .2, preferences: { mode: 'tap', bpm: 100 } });
    const offset = await play(page, .06, { bpm: 100 });
    await scored(page);
    assert(offset && Math.abs(offset.seconds - .06) < .08, 'saved ' + JSON.stringify(offset));
    await play(page, .06, { hold: true, bpm: 100, start: false });
    await scored(page);
  },
  'steady displaced taps disclose the correction only in See details': async browser => {
    const page = await open(browser, { preferences: { mode: 'tap', bpm: 100 } });
    const offset = await play(page, .22, { bpm: 100 });
    await scored(page);
    assert(Math.abs(offset.seconds - .22) < .05);
    const details = page.locator('.treat-details');
    const note = details.locator('.timing-adjustment');
    assert.equal(await page.locator('.performance-guide .timing-adjustment').count(), 0);
    assert.equal(await page.locator('.timing-adjustment').count(), 1);
    assert.equal(await note.textContent(), 'Timing adjusted to match the beat.');
    assert.equal(await note.isVisible(), false);
    await details.locator('summary').tap();
    for (const { id, viewport } of primaryViewports) {
      await page.setViewportSize(viewport);
      await details.scrollIntoViewIfNeeded();
      assert(await note.isVisible());
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), id + ' overflow');
      await reviewScreenshot(page, { path: `${output}/adjusted-${id}.png` });
    }
    await details.locator('summary').tap();
    assert.equal(await note.isVisible(), false);
    await btn(page, 'Perform').tap();
    await page.locator('.timing-evidence > summary').tap();
    assert((await page.locator('.timing-evidence').innerText()).includes(`${Math.round(offset.seconds * 1000)} ms timing offset`));
  },
};
let passed = false;
try {
  const only = process.env.TUNO_SCENARIO;
  // One visit per browser at a time. Sharing a browser can blur a pad mid-take.
  // The scheduler still reserves the whole machine for the two engines together.
  const visits = Object.entries(scenarios).filter(([name]) => !only || name.startsWith(only));
  assert.ok(visits.length, 'Unknown delay scenario: ' + only);
  const size = Math.max(1, Math.min(3, Math.floor(availableParallelism() / 6)));
  await workers(visits.map(([name, visit]) => ({ name, async run(browser) {
    try { await visit(browser); }
    catch (error) { await captureFailure(browser, error); throw error; }
    finally { await Promise.all(browser.contexts().map(context => context.close())); }
  } })), launch, { size });
  assert.deepEqual(errors, []);
  passed = true;
} finally {
  await writeFile(`${output}/report.json`, JSON.stringify({ passed, engine, input: 'simulated touch', takes, errors }, null, 2));
  await host.close();
}
console.log(engine, 'changing sound delay passed');
