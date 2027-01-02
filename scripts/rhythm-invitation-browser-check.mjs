// Invitations in Uno234: tap a rhythm you counted, then tap and hold it.
import { toFeedback } from './dig-ending.mjs';
import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium, firefox, runIsolatedCases } from './test-browsers.mjs';
import { hostBuild, prepareOfflineContext } from './test-host.mjs';
import { primaryViewports, viewportProfiles } from './viewport-profiles.mjs';
import { Activity, defaultPreferences, presets } from '../src/apps/rhythm-walk/activity.ts';
import { captureRhythm, hasTapInvitation, rhythmAdapter, withTapInvitation } from '../src/apps/rhythm-walk/sharing.ts';
import { activityUrl, readActivityLink } from '../src/shared/sharing/activity-link.ts';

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

async function open(path = quarters, { viewport = { width: 1366, height: 650 }, preferences = {}, mobile = false, reducedMotion, prepare, offline } = {}) {
  const context = await browser.newContext({ viewport, hasTouch: true, isMobile: mobile && engine === 'chromium', reducedMotion });
  if (offline) await prepareOfflineContext(context, new URL('/rhythm/', host.url).href);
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
/** A lesson preview has no dig. */
const seeFeedback = async page => { await page.locator('.feedback-snapshot:visible, .dig-ending[open]').first().waitFor(); if (await page.locator('.dig-ending[open]').count()) await toFeedback(page); };
async function count(page, counts = ['1', '2', '3', '4', '1', '2', '3', '4']) {
  await btn(page, 'Counts').click();
  for (const [index, key] of counts.entries()) {
    await page.locator('.count-slot').nth(index).focus();
    await page.keyboard.press(key);
  }
  await page.locator('.count-check').click();
  await seeFeedback(page);
}
/** Start with a real key press, then place each tap on the beat. */
async function tap(page, { beats = 8, hold = false } = {}) {
  await page.evaluate(() => { window.take = undefined; });
  await page.locator('.performance-surface .pad').focus();
  await page.keyboard.press('Space');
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
  await seeFeedback(page);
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
const shareDialog = page => page.getByRole('dialog', { name: 'Share activity', exact: true });
const sharePart = (page, name) => shareDialog(page).locator('.activity-share-' + name);
const choice = page => page.getByRole('checkbox', { name: 'Let Uno invite them to tap it', exact: true });
/** Open the share screen, optionally change the choice, and return the link once its QR code is ready. */
async function shareLink(page, change) {
  await page.getByRole('button', { name: 'Share activity', exact: true }).click();
  await sharePart(page, 'qr').waitFor();
  if (change) {
    const before = await sharePart(page, 'qr').getAttribute('src');
    await change(choice(page));
    await page.waitForFunction(before => document.querySelector('.activity-share-qr').src !== before, before);
  }
  return sharePart(page, 'url').inputValue();
}
const closeShare = page => page.getByRole('button', { name: 'Close', exact: true }).click();
const scenarios = {};
const wantsTap = /wants to hear it!$/, wantsHold = /wants to hear it again!$/;

try {
  for (const correct of [false, true]) {
    scenarios[correct ? 'phone after Edit Counts' : 'phone first try'] = async () => {
      const page = await open(quarters, { mobile: true, viewport: primaryViewports.find(p => p.id === 'phone').viewport,
        preferences: { preset: 'quarters', bpm: 92 } });
      const settings = () => page.evaluate(() => {
        const { mode, ...saved } = JSON.parse(localStorage.getItem('tuno.rhythm-walk.preferences.v1'));
        return saved;
      });
      const id = await exerciseId(page);
      if (correct) {
        await count(page, ['1', '2', '3', '4', '1', '2', '1', '1']);
        await btn(page, 'Edit Counts').tap();
        assert(await focused(page.locator('.count-slot').nth(6)));
        await page.keyboard.press('3');
        await page.locator('.count-slot').last().focus();
        await page.keyboard.press('4');
        await page.locator('.count-check').tap(); await toFeedback(page);
      } else await count(page);
      await offers(page, wantsTap, 'Now tap it!');
      const answers = await written(page), before = await settings();
      await page.evaluate(() => {
        window.mic = false;
        navigator.mediaDevices.getUserMedia = async () => { window.mic = true; throw Error('Unexpected microphone'); };
        document.addEventListener('click', event => window.actions.push(event.target.textContent), true);
      });
      for (const method of ['touch', 'Perform', 'mouse', 'keyboard', 'programmatic']) {
        const target = btn(page, method === 'Perform' ? 'Perform' : 'Now tap it!');
        await page.evaluate(() => {
          window.take = undefined;
          window.actions = [];
        });
        // Keep the original screen coordinate. Locator actions can retry or scroll past a miss.
        const point = await target.evaluate(node => {
          const { x, y, width, height } = node.getBoundingClientRect();
          return { x: Math.round(x + width / 2), y: Math.round(y + height / 2) };
        });
        for (const delay of [0, 50, 250]) {
          if (delay) await page.waitForTimeout(delay);
          const sample = await target.evaluate((node, { x, y }) => {
            const hit = document.elementFromPoint(x, y);
            return { matched: node.contains(hit), hit: hit?.className, scrollY, focus: document.activeElement.className,
              animations: node.getAnimations().length, height: innerHeight,
              bottomPadding: getComputedStyle(node.closest('.shared-interaction')).paddingBottom };
          }, point);
          (report.samples ??= []).push({ correct, method, point, sample });
          assert(sample.matched, JSON.stringify({ method, point, sample }));
        }
        if (method === 'mouse') await page.mouse.click(point.x, point.y);
        else if (method === 'keyboard') { await target.focus(); await page.keyboard.press('Enter'); }
        else if (method === 'programmatic') await target.evaluate(node => node.click());
        else await page.touchscreen.tap(point.x, point.y);
        await page.waitForTimeout(100);
        assert.deepEqual(await page.evaluate(() => window.actions), [method === 'Perform' ? 'Perform' : 'Now tap it!']);
        assert.equal(await page.evaluate(() => window.mic), false);
        assert.deepEqual(await settings(), before);
        if (method === 'Perform') assert.equal(await btn(page, 'Perform').getAttribute('aria-pressed'), 'true');
        else await readyToTap(page, id, answers);
        await btn(page, 'Counts').tap();
        await btn(page, 'Feedback').tap();
      }
      await btn(page, 'Not now').tap();
      assert(await focused(page.locator('.feedback-snapshot')));
      assert.equal(await invite(page).count(), 0);
    };
  }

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

  const plainLink = await activityUrl(new URL('/', host.url).href, rhythmAdapter, assigned);
  const opensAssigned = async url => assert.deepEqual(await readActivityLink(url, rhythmAdapter), { kind: 'loaded', value: assigned });
  scenarios['teacher shares the tap invitation'] = async () => {
    const page = await open();
    // Browsers may compress the same activity differently, so compare within this one.
    const plain = await shareLink(page);
    await opensAssigned(plain);
    assert.deepEqual([...new URL(plain).searchParams.keys()], ['activity'], 'off by default, with today’s link');
    assert.equal(await choice(page).isChecked(), false);
    assert.match(await choice(page).evaluate(node => document.getElementById(node.getAttribute('aria-describedby')).textContent), /every count right/);
    await closeShare(page);
    const link = await shareLink(page, async box => { await box.focus(); await page.keyboard.press('Space'); });
    assert.equal(link, withTapInvitation(plain));
    assert.equal(await sharePart(page, 'status').textContent(), 'Link and QR code updated.');
    await page.addScriptTag({ path: createRequire(import.meta.url).resolve('jsqr') });
    const scanned = () => sharePart(page, 'qr').evaluate(async img => {
      await img.decode();
      const canvas = Object.assign(document.createElement('canvas'), { width: img.naturalWidth, height: img.naturalHeight }), ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      return window.jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)?.data;
    });
    assert.equal(await scanned(), link, 'the QR code carries the choice');
    assert.equal(await sharePart(page, 'download').getAttribute('href'), await sharePart(page, 'qr').getAttribute('src'));
    await closeShare(page);
    assert.equal(await shareLink(page, box => box.tap()), plain, 'turning it off restores today’s link');
    assert.equal(await scanned(), plain);
    await closeShare(page);
    assert.equal(await shareLink(page, box => box.click()), link);
    await closeShare(page);
    await btn(page, 'Perform').click();
    assert(!new URL(await shareLink(page)).searchParams.has('invite'), 'a Perform link never carries it');
    assert.equal(await choice(page).count(), 0);
    await closeShare(page);
    await btn(page, 'Counts').click();

    // Settings links and other apps keep their share screens.
    await btn(page, 'Counting style').click();
    await btn(page, 'Share settings').click();
    await page.locator('#settings-view-dialog .activity-share-qr').waitFor();
    assert.equal(await choice(page).count(), 0);
    for (const path of ['/tune/', '/notes/']) {
      await page.goto(new URL(path, host.url).href);
      await shareLink(page);
      assert.equal(await sharePart(page, 'choice').count(), 0, path);
    }
  };

  scenarios['shared activity with the tap invitation'] = async () => {
    const page = await open(withTapInvitation(plainLink));
    await count(page, ['1', '2', '3', '4', '1', '2', '3', '1']);
    assert.equal(await invite(page).count(), 0, 'one wrong count earns no invitation');
    await count(page);
    await offers(page, wantsTap, 'Now tap it!');
    assert.equal((await page.evaluate(() => window.spoken)).length, 1, 'announced once');
    const id = await exerciseId(page), answers = await written(page);
    await page.evaluate(() => { window.take = undefined; });
    await btn(page, 'Now tap it!').tap();
    await readyToTap(page, id, answers);
    await tap(page);
    assert.match(await page.locator('.result-summary').textContent(), /You (matched|kept)/);
    assert.equal(await invite(page).count(), 0, 'the teacher agreed only to tapping');

    await page.reload();
    await count(page);
    await offers(page, wantsTap, 'Now tap it!');
    await btn(page, 'Not now').click();
    assert.equal(await invite(page).count(), 0);
    assert(await focused(page.locator('.feedback-snapshot')));
    await btn(page, 'Counts').click();
    const reshared = await shareLink(page);
    await opensAssigned(reshared);
    assert(hasTapInvitation(reshared), 'sharing again starts from the opened link');
    assert(await choice(page).isChecked());
    await closeShare(page);
    await page.getByRole('link', { name: 'Leave shared activity' }).click();
    await page.waitForURL(url => !url.search);
    assert.equal(await shareLink(page).then(url => new URL(url).searchParams.has('invite')), false, 'leaving clears the choice');
  };

  scenarios['tap invitation offline'] = async () => {
    const page = await open(withTapInvitation(plainLink), { offline: true });
    for (let visit = 0; visit < 2; visit++) {
      await count(page);
      await offers(page, wantsTap, 'Now tap it!');
      await page.reload();
    }
  };

  scenarios['ignored tap invitations'] = async () => {
    for (const extra of ['&invite=', '&invite=hold', '&invite=tap&invite=tap']) {
      const page = await open(plainLink + extra);
      await count(page);
      assert.equal(await page.locator('.counting-totals strong').textContent(), ' 100%');
      assert.equal(await invite(page).count(), 0, extra);
    }
    const perform = captureRhythm(new Activity({ ...defaultPreferences(), bpm: 180, mode: 'tap' }, presets.find(f => f.id === 'quarters').score));
    const page = await open(withTapInvitation(await activityUrl(new URL('/', host.url).href, rhythmAdapter, perform)));
    await count(page);
    assert.equal(await invite(page).count(), 0, 'a Perform link has no counts to finish');
    // Preparing a lesson keeps the share screen and Feedback as they were.
    const lesson = await open(withTapInvitation(plainLink) + '&lesson=new');
    await count(lesson);
    assert.equal(await invite(lesson).count(), 0, 'lessons are unchanged');
    await shareLink(lesson);
    assert.equal(await choice(lesson).count(), 0);
  };

  scenarios['Class Mode'] = async () => {
    const page = await open(withTapInvitation(plainLink), { prepare: async page => {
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
  scenarios['share layout'] = async () => {
    const page = await open(quarters, { reducedMotion: 'reduce' });
    await shareLink(page, box => box.click());
    for (const { id, viewport } of viewportProfiles) {
      await page.setViewportSize(viewport);
      await page.waitForTimeout(100);
      const row = sharePart(page, 'choice');
      await row.scrollIntoViewIfNeeded();
      const box = await row.boundingBox();
      assert(box.height >= 48 && box.x >= 0 && box.x + box.width <= viewport.width, `share choice ${id}`);
      assert(await shareDialog(page).evaluate(node => node.scrollWidth <= node.clientWidth + 1), `share overflow ${id}`);
      await shareDialog(page).evaluate(node => { node.scrollTop = 0; });
      await reviewScreenshot(page, { path: `${output}/share-${id}.png` });
    }
    await closeShare(page);
    const student = await open(withTapInvitation(plainLink), { reducedMotion: 'reduce' });
    await count(student);
    for (const { id, viewport } of primaryViewports) {
      await student.setViewportSize(viewport);
      await student.waitForTimeout(150);
      assert(await student.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `link offer overflow ${id}`);
      await reviewScreenshot(student, { path: `${output}/link-tap-${id}.png` });
    }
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
