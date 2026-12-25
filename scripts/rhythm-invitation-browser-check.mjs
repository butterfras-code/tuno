// Invitations in Uno234: tap a rhythm you counted, then tap and hold it.
import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium, firefox, runIsolatedCases } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';
import { Activity, defaultPreferences, presets } from '../src/apps/rhythm-walk/activity.ts';
import { captureRhythm, rhythmAdapter } from '../src/apps/rhythm-walk/sharing.ts';
import { activityUrl } from '../src/shared/sharing/activity-link.ts';

const engine = process.env.TUNO_BROWSER || 'chromium';
const host = await hostBuild();
const browser = await ({ chromium, firefox })[engine].launch(engine === 'chromium'
  ? { args: ['--autoplay-policy=no-user-gesture-required'] } : { firefoxUserPrefs: { 'media.autoplay.default': 0 } });
const output = `dist/validation/rhythm-invitation-${engine}`;
await mkdir(output, { recursive: true });
const report = { passed: false, engine, scenarios: [] };
const errors = [];
const btn = (page, name) => page.getByRole('button', { name, exact: true });
const invite = page => page.locator('.play-invitation');
const focused = locator => locator.evaluate(node => node === document.activeElement);
const exerciseId = page => page.locator('.passage').getAttribute('data-exercise-id');
const written = page => page.locator('.count-slot').allTextContents();
const quarters = '/rhythm/?fixture=quarters';

async function open(path = quarters, { viewport = { width: 1366, height: 650 }, preferences = {}, reducedMotion, prepare } = {}) {
  const context = await browser.newContext({ viewport, hasTouch: true, reducedMotion });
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
        window.take ??= { first: time, audio: context.currentTime, performance: performance.now(), context };
        return start(time);
      };
      return node;
    };
    // Record what a screen reader would be told.
    window.spoken = [];
    document.addEventListener('DOMContentLoaded', () => new MutationObserver(records => {
      for (const { target } of records) {
        const live = (target.nodeType === 1 ? target : target.parentElement)?.closest('.interaction-body > [role=status]');
        if (live?.textContent) window.spoken.push(live.textContent);
      }
    }).observe(document.body, { subtree: true, childList: true, characterData: true }));
  }, JSON.stringify({ ...defaultPreferences(), bpm: 180, ...preferences }));
  await page.goto(new URL(path, host.url).href);
  await page.locator('.count-slot').first().waitFor({ state: 'attached' });
  await page.evaluate(() => document.fonts.ready);
  return page;
}
async function count(page, counts = ['1', '2', '3', '4', '1', '2', '3', '4']) {
  await btn(page, 'Counts').click();
  for (const [index, key] of counts.entries()) {
    await page.locator('.count-slot').nth(index).focus();
    await page.keyboard.press(key);
  }
  await page.locator('.count-check').click();
  await page.locator('.feedback-snapshot:visible').waitFor();
}
/** Start with a real key press, then place each tap on the beat. */
async function tap(page, { beats = 8, hold = false } = {}) {
  await page.evaluate(() => { window.take = undefined; });
  await page.locator('.performance-surface .pad').focus();
  await page.keyboard.press('Space');
  await page.waitForFunction(() => window.take && window.take.context.currentTime > window.take.first + 4 / 3 + .02);
  await page.evaluate(({ beats, hold }) => {
    const pad = document.querySelector('.performance-surface .pad'), { first, audio, performance: anchor } = window.take;
    const send = (type, time) => {
      const event = new KeyboardEvent(type, { code: 'Space', key: ' ', bubbles: true, cancelable: true });
      Object.defineProperty(event, 'timeStamp', { value: anchor + (first + 4 / 3 + time + .015 - audio) * 1000 });
      pad.dispatchEvent(event);
    };
    for (let beat = 0; beat < beats; beat++) { send('keydown', beat / 3); send('keyup', beat / 3 + (hold ? .28 : .1)); }
  }, { beats, hold });
  await page.locator('.feedback-snapshot:visible').waitFor();
}
async function readyToTap(page, before, answers) {
  assert.equal(await btn(page, 'Perform').getAttribute('aria-pressed'), 'true');
  assert.equal(await exerciseId(page), before, 'the same exercise');
  assert.deepEqual(await written(page), answers, 'the written answers are kept');
  assert.equal(await page.locator('.performance-surface .pad-action').textContent(), 'Tap to start');
  assert(await page.locator('.performance-surface .pad').isVisible() && await focused(page.locator('.performance-surface .pad')), 'the pad is ready');
  assert.equal(await page.evaluate(() => window.take), undefined, 'nothing starts by itself');
}
async function offers(page, title, action) {
  assert.equal(await invite(page).count(), 1);
  assert.match(await invite(page).locator('strong').textContent(), title);
  assert.deepEqual(await invite(page).getByRole('button').allTextContents(), [action, 'Not now']);
  assert(await page.getByRole('group', { name: title }).isVisible(), 'the invitation is a named group');
  assert.doesNotMatch(await invite(page).textContent(), /clap|mic/i);
  assert(await page.locator('.exercise-next').isEnabled());
  assert(await focused(page.locator('.feedback-snapshot')), 'the invitation does not take focus');
}
const scenarios = {};
const wantsTap = /wants to hear it!$/, wantsHold = /wants to hear it again!$/;

