import { toFeedback } from './dig-ending.mjs';
import { captureFailure } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { runIsolatedCases, chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
const engine = process.env.TUNO_BROWSER || 'chromium';
const host = await hostBuild();
const browser = await ({ chromium, firefox })[engine].launch(engine === 'chromium' ? { args: ['--autoplay-policy=no-user-gesture-required'] } : { firefoxUserPrefs: { 'media.autoplay.default': 0 } });
try {
  await runIsolatedCases([
    { width: 390, fixture: 'dense-sixteenths', counts: false },
    { width: 320, fixture: 'dense-sixteenths', counts: true },
    { width: 320, fixture: 'tie-across-bar', counts: true },
    { width: 1440, fixture: 'half', counts: false },
    { width: 1440, fixture: 'half', counts: false, buddy: 'Squirrels', skipMotionEvent: true },
  ], async ({ width, fixture, counts, buddy = 'Uno', skipMotionEvent }) => {
    const page = await browser.newPage({ viewport: { width, height: 844 }, hasTouch: true });
    if (buddy !== 'Uno') await page.addInitScript(id => localStorage.setItem('tuno.buddy.v1', id), buddy);
    if (skipMotionEvent) await page.addInitScript(() => {
      // Reproduce a frame that sees the new preference before its change
      // listener runs. Keep the real media query and the live drawing clock.
      const match = window.matchMedia.bind(window);
      window.matchMedia = query => {
        const result = match(query);
        if (query === '(prefers-reduced-motion: reduce)') {
          result.addEventListener('change', e => e.stopImmediatePropagation(), { once: true });
        }
        return result;
      };
    });
    await page.addInitScript(() => {
      const NativeAudioContext = window.AudioContext;
      window.AudioContext = class extends NativeAudioContext {
        constructor(...args) { super(...args); window.followAudio = this; }
        // The audio clock moves in jumps, so keep the reading the app used instead of taking another.
        get currentTime() { return window.followTime = super.currentTime; }
      };
    });
    // The app opens the audio device before it counts in, which can take a moment.
    const countIn = () => page.getByText('Count-in — release before the start', { exact: true }).waitFor({ state: 'attached' });
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await page.goto(new URL(`/prototypes/rhythm-walk/?fixture=${fixture}`, host.url).href);
    await page.getByRole('button', { name: 'Perform', exact: true }).click();
    await page.locator('.score-tempo input').fill('180');
    if (counts) {
      // Configure the same control in either desktop or mobile presentation.
      await page.getByRole('checkbox', { name: 'Show written counts during performance', exact: true, includeHidden: true }).evaluate(input => {
        input.checked = true; input.dispatchEvent(new Event('change', { bubbles: true }));
      });
    }
    await page.waitForTimeout(150);
    const overflow = await page.locator('.passage-scroll').evaluate(el => el.scrollWidth > el.clientWidth + 1);
    assert.equal(overflow, width < 1000);
    await page.locator('.passage-scroll').evaluate(el => { el.scrollLeft = el.scrollWidth; });
    await page.getByRole('button', { name: 'Performance pad', exact: true }).click();
    await countIn();
    await page.waitForTimeout(200);
    assert.equal(await page.locator('.passage-scroll').evaluate(el => el.scrollLeft), 0, 'Count-in resets to beginning');
    await page.evaluate(() => {
      window.followSamples = [];
      // Sample the rendered score and its transport clock in the same frame.
      // A wall timer can fire twice around a single delayed paint.
      // Playback ends in the app, so stop there too: the page may move once the results appear.
      let started = false;
      const sample = () => {
        const active = document.querySelector('.tap-response').classList.contains('active');
        if (started && !active) return;
        started ||= active;
        const scroll = document.querySelector('.passage-scroll');
        const pad = document.querySelector('.pad').getBoundingClientRect();
        window.followSamples.push({ t: window.followTime * 1000, x: scroll.scrollLeft, page: scrollY, pad: pad.top, overview: parseFloat(document.querySelector('.rhythm-overview-window').style.left), expected: 100 * scroll.scrollLeft / scroll.scrollWidth });
        requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
    if (fixture === 'dense-sixteenths') {
      const pad = await page.getByRole('button', { name: 'Performance pad', exact: true }).boundingBox();
      for (let tap = 0; tap < 24; tap++) {
        await page.waitForTimeout(140);
        await page.mouse.click(pad.x + pad.width / 2, pad.y + pad.height / 2);
      }
    }
    await page.waitForFunction(() => !document.querySelector('.tap-response').classList.contains('active'), null, { timeout: 15000 });
    const samples = await page.evaluate(() => window.followSamples);
    assert.ok(samples.length > 20);
    if (fixture === 'dense-sixteenths') {
      // Four equal 4/4 bars at 180 BPM: barline whitespace must not produce
      // a burst of speed, even while real mouse input arrives on the pad.
      const speed = await page.locator('.notation').first().evaluate(el => el.getBoundingClientRect().width / (4 * 60 / 180));
      assert.ok(samples.every((p, i) => !i || p.x - samples[i - 1].x <= speed * ((p.t - samples[i - 1].t) / 1000 + .04) + 2), 'Live pad clicks and barlines do not accelerate horizontal scrolling');
    }
    assert.ok(samples.every((p, i) => i === 0 || p.x >= samples[i - 1].x - 1), 'Playback follows forward through the score');
    assert.ok(samples.every(p => Math.abs(p.overview - p.expected) < .1), 'Overview tracks viewport');
    assert.ok(samples.every(p => Math.abs(p.page - samples[0].page) < 1 && Math.abs(p.pad - samples[0].pad) < 1), 'Page and pad stay stationary during playback');
    assert.equal(samples.some(p => p.x > 50), overflow, 'Only overflowing notation moves');
    await toFeedback(page);
    const end = await page.locator('.passage-scroll').evaluate(el => el.scrollLeft);
    await page.waitForTimeout(150);
    assert.equal(await page.locator('.passage-scroll').evaluate(el => el.scrollLeft), end, 'Completion stops following');
    await page.getByRole('button', { name: 'Perform', exact: true }).click();
    await page.getByRole('button', { name: 'Try again', exact: true }).click();
    await countIn();
    await page.waitForTimeout(200);
    assert.equal(await page.locator('.passage-scroll').evaluate(el => el.scrollLeft), 0, 'Retry resets scrolling');
    // Freeze only the exposed playback clock, half a second into the music: input must never move the viewport.
    await page.evaluate(() => new Promise(resolve => {
      const audio = window.followAudio, status = document.querySelector('.performance-surface .status');
      let started;
      const freeze = () => {
        const now = audio.currentTime;
        if (status.textContent === 'Performing') started ??= now;
        if (!(now >= started + .5)) { requestAnimationFrame(freeze); return; }
        Object.defineProperty(audio, 'currentTime', { configurable: true, value: now });
        resolve();
      };
      freeze();
    }));
    await page.waitForTimeout(100);
    const viewport = () => page.evaluate(() => ({
      x: document.querySelector('.passage-scroll').scrollLeft,
      page: scrollY, pad: document.querySelector('.pad').getBoundingClientRect().top,
    }));
    const frozen = await viewport();
    const pad = await page.getByRole('button', { name: 'Performance pad', exact: true }).boundingBox();
    const resting = await page.evaluate(() => {
      window.stickTips = () => [...document.querySelectorAll('#performance-panel > .rhythm-drummer svg[data-uno=storybook] .stick-tip')].map(tip => {
        const at = new DOMPoint(tip.cx.baseVal.value, tip.cy.baseVal.value).matrixTransform(tip.getCTM());
        return `${at.x.toFixed(1)},${at.y.toFixed(1)}`;
      }).join(' ');
      return window.stickTips();
    });
    assert.equal(await page.locator('#performance-panel > .rhythm-drummer').getAttribute('data-buddy'), buddy);
    assert.equal(resting.split(' ').length, 2, `${buddy} has two sticks`);
    // Use browser input directly; locator.click can itself scroll the target.
    await page.mouse.click(pad.x + pad.width / 2, pad.y + pad.height / 2);
    await page.keyboard.down('Space');
    if (fixture === 'half') {
      // Compare the live drawing's stick tips with where they rested before this input.
      await page.waitForFunction(rest => window.stickTips() !== rest, resting, { timeout: 2000, polling: 'raf' });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      // Check the visible tips well before the stroke could finish naturally.
      const frames = count => page.evaluate(async count => {
        const seen = [];
        for (let i = 0; i < count; i++) {
          await new Promise(requestAnimationFrame);
          seen.push(window.stickTips());
        }
        return seen;
      }, count);
      assert.equal((await frames(3)).at(-1), resting, 'Reduced motion stops a stroke already under way');
      assert.equal(await page.locator('#performance-panel > .rhythm-drummer svg[data-uno=storybook]').getAttribute('data-stroke'), null, 'The stroke was cancelled');
      const quiet = frames(12);
      await page.mouse.click(pad.x + pad.width / 2, pad.y + pad.height / 2);
      assert.deepEqual([...new Set(await quiet)], [resting], `Reduced motion keeps ${buddy} still`);
      await page.emulateMedia({ reducedMotion: 'no-preference' });
    }
    await page.keyboard.up('Space');
    await page.touchscreen.tap(pad.x + pad.width / 2, pad.y + pad.height / 2);
    await page.waitForTimeout(100);
    assert.deepEqual(await viewport(), frozen, 'Mouse, touch and keyboard input cannot move a frozen playback viewport');
    // Stop may retain focus during capture. Refocusing a partly visible pad must
    // not ask the browser to reveal its entire bounding box.
    await page.getByRole('button', { name: 'Stop', exact: true }).focus();
    await page.evaluate(() => {
      const pad = document.querySelector('.pad');
      window.scrollBy(0, pad.getBoundingClientRect().top + 40);
    });
    const partial = await viewport();
    const partialPad = await page.getByRole('button', { name: 'Performance pad', exact: true }).boundingBox();
    await page.mouse.click(partialPad.x + partialPad.width / 2, Math.max(5, partialPad.y + partialPad.height - 20));
    assert.deepEqual(await viewport(), partial, 'Pointer refocus must not scroll a partially visible pad');
    // Continue from the frozen time. Jumping to the real time could end the round before Stop is pressed.
    await page.evaluate(() => {
      const audio = window.followAudio, frozen = audio.currentTime;
      delete audio.currentTime;
      const behind = audio.currentTime - frozen;
      Object.defineProperty(audio, 'currentTime', { configurable: true, get: () => Reflect.get(Object.getPrototypeOf(audio), 'currentTime', audio) - behind });
    });
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    const stopped = await page.locator('.passage-scroll').evaluate(el => el.scrollLeft);
    await page.waitForTimeout(200);
    assert.equal(await page.locator('.passage-scroll').evaluate(el => el.scrollLeft), stopped, 'Interruption stops following');
    assert.deepEqual(errors, []);
    console.log(`${engine}: ${width}px ${fixture}, ${buddy}, written counts ${counts}: passed`);
    await page.close();
  });
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally { await browser.close(); await host.close(); }
