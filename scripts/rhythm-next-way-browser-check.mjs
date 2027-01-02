// The next way to play in Uno234: tap a rhythm you counted, then tap and hold it.
import { captureFailure } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium, firefox, runIsolatedCases } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { Activity, defaultPreferences, presets } from '../src/apps/rhythm-walk/activity.ts';
import { captureRhythm, rhythmAdapter } from '../src/apps/rhythm-walk/sharing.ts';
import { activityUrl } from '../src/shared/sharing/activity-link.ts';

const engine = process.env.TUNO_BROWSER || 'chromium';
const host = await hostBuild();
const browser = await ({ chromium, firefox })[engine].launch(engine === 'chromium'
  ? { args: ['--autoplay-policy=no-user-gesture-required'] } : { firefoxUserPrefs: { 'media.autoplay.default': 0 } });
const output = `dist/validation/rhythm-next-way-${engine}`;
await mkdir(output, { recursive: true });
const report = { passed: false, engine, scenarios: [] };
const errors = [];
const btn = (page, name) => page.getByRole('button', { name, exact: true });
const focused = locator => locator.evaluate(node => node === document.activeElement);
const exerciseId = page => page.locator('.passage:not(.dig-ending *)').getAttribute('data-exercise-id');
const written = page => page.locator('.count-slot:not(.dig-ending *)').allTextContents();
const quarters = '/rhythm/?fixture=quarters';

async function open(path = quarters, { viewport = { width: 1366, height: 650 }, preferences = {}, prepare } = {}) {
  const context = await browser.newContext({ viewport, hasTouch: true });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', error => errors.push(error.message));
  await prepare?.(page);
  await page.addInitScript(saved => {
    if (!localStorage.getItem('tuno.rhythm-walk.preferences.v1')) localStorage.setItem('tuno.rhythm-walk.preferences.v1', saved);
    // The first scheduled click fixes the count-in, so taps can be placed on the audio clock.
    const create = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function (...args) {
      const node = create.apply(this, args), start = node.start.bind(node), context = this;
      node.start = time => {
        window.take ??= { first: time, context };
        return start(time);
      };
      return node;
    };
  }, JSON.stringify({ ...defaultPreferences(), bpm: 180, ...preferences }));
  await page.goto(new URL(path, host.url).href);
  await page.locator('.count-slot:not(.dig-ending *)').first().waitFor({ state: 'attached' });
  await page.evaluate(() => document.fonts.ready);
  return page;
}
const ending = page => page.locator('.dig-ending[open]');
const ways = page => page.locator('.dig-ending .deeper-way[data-way]').evaluateAll(nodes => nodes.map(node => node.dataset.way));
const reaches = (page, state) => page.locator(`.dig-ending[open][data-state=${state}] ${state === 'result' ? '.ending-go' : '.deeper'}`).waitFor({ timeout: 15_000 });
async function count(page, counts = ['1', '2', '3', '4', '1', '2', '3', '4']) {
  await btn(page, 'Counts').click();
  for (const [index, key] of counts.entries()) {
    await page.locator('.count-slot:not(.dig-ending *)').nth(index).focus();
    await page.keyboard.press(key);
  }
  await page.locator('.count-check').click();
}
/** Start with a real key press, then place each tap on the beat. */
async function tap(page, { beats = 8, hold = false, retry = false } = {}) {
  await page.evaluate(() => { window.take = undefined; });
  if (retry) await btn(page, 'Try again').click();
  else { await page.locator('.performance-surface .pad').focus(); await page.keyboard.press('Space'); }
  await page.waitForFunction(() => window.take && window.take.context.currentTime > window.take.first + 4 / 3 + .02);
  await page.evaluate(async ({ beats, hold }) => {
    const pad = document.querySelector('.performance-surface .pad'), { first, context } = window.take;
    // A busy browser's audio clock loses time for good, and the app follows it. Place the taps on
    // the clock as it is now. It moves in jumps, so use the latest edge of several readings.
    let lead = -Infinity;
    for (let i = 0; i < 10; i++) {
      lead = Math.max(lead, context.currentTime * 1000 - performance.now());
      await new Promise(resolve => setTimeout(resolve, 15));
    }
    const send = (type, time) => {
      const event = new KeyboardEvent(type, { code: 'Space', key: ' ', bubbles: true, cancelable: true });
      Object.defineProperty(event, 'timeStamp', { value: (first + 4 / 3 + time + .05) * 1000 - lead });
      pad.dispatchEvent(event);
    };
    for (let beat = 0; beat < beats; beat++) { send('keydown', beat / 3); send('keyup', beat / 3 + (hold ? .28 : .1)); }
  }, { beats, hold });
}
async function readyToTap(page, before, answers) {
  assert.equal(await btn(page, 'Perform').getAttribute('aria-pressed'), 'true');
  assert.equal(await exerciseId(page), before, 'the same exercise');
  assert.deepEqual(await written(page), answers, 'the written answers are kept');
  assert.equal(await page.locator('.performance-surface .pad-action').textContent(), 'Tap to start');
  assert(await page.locator('.performance-surface .pad').isVisible() && await focused(page.locator('.performance-surface .pad')), 'the pad is ready');
  assert.equal(await page.evaluate(() => window.take), undefined, 'nothing starts by itself');
}
/** Choose a way in the dig once the popup listens again after a take. */
async function choose(page, way) {
  await page.waitForFunction(() => !document.querySelector('.ending-stage').inert);
  await page.evaluate(() => { window.take = undefined; });
  await page.locator(`.dig-ending [data-way=${way}]`).click();
  // Uno runs to the button first.
  await ending(page).waitFor({ state: 'detached' });
}
const scenarios = {};
const activity = new Activity({ ...defaultPreferences(), bpm: 180 }, presets.find(f => f.id === 'quarters').score);
const assigned = captureRhythm(activity), link = await activityUrl(new URL('/', host.url).href, rhythmAdapter, assigned);