try {
  scenarios['count, tap, then hold'] = async () => {
    const page = await open();
    await page.evaluate(() => { window.take = undefined; });
    await count(page, ['1', '2', '3', '4', '1', '2', '3', '1']);
    assert.equal(await invite(page).count(), 0, 'one wrong count earns no invitation');
    await count(page);
    await offers(page, wantsTap, 'Now tap it!');
    assert.deepEqual(await page.locator('.control--cta:not(.control--alternative):visible').allInnerTexts(), ['Next exercise'], 'the next exercise keeps the lead');
    await btn(page, 'Counts').click();
    await btn(page, 'Feedback').click();
    assert.equal((await page.evaluate(() => window.spoken)).length, 1, 'announced once');
    const id = await exerciseId(page), answers = await written(page);
    // A held key chooses the invitation without also starting the count-in.
    await btn(page, 'Now tap it!').focus();
    for (let i = 0; i < 4; i++) await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
    await page.waitForTimeout(100);
    await readyToTap(page, id, answers);

    await tap(page, { beats: 3 });
    assert.equal(await invite(page).count(), 0, 'a take that needs work earns no invitation');
    await btn(page, 'Perform').click();
    await btn(page, 'Try again').click();
    await page.locator('.pad-stop').click();
    assert.equal(await invite(page).count(), 0, 'an interrupted take earns no invitation');
    await btn(page, 'Counts').click();
    await btn(page, 'Feedback').click();
    await page.evaluate(() => { window.take = undefined; });
    await btn(page, 'Now tap it!').click();
    await readyToTap(page, id, answers);

    await tap(page);
    await offers(page, wantsHold, 'Try Tap + Hold');
    await page.evaluate(() => { window.take = undefined; });
    await btn(page, 'Try Tap + Hold').click();
    await readyToTap(page, id, answers);
    assert.equal(await page.locator('.play-style-option[data-value=hold]').getAttribute('aria-pressed'), 'true');
    await btn(page, 'Feedback').click();
    assert.match(await page.locator('.feedback-snapshot').textContent(), /Previous completed attempt/, 'the good tap stays in Feedback');
    await btn(page, 'Perform').click();
    await tap(page, { hold: true });
    assert.equal(await invite(page).count(), 0, 'Tap + Hold is the last step');
    await btn(page, 'Counts').click();
    await btn(page, 'Feedback').click();
    assert.equal(await invite(page).count(), 0, 'a rhythm played well is not requested again');
  };

  scenarios['decline'] = async () => {
    const page = await open();
    await count(page);
    const id = await exerciseId(page);
    await btn(page, 'Not now').focus();
    await page.keyboard.press('Enter');
    assert.equal(await invite(page).count(), 0);
    assert.equal(await exerciseId(page), id, 'declining stays on the feedback');
    assert(await focused(page.locator('.feedback-snapshot')), 'focus returns to the feedback');
    await btn(page, 'Counts').click();
    await btn(page, 'Feedback').click();
    assert.equal(await invite(page).count(), 0);
    await btn(page, 'Perform').click();
    await tap(page);
    assert.match(await page.locator('.result-summary').textContent(), /You (matched|kept)/);
    assert.equal(await invite(page).count(), 0, 'one Not now covers the visit');
    await page.reload();
    await btn(page, 'Counts').click();
    await count(page);
    await offers(page, wantsTap, 'Now tap it!');
    // The established keyboard flow: a fresh Enter goes on.
    await page.keyboard.press('Enter');
    assert.notEqual(await exerciseId(page), id);
    assert(await focused(page.locator('.count-slot').first()));
  };

  scenarios['already uses Tap + Hold'] = async () => {
    const page = await open(quarters, { preferences: { mode: 'tap', playStyle: 'hold' } });
    await tap(page, { hold: true });
    assert.equal(await invite(page).count(), 0);
  };

  const activity = new Activity({ ...defaultPreferences(), bpm: 180 }, presets.find(f => f.id === 'quarters').score);
  const assigned = captureRhythm(activity);
  scenarios['shared activity'] = async () => {
    const page = await open(await activityUrl(new URL('/', host.url).href, rhythmAdapter, assigned));
    await count(page);
    assert.equal(await page.locator('.counting-totals strong').textContent(), ' 100%');
    assert.equal(await invite(page).count(), 0);
    await btn(page, 'Perform').click();
    await tap(page);
    assert.equal(await invite(page).count(), 0);
  };

  scenarios['Class Mode'] = async () => {
    const page = await open('/rhythm/', { prepare: async page => {
      await page.addInitScript(() => sessionStorage.setItem('tuno.class.seat', JSON.stringify({ code: 'ABCDEF', role: 'student' })));
      await page.route('**/class-api/**', route => route.fulfill({ json: {} }));
      await page.routeWebSocket('**/class-api/**', socket => socket.send(JSON.stringify({
        role: 'student', name: 'Student', round: 'round', revision: 0, now: Date.now(), open: true, deadline: null, exercise: null,
        classMode: { mode: 'rhythm-practice', activeMs: 0, paused: false, remainingMs: null, warmup: false, independentRhythm: assigned },
      })));
    } });
    assert(await page.getByText('Room ABCDEF').isVisible(), 'joined the class');
    await count(page);
    assert.equal(await page.locator('.counting-totals strong').textContent(), ' 100%');
    assert.equal(await invite(page).count(), 0);
    await btn(page, 'Perform').click();
    await tap(page);
    assert.match(await page.locator('.result-summary').textContent(), /You (matched|kept)/);
    assert.equal(await invite(page).count(), 0);
  };

  scenarios['layout'] = async () => {
    const page = await open(quarters, { reducedMotion: 'reduce' });
    const review = async name => {
      for (const { id, viewport } of viewportProfiles) {
        await page.setViewportSize(viewport);
        await page.waitForTimeout(150);
        const problems = await page.evaluate(() => {
          const box = document.querySelector('.play-invitation').getBoundingClientRect();
          return [
            document.documentElement.scrollWidth > innerWidth && 'page overflow',
            ...[...document.querySelectorAll('.play-invitation button')].map(node => {
              const b = node.getBoundingClientRect();
              return (b.height < 48 || b.left < box.left - 1 || b.right > box.right + 1 || node.scrollWidth > node.clientWidth + 1) && node.textContent;
            }),
          ].filter(Boolean);
        });
        assert.deepEqual(problems, [], `${name} ${id}`);
        await page.evaluate(() => scrollTo(0, 0));
        await reviewScreenshot(page, { path: `${output}/${name}-${id}.png` });
      }
    };
    await count(page);
    await review('tap');
    await btn(page, 'Now tap it!').click();
    await tap(page);
    await review('hold');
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
console.log(`Uno234 invitations passed in ${engine}: ${report.scenarios.join(', ')}.`);