try {
  scenarios['count, tap, then hold'] = async () => {
    const page = await open();
    await count(page, ['1', '2', '3', '4', '1', '2', '3', '1']);
    await reaches(page, 'result'); assert.deepEqual(await ways(page), [], 'one wrong count offers no other way');
    await page.locator('.ending-go').click();
    assert(await focused(page.locator('.count-slot:not(.dig-ending *)').last())); await page.keyboard.press('4');
    await page.locator('.count-check').click();
    await reaches(page, 'done'); assert.deepEqual(await ways(page), ['tap', 'clap']);
    const id = await exerciseId(page), answers = await written(page);
    await choose(page, 'tap'); await readyToTap(page, id, answers);
    await tap(page, { beats: 3 }); await reaches(page, 'retry');
    assert.deepEqual(await ways(page), ['hear'], 'a take that needs work offers help');
    await page.waitForTimeout(950); await page.locator('.ending-go').click(); await page.locator('.pad-stop').click();
    assert.equal(await ending(page).count(), 0, 'an interrupted take has no result');
    await tap(page, { retry: true }); await reaches(page, 'done');
    assert.deepEqual(await ways(page), ['hold', 'clap']);
    await choose(page, 'hold'); await readyToTap(page, id, answers);
    assert.equal(await page.locator('.play-style-option[data-value=hold]').getAttribute('aria-pressed'), 'true');
    await tap(page, { hold: true }); await reaches(page, 'done');
    assert.equal(await page.locator('[data-way=hold]').getAttribute('aria-label'), 'Tap + Hold again');
  };
  scenarios['practice link'] = async () => {
    // Links made before 2027 may still carry the old choice.
    const page = await open(link + '&invite=tap');
    await count(page); await reaches(page, 'done'); assert.deepEqual(await ways(page), ['tap', 'clap']);
    await choose(page, 'tap'); await tap(page); await reaches(page, 'done');
    assert.deepEqual(await ways(page), ['tap', 'clap'], 'the teacher chose how to respond');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Share activity', exact: true }).click(); await page.locator('.activity-share-qr').first().waitFor();
    const dialog = page.getByRole('dialog', { name: 'Share activity', exact: true });
    assert.equal(await dialog.getByRole('checkbox').count(), 0);
    assert.deepEqual([...new URL(await dialog.locator('.activity-share-url').inputValue()).searchParams.keys()], ['activity']);
  };
  scenarios['Class Mode'] = async () => {
    const page = await open(link, { prepare: async page => {
      await page.addInitScript(() => sessionStorage.setItem('tuno.class.seat', JSON.stringify({ code: 'ABCDEF', role: 'student' })));
      await page.route('**/class-api/**', route => route.fulfill({ json: {} }));
      await page.routeWebSocket('**/class-api/**', socket => socket.send(JSON.stringify({
        role: 'student', name: 'Student', round: 'round', revision: 0, now: Date.now(), open: true, deadline: null, exercise: null,
        classMode: { mode: 'rhythm-practice', activeMs: 0, paused: false, remainingMs: null, warmup: false, independentRhythm: assigned },
      })));
    } });
    assert(await page.getByText('Room ABCDEF').isVisible(), 'joined the class');
    await count(page); await reaches(page, 'done'); assert.deepEqual(await ways(page), []);
    await page.keyboard.press('Escape'); await btn(page, 'Perform').click();
    await tap(page, { beats: 3 }); await reaches(page, 'retry'); assert.deepEqual(await ways(page), [], 'the teacher decides what is played');
  };
  scenarios['lesson preview'] = async () => {
    const page = await open(link + '&lesson=new');
    await count(page); await page.locator('.feedback-snapshot').waitFor();
    assert.equal(await ending(page).count(), 0);
  };
  // Each scenario owns its context. Taps follow each page's own audio clock.
  await runIsolatedCases(Object.keys(scenarios), async name => {
    await scenarios[name]();
    report.scenarios.push(name);
  });
  assert.deepEqual(errors, []);
  report.passed = true;
} catch (error) {
  report.error = String(error?.stack ?? error);
  await captureFailure(browser, error);
  throw error;
} finally {
  await writeFile(`${output}/report.json`, JSON.stringify(report, null, 2));
  await browser.close();
  await host.close();
}
console.log(`Uno234’s next ways to play passed in ${engine}: ${report.scenarios.join(', ')}.`);
