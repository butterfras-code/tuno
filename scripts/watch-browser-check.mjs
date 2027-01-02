/** The Watch player: every journey as a viewer sees it, and everything a viewer can do about it.
 * scripts/journeys-browser-check.mjs performs the same journeys in the ordinary apps. WATCH=sound,layouts runs some sections. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { misfits } from '../studio/commentary/fit.js';
import { bannerOf, commentary, greet, welcome } from '../src/official/watch/booth/commentary.ts';
import { areas, journeyById } from '../src/watch/catalog.ts';
import { community } from './built-brand.mjs';
import { catalog, playlist } from './journeys/built-catalog.mjs';
import { saved, watchHost } from './journeys/front.mjs';
import { performJourney } from './journeys/runner.mjs';
import { workers } from './journeys/workers.mjs';
import { chromium, firefox } from './test-browsers.mjs';
import { reviewScreenshot } from './verification-screenshots.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium', only = process.env.WATCH?.split(',');
const evidence = `dist/validation/watch-${engine}`;
await mkdir(evidence, { recursive: true });
const usual = { viewport: { width: 1366, height: 768 } };
const profile = id => { const { viewport, hasTouch } = viewportProfiles.find(item => item.id === id); return { viewport, hasTouch }; };
const front = await watchHost();
const { origin } = front, home = origin + '/watch/';

/** A viewer's page. It hears what the frames tell the player and notes which journey said it. */
async function viewer(browser, options = usual, { expectErrors = false, anyOrder = false } = {}) {
  const context = await browser.newContext(options), page = await context.newPage();
  const errors = [], requests = [];
  page.setDefaultTimeout(8000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('websocket', socket => errors.push('A socket opened: ' + socket.url()));
  page.on('request', request => requests.push(request));
  // The Tour is shuffled. The checks hold it in the catalog's order, except the one that is about the shuffling.
  if (!anyOrder) await page.addInitScript(() => { if (self === parent) Math.random = () => 1 - 2 ** -53; });
  await page.addInitScript(() => {
    if (self !== parent) return;
    window.heard = [];
    addEventListener('message', event => {
      const frame = [...document.querySelectorAll('iframe')].find(item => item.contentWindow === event.source);
      const journey = frame ? new URL(frame.src).searchParams.get('journey') : 'a frame that is gone';
      window.heard.push({ journey, ...event.data, said: event.data.milestone ?? event.data.watch });
      // Hold the picture exactly where it is when a comparison asks for it.
      if (window.holdAt === event.data.milestone && window.holdAt) document.querySelector('#play').click();
    });
    // Every line the announcers give, as it appears. On a busy computer a short one can pass between two looks from outside.
    window.announced = [];
    new MutationObserver(() => {
      const booth = document.querySelector('#interlude'), bubble = booth?.querySelector('.broadcast-line'), line = bubble?.lastElementChild.textContent.replaceAll('\u2060', '');
      if (line && line !== window.announced.at(-1)?.line) window.announced.push({ line, title: booth.querySelector('strong')?.textContent, away: document.body.classList.contains('away') });
    }).observe(document, { subtree: true, childList: true, attributeFilter: ['data-speaker'] });
  });
  return { context, page, errors, requests, async close() { if (!expectErrors) assert.deepEqual(errors, []); await context.close(); } };
}
const heard = (page, journey, said, timeout = 12_000) => page.waitForFunction(([journey, said]) =>
  window.heard.some(item => item.journey === journey && item.said === said), [journey, said], { timeout }).catch(async error => {
  throw Error(`${journey} never said ${said}: ${JSON.stringify((await page.evaluate(() => window.heard)).slice(-6))}`, { cause: error });
});
const onScreen = (page, journey, timeout = 12_000) => page.waitForFunction(id => {
  const frame = document.querySelector('iframe.ready');
  return frame && new URL(frame.src).searchParams.get('journey') === id;
}, journey, { timeout });
const marked = page => page.locator('#film .shot[aria-current=true]').getAttribute('data-journey');
const away = page => page.evaluate(() => document.body.classList.contains('away'));
const settles = (page, value, timeout = 9000) => page.waitForFunction(value => document.body.classList.contains('away') === value, value, { timeout });
let nudge = 0;
/** Someone who wants the controls moves the mouse first. */
const stir = async page => { await page.mouse.move(140, 200 + nudge++ % 2 * 9); await page.mouse.move(150, 210 + nudge++ % 2 * 9); };
const press = async (page, name) => { await stir(page); await page.getByRole('button', { name, exact: true }).click(); };
/** Past the announcers, straight to the demonstration. */
const skip = page => page.evaluate(() => { if (document.querySelector('#interlude')) document.querySelector('#next').click(); });
const visit = async (page, search = '') => { await page.goto(home + search); await skip(page); };
// Browsers with autoplay already enabled do not need a press.
async function enableSound(page) {
  if (await page.locator('#sound').textContent() === 'Enable sound') await page.locator('#sound').click();
  await page.getByRole('button', { name: 'Mute', exact: true }).waitFor();
}
// Even in an autoplay-enabled browser, make the first sound wait for a gesture.
const blockAutoplay = page => page.addInitScript(() => {
  if (self !== parent) return;
  let allowed = false;
  addEventListener('click', event => { if (event.isTrusted) allowed = true; }, true);
  window.AudioContext = class extends AudioContext {
    get state() { return allowed ? super.state : 'suspended'; }
    resume() { return allowed ? super.resume() : new Promise(() => {}); }
  };
});
const wait = ms => new Promise(done => setTimeout(done, ms));
/** Practice in the ordinary app first, then take a class seat, so there is something to disturb. */
async function settledIn(page) {
  await page.goto(origin + '/notes/');
  await page.getByRole('button', { name: 'Start Practice', exact: true }).click();
  await page.locator('.practice-play .staff:visible').first().waitFor();
  // The frame's own page is inert on a direct visit, so no app reconnects to the seat while it is set up.
  await page.goto(home + 'notes/');
  assert.equal(await page.locator('#app').innerHTML(), '');
  await page.evaluate(() => {
    localStorage.setItem('tuno.theme.v1', 'under');
    localStorage.setItem('uno234.seat.uno234.room.ABCDEF.student', Date.now() + 600_000 + '/fixture');
    sessionStorage.setItem('tuno.class.seat', JSON.stringify({ code: 'ABCDEF', role: 'student' }));
    sessionStorage.setItem('uno234.room.ABCDEF.student', 'fixture');
  });
  const before = await saved(page);
  assert.ok(before.databases['tunotes-progress'].stores.meta[1].length, 'The visitor has a saved setup');
  return before;
}

/** Each journey from its own link to the end, and on to the next one in the Showcase. */
const views = { 'note-names': 'phone', 'trumpet-warm-up': 'phone-landscape', 'bass-fixed-do': 'chromebook', 'piano-challenge': 'classroom', 'big-dream': 'phone', 'count-then-play': 'chromebook',
  'yard-guard': 'phone-landscape', 'mutt-merge': 'phone', 'bugle-call': 'chromebook', 'tuner-trail': 'phone', 'rhythm-craft': 'phone' };
const opening = playlist('tour')[0];
const playing = journey => ({ name: 'play ' + journey.id, async run(browser) {
  const watch = await viewer(browser, views[journey.id] ? profile(views[journey.id]) : usual), { page, requests } = watch;
  const before = await settledIn(page);
  requests.length = 0;
  // Outside the rotation, watching goes on through the shelves.
  const mode = playlist('showcase').includes(journey) ? 'showcase' : 'explore', list = playlist(mode);
  await page.goto(home + `?mode=${mode}&journey=${journey.id}`);
  // The pause below must be in one performance, including when autoplay is blocked.
  if (journey.id === 'count-then-play') { await enableSound(page); await page.locator('#sound').blur(); }
  await skip(page);
  await page.evaluate(() => { window.announced = []; });
  await onScreen(page, journey.id, journey.underWay ? journey.patience : undefined);
  assert.equal(await marked(page), journey.id);
  const frame = page.frameLocator('iframe.ready');
  assert.ok(await frame.locator('html').evaluate(() => self.origin === 'null' && !indexedDB && !navigator.locks && !(navigator.mediaDevices instanceof EventTarget) &&
    !window.WebSocket && !window.fetch && !('serviceWorker' in navigator) && !sessionStorage.getItem('tuno.class.seat')), 'The frame is cut off');
  assert.equal(await frame.locator('html').evaluate(() => Boolean(navigator.mediaDevices)), Boolean(journey.musician), 'Only the simulated musician may be there');
  assert.equal(await page.evaluate(() => document.activeElement.tagName), 'BODY', 'The app never takes the keyboard');
  await heard(page, journey.id, journey.milestones[0].id, 20_000);
  assert.ok(await away(page), 'The controls leave before the first action');
  if (journey.id === 'count-then-play') {
    // Tapping in time goes on exactly where it stopped.
    await heard(page, journey.id, 'counting-in', 40_000);
    await wait(1700);
    await page.keyboard.press('Space');
    await wait(100);
    const held = await frame.locator('html').evaluate(() => performance.now());
    await wait(1600);
    assert.equal(await frame.locator('html').evaluate(() => performance.now()), held, 'Time stands still in a paused demonstration');
    await page.keyboard.press('Space');
  }
  await heard(page, journey.id, journey.thumbnail, journey.patience);
  await reviewScreenshot(page, { path: `${evidence}/${journey.id}.png` });
  if (journey.interstitial) assert.equal(await frame.locator('.celebration [data-drawing="ollie/daydream"]').count(), 1);
  await heard(page, journey.id, 'done', journey.patience);
  assert.deepEqual(await page.evaluate(id => window.heard.filter(item => item.journey === id && item.milestone).map(item => item.milestone), journey.id),
    journey.milestones.map(item => item.id), 'Every milestone, in order');
  if (journey.id === 'count-then-play') assert.match(await frame.locator('.performance-guide').textContent(), /Rhythm accuracy 100%/, 'A pause costs the performer nothing');
  const next = list[list.indexOf(journey) + 1] ?? list[0];
  if (!community) {
    // The announcers have the screen alone, look back at this one, introduce the next one and leave when it is there.
    const after = commentary[journey.id].takes[0].after.turns, before = commentary[next.id].takes[0].before.turns, all = [...after, ...before].flatMap(turn => turn.says ?? []);
    await page.waitForFunction(line => window.announced.at(-1)?.line === line, all.at(-1), { timeout: 40_000 }).catch(async error => {
      throw Error(`The announcers never got to “${all.at(-1)}”: ${JSON.stringify((await page.evaluate(() => window.announced)).map(item => item.line))}`, { cause: error });
    });
    const announced = await page.evaluate(() => window.announced);
    assert.deepEqual(announced.map(item => item.line), all);
    assert.equal(announced[0].title, undefined, 'The banner waits for the introduction');
    assert.equal(announced.at(-1).title, next.title);
    assert.ok(announced.every(item => item.away), 'No controls over the announcers');
  }
  await onScreen(page, next.id, 20_000);
  await page.locator('#interlude').waitFor({ state: 'detached', timeout: 20_000 });
  if (!next.interstitial) await settles(page, false, 1000);
  assert.equal(await marked(page), next.id);
  assert.equal(await page.locator('iframe').count(), 1);
  await page.goto('about:blank');
  // Only the apps' own public files, read once each time a frame opens.
  const other = requests.filter(request => request.method() !== 'GET' || ![home, origin + '/fonts/'].some(path => request.url().startsWith(path)))
    .map(request => request.url()).filter(url => !/^about:|\/(notes|tune|rhythm|board)\/(app\.css|styles\.css|[\w-]+\.webp)$/.test(url));
  assert.deepEqual([...new Set(other)], [], 'Watch asks for nothing else');
  await page.goto(home + 'notes/');
  assert.deepEqual(await saved(page), before, 'Nothing the viewer has is changed');
  await watch.close();
} });

const lines = ({ turns }) => turns.flatMap(turn => turn.says ?? []);
/** Watching until the announcers come on after one demonstration. */
const onAir = page => {
  const booth = page.locator('#interlude');
  return {
    booth,
    said: who => booth.locator(`.broadcast-line[data-speaker=${who}]`).waitFor({ timeout: 30_000 }),
    from: async id => { await visit(page, `?mode=showcase&journey=${id}&speed=2`); await booth.waitFor({ state: 'detached' }); await booth.waitFor({ timeout: 40_000 }); },
  };
};

const sections = {
  /** Choosing, skipping and going back, also while something is loading. */
  async filmstrip(browser) {
    const watch = await viewer(browser), { page } = watch;
    await visit(page);
    assert.deepEqual(await page.locator('#film .shot').evaluateAll(nodes => nodes.map(node => node.dataset.journey)), playlist('tour').map(item => item.id));
    assert.ok(await page.locator('#film img').evaluateAll(async images => { await Promise.all(images.map(image => image.decode())); return images.every(image => image.naturalWidth === 400); }), 'Real pictures');
    assert.equal(new URL(page.url()).search, '', 'The Tour needs no address of its own');
    await heard(page, opening.id, opening.milestones[0].id, opening.patience);
    await stir(page);
    await settles(page, false);
    // From here, a strip with everything in it.
    await visit(page, '?journey=chromatic-tug');
    assert.deepEqual(await page.locator('#film .shot').evaluateAll(nodes => nodes.map(node => node.dataset.journey)), catalog.map(item => item.id));
    await heard(page, 'chromatic-tug', 'pulled');
    await stir(page);
    await settles(page, false);
    // A press while the strip is centering must choose the picture under the finger.
    await page.locator('#film').evaluate(node => node.addEventListener('pointerdown', () => {
      node.scrollTo({ left: node.scrollWidth, behavior: 'smooth' });
    }, { capture: true, once: true }));
    await page.locator('#film [data-journey=note-names]').click({ delay: 350 });
    assert.equal(await marked(page), 'note-names', 'The choice shows at once');
    // Three more while that one loads. Only the last may ever play.
    const from = await page.evaluate(() => {
      const from = window.heard.length;
      for (const id of ['big-dream', 'piano-challenge', 'trumpet-warm-up']) document.querySelector(`#film [data-journey=${id}]`).click();
      return from;
    });
    assert.ok(await page.locator('iframe').count() <= 2);
    await skip(page);
    await heard(page, 'trumpet-warm-up', 'first-valve');
    const said = await page.evaluate(from => window.heard.slice(from), from);
    assert.deepEqual([...new Set(said.map(item => item.journey))], ['trumpet-warm-up'], 'A replaced frame is never heard again');
    assert.equal(await page.locator('iframe').count(), 1);
    assert.equal(new URL(page.url()).search, '?mode=explore&journey=trumpet-warm-up', 'The address follows the choice');
    const seen = await page.locator('#film [aria-current=true]').evaluate(node => Number(node.style.getPropertyValue('--seen')));
    assert.ok(seen > 0 && seen < 1, 'Progress shows');

    // Previous, next, replay and pause from the keyboard and the buttons.
    await page.keyboard.press('ArrowLeft');
    assert.equal(await marked(page), 'note-names');
    // While the announcers talk, going on means to the one they talk about.
    await page.keyboard.press('ArrowRight');
    assert.equal(await marked(page), 'note-names');
    for (let i = 0; i < 2; i++) { await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); }
    assert.equal(await marked(page), 'bass-fixed-do');
    await press(page, 'Next demonstration');
    assert.equal(await marked(page), 'piano-challenge');
    await press(page, 'Next demonstration');
    await press(page, 'Next demonstration');
    assert.equal(await marked(page), 'yard-guard');
    await press(page, 'Previous demonstration');
    await skip(page);
    await onScreen(page, 'piano-challenge');
    await heard(page, 'piano-challenge', 'first-answer', 20_000);
    await page.evaluate(() => { window.heard = []; });
    await press(page, 'Play this one again');
    await heard(page, 'piano-challenge', 'ready');
    await heard(page, 'piano-challenge', 'first-answer', 20_000);
    await press(page, 'Pause');
    await page.evaluate(() => { window.heard = []; });
    await wait(1500);
    assert.deepEqual(await page.evaluate(() => window.heard), [], 'A paused demonstration waits');
    assert.equal(await away(page), false, 'and its controls stay');
    await page.locator('body').focus();
    await page.keyboard.press('Space');
    await heard(page, 'piano-challenge', 'miss');

    // The strip can already have faded by the fourth answer. Open it from the keyboard.
    await settles(page, true);
    await page.locator('#tab').focus();
    await page.keyboard.press('Enter');
    await page.locator('#film [aria-current=true]:visible').focus();
    // Moving along the strip with the keyboard looks without choosing.
    await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.journey), 'trumpet-warm-up');
    assert.equal(await marked(page), 'piano-challenge');
    assert.notEqual(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), 'none', 'Focus is visible');
    // Tab can land on a picture just as the strip starts fading after a choice.
    await page.locator('#film').evaluate(film => film.addEventListener('click', () => {
      film.querySelector('[aria-current]').focus();
    }, { once: true }));
    await page.keyboard.press('Enter');
    assert.equal(await marked(page), 'trumpet-warm-up');
    assert.equal(await away(page), false, 'Focus keeps the fading strip available to the next key');
    await page.locator('#tab').focus();
    await skip(page);
    await onScreen(page, 'trumpet-warm-up');

    // A long evening of impatience leaves nothing behind.
    for (let i = 0; i < 25; i++) { await page.keyboard.press('ArrowRight'); if (i % 5 === 0) await wait(120); }
    assert.ok(page.frames().length <= 3, `${page.frames().length - 1} frames`);
    const last = await marked(page);
    await onScreen(page, last);
    assert.equal(await page.locator('iframe').count(), 1);
    await page.keyboard.press('Escape');
    await page.waitForURL(origin + '/');
    await watch.close();
  },

  /** A finger never leaves Watch by accident, and looking around never changes what plays. */
  async touch(browser) {
    const watch = await viewer(browser, profile('phone')), { page } = watch;
    await visit(page, '?mode=showcase&journey=count-then-play');
    await heard(page, 'count-then-play', 'counted', 25_000);
    assert.ok(await away(page));
    await page.touchscreen.tap(195, 300);
    await settles(page, false);
    assert.equal(page.url(), home + '?mode=showcase&journey=count-then-play');
    const film = page.locator('#film');
    const inView = () => film.evaluate(node => { const box = node.querySelector('[aria-current]').getBoundingClientRect(); return box.left >= -1 && box.right <= innerWidth + 1; });
    await page.waitForFunction(() => { const box = document.querySelector('#film [aria-current]').getBoundingClientRect(); return box.left >= -1 && box.right <= innerWidth + 1; });
    await film.dispatchEvent('pointerdown', { pointerType: 'touch' });
    await film.evaluate(node => { node.scrollLeft = node.scrollWidth; });
    await wait(400);
    assert.equal(await inView(), false, 'The strip stays where the viewer left it');
    assert.equal(await marked(page), 'count-then-play');
    await page.touchscreen.tap(195, 200);
    await settles(page, true);
    await page.touchscreen.tap(195, 200);
    await settles(page, false);
    await settles(page, true, 6000);
    await watch.close();
  },

  /** Neither an idle mouse nor a touch screen should leave a viewer guessing where the controls went. */
  async handle(browser) {
    for (const [id, theme] of [['phone', 'sunny'], ['phone-landscape', 'under'], ['chromebook', 'classic'], ['classroom', 'sunny']]) {
      const watch = await viewer(browser, profile(id)), { page } = watch;
      await page.addInitScript(theme => { if (self === parent) localStorage.setItem('tuno.theme.v1', theme); }, theme);
      await visit(page, '?journey=note-names');
      await onScreen(page, 'note-names');
      await settles(page, true);
      const tab = page.locator('#tab');
      assert.equal(await tab.getAttribute('aria-expanded'), 'false');
      assert.equal(await tab.getAttribute('aria-label'), 'Show the controls');
      assert.ok(await tab.isVisible());
      const speaker = page.locator('#sound');
      assert.equal(await speaker.count(), 1);
      assert.ok(await speaker.isVisible());
      if (profile(id).hasTouch) {
        await page.locator('#bar').evaluate(node => { node.style.paddingBottom = '24px'; });
        await page.waitForFunction(() => {
          const handle = document.querySelector('#tab').getBoundingClientRect();
          const picture = document.querySelector('#stage').getBoundingClientRect();
          return handle.bottom <= innerHeight - 24 && picture.bottom <= handle.top;
        });
      }
      if (profile(id).hasTouch) await tab.tap(); else await tab.click();
      await page.locator('#controls').waitFor();
      await page.getByRole('button', { name: 'Mute', exact: true }).waitFor();
      await speaker.click();
      assert.equal(await speaker.textContent(), 'Unmute');
      await tab.click();
      await settles(page, true);
      assert.equal(await speaker.textContent(), 'Unmute');
      await speaker.click();
      await page.getByRole('button', { name: 'Mute', exact: true }).waitFor();
      assert.equal(await tab.getAttribute('aria-expanded'), 'false', 'Unmute leaves the strip closed');
      await tab.focus();
      await page.keyboard.press('Enter');
      assert.equal(await tab.getAttribute('aria-expanded'), 'true');
      await page.keyboard.press('Space');
      assert.equal(await tab.getAttribute('aria-expanded'), 'false');
      // An upward swipe can be followed by a synthetic click on the same handle.
      const box = await tab.boundingBox();
      await page.mouse.move(box.x + 20, box.y + 35);
      await page.mouse.down();
      await page.mouse.move(box.x + 20, box.y - 30);
      await page.mouse.up();
      assert.equal(await tab.getAttribute('aria-expanded'), 'true', id);
      await watch.close();
    }
  },

  /** Put away, the controls stay away until someone asks, whatever plays next. */
  async dismissing(browser) {
    const watch = await viewer(browser), { page } = watch, controls = page.locator('#controls'), tab = page.locator('#tab');
    await visit(page, '?journey=note-names');
    await onScreen(page, 'note-names');
    await press(page, 'Pause');
    await press(page, 'Hide the controls');
    assert.equal(await controls.isVisible(), false, 'Also while paused');
    await settles(page, true);
    await reviewScreenshot(page, { path: `${evidence}/dismissed.png` });
    await stir(page);
    await settles(page, false);
    assert.equal(await controls.isVisible(), false, 'A moving mouse leaves the strip dismissed');
    assert.equal(await tab.getAttribute('aria-expanded'), 'false');
    await page.locator('body').focus();
    await page.keyboard.press('ArrowRight');
    await onScreen(page, 'trumpet-warm-up');
    assert.equal(await controls.isVisible(), false, 'The next one leaves them away');
    await press(page, 'Show the controls');
    assert.ok(await controls.isVisible());
    await press(page, 'Hide the controls');
    await page.mouse.click(300, 300);
    assert.ok(await controls.isVisible(), 'A press on the picture brings them back');
    await watch.close();
  },

  /** Everything keeps its place at another speed: time, animation, and a rhythm tapped against the beat. */
  async speed(browser) {
    const watch = await viewer(browser), { page } = watch;
    // Capture real time before the frame installs its playback clock. Sample both
    // in the same task so Playwright round trips never count as playback.
    await page.addInitScript(() => {
      window.realNow = performance.now.bind(performance);
      window.realWait = window.setTimeout.bind(window);
    });
    const pass = () => page.frames().at(-1).evaluate(async () => {
      const read = () => [window.realNow(), performance.now(), Date.now()];
      const before = read();
      await new Promise(resolve => window.realWait(resolve, 750));
      const after = read();
      return [1, 2].map(i => (after[i] - before[i]) / (after[0] - before[0]));
    });
    const near = (rates, wanted) => { for (const rate of rates) assert.ok(Math.abs(rate - wanted) < wanted * .08, `${rate} is not ${wanted}`); };
    await page.goto(home + '?journey=note-names');
    await enableSound(page);
    await skip(page);
    await onScreen(page, 'note-names');
    near(await pass(), 1);
    await press(page, 'Speed 1×. Change to 1.5×');
    await press(page, 'Speed 1.5×. Change to 2×');
    assert.equal(new URL(page.url()).search, '?mode=explore&journey=note-names&speed=2');
    // Include an animation started after the change, even between the app's own gestures.
    await page.frames().at(-1).evaluate(() => { window.probe = document.body.animate([], 60_000); });
    near(await pass(), 2);
    assert.ok(await page.frames().at(-1).evaluate(() => {
      const animations = document.getAnimations();
      return animations.includes(window.probe) && animations.every(item => item.playbackRate === 2);
    }), 'Animation keeps up');
    await press(page, 'Speed 2×. Change to 0.5×');
    near(await pass(), .5);
    // Slow and fast performances are both in time with the app's beat.
    await visit(page, '?journey=count-then-play&speed=2');
    await heard(page, 'count-then-play', 'done', 40_000);
    assert.match(await page.frameLocator('iframe.ready').locator('.performance-guide').textContent(), /Rhythm accuracy 100%/);
    await watch.close();
  },
  /** With sound, the notes the app planned ahead come at the new speed too. */
  async 'beat with sound'(browser) {
    const watch = await viewer(browser), { page } = watch;
    await visit(page, '?journey=count-then-play&speed=1.5');
    await onScreen(page, 'count-then-play');
    await enableSound(page);
    await page.waitForFunction(() => window.heard.some(item => item.watch === 'ready' && item.sound));
    await heard(page, 'count-then-play', 'counting-in', 40_000);
    await press(page, 'Speed 1.5×. Change to 2×');
    await page.evaluate(() => { window.heard = []; });
    await heard(page, 'count-then-play', 'ready');
    await heard(page, 'count-then-play', 'done', 40_000);
    assert.match(await page.frameLocator('iframe.ready').locator('.performance-guide').textContent(), /Rhythm accuracy 100%/);
    await watch.close();
  },

  /** Steph and Carl have the break between two demonstrations. A pause holds them, and going on means going to the next one. */
  async announcers(browser) {
    const watch = await viewer(browser), { page } = watch, { booth, said, from } = onAir(page);
    // One that somebody chose gets its introduction too, and nothing about the one they left.
    await visit(page, '?mode=showcase&journey=big-dream');
    await onScreen(page, 'big-dream');
    await page.evaluate(() => { window.announced = []; });
    await press(page, 'Next demonstration');
    await onScreen(page, 'count-then-play', 20_000);
    const announced = await page.evaluate(() => window.announced);
    assert.deepEqual(announced.map(item => item.line), lines(commentary['count-then-play'].takes[0].before));
    assert.equal(announced.at(-1).title, 'Count, then play');
    assert.ok(announced.every(item => item.away), 'The controls it was chosen with do not cover the banner');
    await from('big-dream');
    await said('steph');
    await page.keyboard.press('Space');
    const line = booth.locator('.broadcast-line'), hosts = booth.locator('.broadcast-hosts'), words = await line.textContent(), pose = await hosts.innerHTML();
    await wait(4000);
    assert.equal(await line.textContent(), words, 'In the middle of a line');
    assert.equal(await hosts.innerHTML(), pose, 'Nobody moves');
    assert.equal(await away(page), false, 'The controls stay for a pause');
    assert.equal(await marked(page), 'count-then-play');
    await page.keyboard.press('Space');
    await said('carl');
    await page.keyboard.press('ArrowRight');
    await onScreen(page, 'count-then-play', 9000);
    await booth.waitFor({ state: 'detached' });
    assert.equal(await marked(page), 'count-then-play');
    await watch.close();
  },
  /** Any other choice changes the subject at once, and another tab sends them away. */
  async 'announcers leaving'(browser) {
    const watch = await viewer(browser), { page } = watch, { booth, from } = onAir(page);
    await from('big-dream');
    await page.keyboard.press('ArrowLeft');
    assert.equal(await booth.locator('strong').textContent(), journeyById('big-dream').title, 'They turn to the new choice');
    await skip(page);
    await onScreen(page, 'big-dream');
    await booth.waitFor({ state: 'detached' });
    await booth.waitFor({ timeout: 40_000 });
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
    assert.equal(await page.locator('#interlude, iframe').count(), 0);
    await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
    assert.equal(await booth.locator('strong').textContent(), 'Count, then play', 'It had not begun, so they introduce it again');
    await onScreen(page, 'count-then-play');
    await watch.close();
  },
  /** The next demonstration can be ready before the moment they come on, when a busy computer runs that timer late. */
  async 'announcers late'(browser) {
    const watch = await viewer(browser), { page } = watch;
    await page.addInitScript(() => {
      if (self !== parent) return;
      const real = window.setTimeout.bind(window);
      window.setTimeout = (act, ms, ...rest) => { if (ms === 950) window.lateFrom = performance.now(); return real(act, ms === 950 ? 6000 : ms, ...rest); };
    });
    await visit(page, '?mode=showcase&journey=mutt-merge&speed=2');
    await onScreen(page, 'mutt-merge');
    await page.evaluate(() => { window.announced = []; });
    await heard(page, 'mutt-merge', 'done', 40_000);
    await heard(page, 'tuner-trail', 'ready');
    assert.ok(await page.evaluate(() => window.lateFrom && !document.querySelector('#interlude')), 'It was ready before they came on');
    await onScreen(page, 'tuner-trail', 40_000);
    assert.deepEqual(await page.evaluate(() => window.announced.map(item => item.line)),
      [...lines(commentary['mutt-merge'].takes[0].after), ...lines(commentary['tuner-trail'].takes[0].before)], 'Nobody is left out');
    await watch.close();
  },
  /** Watch opens with a few words, once, and then introduces the first demonstration. */
  async welcome(browser) {
    const watch = await viewer(browser), { page } = watch, booth = page.locator('#interlude'), banner = () => booth.locator('.broadcast-third').innerText();
    const hidden = value => page.evaluate(value => {
      if (value) Object.defineProperty(document, 'hidden', { value: true, configurable: true }); else delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    }, value);
    await page.goto(home);
    assert.equal(await banner().then(text => text.replace(/\s+/g, ' ').toLowerCase()), `welcome ${welcome.title} ${welcome.about}`.toLowerCase());
    await reviewScreenshot(page, { path: `${evidence}/welcome.png` });
    // Sound asked for now is there from the first demonstration on, and they go on talking.
    await enableSound(page);
    assert.equal(await booth.locator('strong').textContent(), welcome.title);
    await page.mouse.move(400, 300);
    const all = [...lines(welcome), ...lines(commentary[opening.id].takes[0].before)];
    await page.waitForFunction(line => window.announced.at(-1)?.line === line, all.at(-1), { timeout: 40_000 }).catch(async error => {
      throw Error(`The announcers never got to “${all.at(-1)}”: ${JSON.stringify((await page.evaluate(() => window.announced)).map(item => item.line))}`, { cause: error });
    });
    const announced = await page.evaluate(() => window.announced);
    assert.deepEqual(announced.map(item => item.line), all);
    assert.deepEqual([announced[0].title, announced.at(-1).title], [welcome.title, opening.title]);
    await onScreen(page, opening.id, opening.patience);
    assert.ok(await page.evaluate(() => window.heard.findLast(item => item.watch === 'ready').sound));
    // A page that opens behind another tab waits for someone to come and look.
    await page.addInitScript(() => { if (self === parent) Object.defineProperty(document, 'hidden', { value: true, configurable: true }); });
    await page.goto(home + '?mode=showcase&lock=1');
    assert.equal(await page.locator('#interlude, iframe').count(), 0);
    await hidden(false);
    assert.equal(await booth.locator('p').textContent(), welcome.locked, 'Locked controls are not on offer');
    await hidden(true); await hidden(false);
    assert.equal(await booth.locator('strong').textContent(), opening.title, 'Once');
    // A choice comes first.
    await page.goto(home + '?mode=explore');
    await hidden(false);
    assert.equal(await booth.locator('strong').textContent(), welcome.title);
    await page.locator('#browse[open] [data-journey=mutt-merge]').click();
    assert.equal(await booth.locator('strong').textContent(), journeyById('mutt-merge').title);
    // A mouse move just after the choice shows the bar for 1.6 seconds.
    // It must leave while the introduction is still readable.
    await settles(page, true, 2500);
    assert.ok(await booth.locator('.broadcast-third').isVisible(), 'The banner outlasts the controls');
    await onScreen(page, 'mutt-merge');
    await watch.close();
  },
  /** With nothing more to say, they stay at their desk until a slow demonstration is ready. */
  async 'announcers waiting'(browser) {
    const watch = await viewer(browser), { context, page } = watch, { booth, said, from } = onAir(page);
    let arrived = () => {};
    const slow = new Promise(done => { arrived = done; });
    await context.route(/watch\/rhythm-app\.js/, async route => { await slow; await route.continue(); });
    await from('big-dream');
    await said('steph');
    await page.keyboard.press('ArrowRight');
    await page.locator('#interlude .broadcast-line[data-speaker=none]').waitFor({ state: 'attached' });
    await wait(1200);
    assert.ok(await booth.isVisible());
    assert.equal(await booth.locator('strong').textContent(), 'Count, then play');
    arrived();
    await onScreen(page, 'count-then-play');
    await watch.close();
  },
  /** Every line they have fits beside the lamp and above their ears, and every banner fits under them, at every size. */
  async 'announcers layouts'(browser) {
    const watch = await viewer(browser), { page } = watch, { booth, said, from } = onAir(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await from('big-dream');
    await said('steph');
    await booth.locator('strong').waitFor();
    await page.keyboard.press('Space');
    await page.evaluate(() => { document.querySelector('#dock').style.display = 'none'; });
    const turns = [...welcome.turns, ...Object.values(commentary).flatMap(item => item.takes).flatMap(take => [...take.before.turns, ...take.after?.turns ?? []])].filter(turn => turn.says);
    const words = { ...Object.fromEntries(['steph', 'carl'].map(who => [who, turns.filter(turn => turn.who === who).map(turn => turn.says)])),
      banners: [...[false, true].map(locked => greet(welcome, locked).banner), ...catalog.map(({ id, title }) => bannerOf(title, commentary[id]))] };
    for (const { id, viewport } of [...viewportProfiles, { id: '1366x768', ...usual }]) {
      await page.setViewportSize(viewport);
      assert.deepEqual(await booth.evaluate(misfits, words), [], id);
      await reviewScreenshot(page, { path: `${evidence}/announcers-${id}.png` });
    }
    await watch.close();
  },

  async addresses(browser) {
    const watch = await viewer(browser), { page } = watch;
    for (const [search, journey, title] of [
      ['?journey=bass-fixed-do', 'bass-fixed-do'], ['?journey=nothing', opening.id], ['?mode=nothing&journey=<b>', opening.id],
      ['?mode=showcase&lock=1&journey=bass-fixed-do', 'bass-fixed-do'],
      ['?mode=tour&journey=bass-fixed-do', 'bass-fixed-do'], ['?mode=howto&journey=note-names', 'note-names'],
      ['?journey=chromatic-tug&variant=d-major', 'chromatic-tug', 'd-major'], ['?journey=chromatic-tug&variant=nothing', 'chromatic-tug', 'g-major'],
    ]) {
      await visit(page, search);
      await onScreen(page, journey);
      if (title) assert.equal(await page.locator('iframe.ready').evaluate(node => new URL(node.src).searchParams.get('variant')), title, search);
    }
    // Explore opens on the shelves with everything in them, and a choice plays.
    await page.goto(home + '?mode=explore');
    const browse = page.locator('#browse[open]');
    await browse.waitFor();
    assert.deepEqual((await browse.locator('.shot').evaluateAll(nodes => nodes.map(node => node.dataset.journey))).sort(), catalog.map(item => item.id).sort());
    await reviewScreenshot(page, { path: `${evidence}/browse.png` });
    await browse.locator('[data-journey=bass-fixed-do]').click();
    await onScreen(page, 'bass-fixed-do');
    assert.equal(new URL(page.url()).search, '?mode=explore&journey=bass-fixed-do');
    await page.keyboard.press('ArrowRight');
    assert.equal(await marked(page), 'piano-challenge', 'Watching goes on from there');
    await watch.close();
  },

  /** Your turn opens what was shown, for this visit, and keeps the visitor's own setup. */
  async turns(browser) {
    const watch = await viewer(browser), { page } = watch;
    const before = await settledIn(page);
    await page.evaluate(() => { localStorage.setItem('tuno.theme.v1', 'sunny'); sessionStorage.clear(); for (const key of Object.keys(localStorage)) if (key.includes('.seat.')) localStorage.removeItem(key); });
    // The tuner writes its settings on every visit, so give it some that are not its own.
    await page.goto(origin + '/tune/');
    await page.waitForFunction(() => localStorage.getItem('tuno.preferences.v1'));
    await page.goto(home + 'notes/');
    await page.evaluate(() => { const name = 'tuno.preferences.v1'; localStorage.setItem(name, JSON.stringify({ ...JSON.parse(localStorage.getItem(name)), a4: 442, tempo: 71 })); });
    const own = before.databases['tunotes-progress'].stores.meta;
    const local = await page.evaluate(() => ({ ...localStorage }));
    const arrives = {
      'chromatic-tug': () => page.locator('.tug-inline:visible').first().waitFor(),
      'note-names': () => page.getByRole('button', { name: 'Start Practice', exact: true }).first().waitFor(),
      'trumpet-warm-up': () => page.getByText(/trumpet/i).filter({ visible: true }).first().waitFor(),
      'bass-fixed-do': () => page.getByText(/Fixed do/i).filter({ visible: true }).first().waitFor(),
      'piano-challenge': () => page.getByRole('button', { name: /^Start .*Challenge|^Start Challenge|^Start$/ }).first().waitFor(),
      'yard-guard': () => page.getByRole('button', { name: 'Start game', exact: true }).first().waitFor(),
      'mutt-merge': () => page.locator('.dw-board:visible').waitFor(),
      'bugle-call': () => page.locator('.explorer select:visible').first().waitFor(),
      'tuner-trail': () => page.getByRole('button', { name: 'Start listening', exact: true }).first().waitFor(),
      'rehearsal-board': () => page.getByRole('button', { name: 'Choose a starter', exact: true }).waitFor(),
      'rhythm-craft': () => page.locator('.rc-build-card:visible').first().waitFor(),
      'big-dream': () => page.locator('[aria-label="Super celebration"], button[title="Super celebration"]').first().waitFor(),
      'count-then-play': () => page.locator('.notation:visible').first().waitFor(),
    };
    for (const journey of catalog) {
      await page.goto(home + '?journey=' + journey.id);
      const link = page.locator('#turn');
      assert.equal(await link.getAttribute('aria-label'), `Your turn: ${journey.title} in ${areas[journey.area].name}`);
      assert.ok((await page.title()).startsWith(`Watch ${journey.title} — `), 'The tab names what is playing');
      await stir(page);
      await link.click();
      await page.waitForURL(url => url.pathname === areas[journey.area].page);
      await arrives[journey.id]().catch(error => { throw Error(`Your turn for ${journey.id}: ${error.message}`); });
      // Uno234's controls appear before its artwork finishes loading. Leaving
      // immediately can abort the service worker's in-flight image fetch in Firefox.
      if (journey.area === 'rhythm') await page.waitForLoadState('networkidle');
      await reviewScreenshot(page, { path: `${evidence}/turn-${journey.id}.png` });
      await page.goto(home + 'notes/');
      const now = await saved(page);
      assert.deepEqual(now.databases['tunotes-progress'].stores.meta, own, `${journey.id} leaves the saved setup alone`);
      for (const [key, value] of Object.entries(now.local)) assert.equal(value, local[key], `${journey.id} saves ${key}`);
    }
    await watch.close();
  },

  /** An unattended screen: locked, recovering by itself, and never a trap. */
  async showcase(browser) {
    const watch = await viewer(browser), { page } = watch;
    await visit(page);
    await onScreen(page, opening.id, opening.patience);
    await press(page, 'All demonstrations');
    assert.equal(await page.getByRole('button', { name: /^Lock the controls/ }).isVisible(), false);
    await page.getByRole('button', { name: /^Showcase/ }).click();
    assert.equal(new URL(page.url()).search, '?mode=showcase');
    await page.keyboard.press('Tab');
    await press(page, 'All demonstrations');
    await page.getByRole('button', { name: /^Lock the controls/ }).click();
    assert.equal(new URL(page.url()).search, '?mode=showcase&lock=1');
    assert.equal(await page.locator('#controls').isVisible(), false);
    const pill = page.getByRole('button', { name: 'Controls are locked' });
    await pill.waitFor();
    await reviewScreenshot(page, { path: `${evidence}/locked.png` });
    // The keys that drive the player do nothing now.
    const playing = await page.locator('iframe').first().getAttribute('src');
    for (const key of ['Space', 'ArrowRight', 'Escape']) await page.keyboard.press(key);
    assert.equal(await page.locator('iframe').first().getAttribute('src'), playing);
    assert.equal(new URL(page.url()).pathname, '/watch/');
    // A browser waiting for a gesture stays quiet through a locked restart.
    await blockAutoplay(page);
    await page.reload();
    await skip(page);
    await onScreen(page, opening.id, opening.patience);
    assert.equal(await page.locator('#controls').isVisible(), false);
    assert.equal(await page.locator('#bar').isVisible(), false);
    assert.equal(await page.evaluate(() => window.heard.find(item => item.watch === 'ready').sound), false, 'Autoplay was blocked');
    await settles(page, true);
    await stir(page);
    await pill.click();
    await page.locator('#unlock[open]').waitFor();
    await reviewScreenshot(page, { path: `${evidence}/unlock.png` });
    await press(page, 'Keep locked');
    assert.equal(await page.locator('#sound').textContent(), 'Enable sound', 'Passers-by cannot turn it on');
    assert.equal(await page.locator('#controls').isVisible(), false);
    await settles(page, true);
    await page.keyboard.press('Tab');
    await pill.waitFor();
    if (await page.evaluate(() => document.activeElement.id) !== 'locked') await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await page.locator('#controls').waitFor();
    await page.getByRole('button', { name: 'Mute', exact: true }).waitFor();
    assert.equal(new URL(page.url()).search, '?mode=showcase');
    await watch.close();
  },
  /** A projector allowed to play sound keeps the viewer’s choice across a locked restart. */
  async 'showcase sound'() {
    const projector = await (engine === 'chromium'
      ? chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] })
      : firefox.launch({ firefoxUserPrefs: { 'media.autoplay.default': 0 } }));
    try {
      const watch = await viewer(projector), { page } = watch;
      const check = async expected => {
        await skip(page);
        await onScreen(page, 'chromatic-tug');
        assert.equal(await page.locator('#bar').isVisible(), false);
        assert.equal(await page.evaluate(() => window.heard.findLast(item => item.watch === 'ready').sound), expected);
      };
      const locked = home + '?mode=showcase&journey=chromatic-tug&lock=1';
      await page.goto(locked);
      await check(true);
      await page.reload();
      await check(true);
      await stir(page);
      await page.locator('#locked').click();
      await page.locator('#open').click();
      await page.getByRole('button', { name: 'Mute', exact: true }).click();
      await page.goto(locked);
      await check(false);
      assert.equal(await page.locator('#sound').textContent(), 'Unmute');
      await watch.close();
    } finally { await projector.close(); }
  },
  /** Someone pauses the booth, opens the shelves and walks off. */
  async idle(browser) {
    const paused = await viewer(browser), browsing = await viewer(browser), tour = await viewer(browser);
    await Promise.all([paused, browsing].map(({ page }) => visit(page, '?mode=showcase&journey=mutt-merge')));
    await visit(tour.page, '?journey=note-names');
    for (const { page } of [paused, browsing]) await onScreen(page, 'mutt-merge');
    await onScreen(tour.page, 'note-names');
    await press(browsing.page, 'All demonstrations');
    await press(paused.page, 'Pause'); await press(tour.page, 'Pause');
    const left = Date.now();
    await wait(26_000);
    assert.equal(await browsing.page.locator('#browse[open]').count(), 1, 'There is time to look around');
    assert.equal(await paused.page.locator('#play').getAttribute('aria-label'), 'Play');
    await browsing.page.locator('#browse').waitFor({ state: 'hidden' });
    await paused.page.locator('#play[aria-label=Pause]').waitFor({ state: 'attached' });
    assert.ok(Date.now() - left < 34_000);
    for (const { page } of [paused, browsing]) { await settles(page, true); await heard(page, 'mutt-merge', 'merged'); }
    assert.equal(await tour.page.locator('#play').getAttribute('aria-label'), 'Play', 'Elsewhere a pause is the viewer’s to end');
    for (const watch of [paused, browsing, tour]) await watch.close();
  },

  async returning(browser) {
    const watch = await viewer(browser, profile('phone')), { page } = watch;
    const hidden = value => page.evaluate(value => {
      if (value) Object.defineProperty(document, 'hidden', { value: true, configurable: true }); else delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    }, value);
    await visit(page, '?journey=trumpet-warm-up');
    await heard(page, 'trumpet-warm-up', 'first-valve');
    await hidden(true);
    assert.equal(await page.locator('iframe').count(), 0, 'Nothing runs behind another tab');
    await wait(300);
    await page.evaluate(() => { window.heard = []; });
    await hidden(false);
    assert.equal(await marked(page), 'trumpet-warm-up');
    await heard(page, 'trumpet-warm-up', 'first-valve');
    // Turning the phone starts a demonstration with a resting hand again. Others only make room.
    await page.evaluate(() => { window.heard = []; });
    await page.setViewportSize({ width: 844, height: 390 });
    await heard(page, 'trumpet-warm-up', 'ready');
    await heard(page, 'trumpet-warm-up', 'two-valves');
    await reviewScreenshot(page, { path: `${evidence}/turned.png` });
    await visit(page, '?journey=note-names');
    await heard(page, 'note-names', 'first-answer');
    await page.evaluate(() => { window.heard = []; });
    await page.setViewportSize({ width: 390, height: 844 });
    await heard(page, 'note-names', 'miss');
    assert.ok(await page.evaluate(() => !window.heard.some(item => item.said === 'ready')));
    // Reduced motion: the pointer appears where it is going, and the rope is simply in its new place.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await visit(page, '?journey=chromatic-tug');
    await heard(page, 'chromatic-tug', 'colored', 25_000);
    const frame = page.frameLocator('iframe.ready');
    assert.equal(await frame.locator('#watch-cursor').evaluate(node => getComputedStyle(node).transitionDuration), '0s');
    assert.equal(await page.locator('#dock').evaluate(node => getComputedStyle(node).transitionDuration), '0s');
    await visit(page, '?journey=big-dream');
    await heard(page, 'big-dream', 'message');
    await watch.close();
  },

  /** One bad journey is skipped. When none will play, the page says so and still leads somewhere. */
  async failures(browser) {
    const watch = await viewer(browser, usual, { expectErrors: true }), { context, page, errors } = watch;
    await page.addInitScript(() => {
      if (self === parent || !location.search.includes('journey=note-names')) return;
      new MutationObserver(() => {
        for (const node of document.querySelectorAll('button')) if (node.textContent.trim() === 'Start Practice') node.ariaLabel = 'Changed';
      }).observe(document, { childList: true, subtree: true });
    });
    await visit(page, '?journey=note-names');
    await onScreen(page, 'trumpet-warm-up', 20_000);
    assert.ok(errors.some(error => /note-names \(treble\) stopped: .*press Start Practice/.test(error)), errors.join('\n'));
    assert.match(await page.locator('#caption').textContent(), /^$|couldn’t play/);
    await heard(page, 'trumpet-warm-up', 'first-valve');

    await context.route(/watch\/(notes|tune|rhythm|board)-app\.js/, route => route.abort());
    await page.goto(home);
    await page.getByRole('heading', { name: 'The demonstrations aren’t playing right now' }).waitFor({ timeout: 15_000 });
    assert.equal(await page.locator('iframe').count(), 0);
    const count = errors.length;
    await wait(1500);
    assert.equal(errors.length, count, 'It stops trying');
    await reviewScreenshot(page, { path: `${evidence}/fallback.png` });
    assert.equal(await page.locator('#fallback a[href="/notes/"]').isVisible(), true);
    await context.unroute(/watch\/(notes|tune|rhythm|board)-app\.js/);
    await press(page, 'Try again');
    await skip(page);
    await heard(page, opening.id, opening.milestones[0].id, opening.patience);
    assert.equal(await page.locator('#fallback').isVisible(), false);
    await watch.close();
  },
  /** A frame that never answers gives way too. */
  async silence(browser) {
    const watch = await viewer(browser, usual, { expectErrors: true }), { context, page } = watch;
    await context.route(/watch\/frame\.js/, route => page.frames().length > 1 && route.request().frame().url().includes('note-names') ? route.fulfill({ body: '', contentType: 'text/javascript' }) : route.fallback());
    // The player gives each frame twelve seconds. First the silent one uses them up, and then the next one gets its own.
    const gaveUp = page.waitForEvent('console', { predicate: message => /note-names \(treble\) stopped: the frame did not get ready/.test(message.text()), timeout: 15_000 });
    await Promise.all([gaveUp, visit(page, '?journey=note-names')]);
    await onScreen(page, 'trumpet-warm-up');
    assert.equal(await page.locator('iframe').count(), 1);
    await watch.close();
  },

  /** The first press unlocks blocked sound. A remembered mute survives the same press. */
  async sound(browser) {
    const watch = await viewer(browser), { page } = watch;
    await page.addInitScript(() => {
      if (self === parent) return;
      const Real = window.AudioContext, start = OscillatorNode.prototype.start;
      window.contexts = 0; window.notes = 0;
      window.AudioContext = class extends Real { constructor(...rest) { super(...rest); window.contexts++; } };
      OscillatorNode.prototype.start = function (...rest) { window.notes++; return start.apply(this, rest); };
    });
    await blockAutoplay(page);
    await page.goto(home + '?journey=yard-guard');
    assert.equal(await page.locator('#sound').textContent(), 'Enable sound');
    await page.mouse.click(300, 200);
    await page.getByRole('button', { name: 'Mute', exact: true }).waitFor();
    await skip(page);
    await heard(page, 'yard-guard', 'pressure', 20_000);
    assert.ok(await page.evaluate(() => window.heard.findLast(item => item.watch === 'ready').sound), 'Even while the first one loads');
    await visit(page, '?journey=note-names');
    await heard(page, 'note-names', 'first-answer');
    const count = () => page.frames().at(-1).evaluate(() => [window.contexts, window.notes]);
    assert.deepEqual(await count(), [0, 0], 'Silent from the start');
    assert.equal(await page.evaluate(() => window.heard.find(item => item.watch === 'ready').sound), false);
    await page.evaluate(() => { window.heard = []; });
    await page.mouse.click(300, 200);
    await heard(page, 'note-names', 'ready');
    assert.equal(await page.evaluate(() => window.heard.find(item => item.watch === 'ready').sound), true, 'This browser allows it after a press');
    await heard(page, 'note-names', 'first-answer');
    const [contexts, notes] = await count();
    assert.ok(contexts && notes, 'The app plays its own notes');
    const frame = page.frames().at(-1);
    assert.equal(await frame.evaluate(() => navigator.mediaDevices), undefined, 'No microphone');
    // Sound off again keeps the demonstration going.
    const src = await page.locator('iframe').getAttribute('src');
    await press(page, 'Mute');
    await heard(page, 'note-names', 'miss');
    assert.equal(await page.locator('iframe').getAttribute('src'), src);
    await page.reload();
    await skip(page);
    await heard(page, 'note-names', 'first-answer');
    await page.mouse.click(300, 200);
    assert.equal(await page.locator('#sound').textContent(), 'Unmute');
    assert.deepEqual(await count(), [0, 0], 'A new visit respects an explicit mute');
    await press(page, 'Unmute');
    await page.waitForFunction(() => window.heard.some(item => item.watch === 'ready' && item.sound));
    assert.equal(await page.evaluate(() => localStorage.getItem('tuno.watch.muted')), null);
    await watch.close();
  },

  /** Steph and Carl talk once there is sound. What the page itself plays is theirs: the apps play inside the frame. */
  async voices(browser) {
    const watch = await viewer(browser), { page } = watch;
    await page.addInitScript(() => {
      if (self !== parent) return;
      const connect = AudioNode.prototype.connect;
      window.sounded = 0;
      AudioNode.prototype.connect = function (to, ...rest) {
        if (to instanceof AudioDestinationNode && !this.context.ear) {
          const ear = this.context.ear = this.context.createAnalyser(), samples = new Float32Array(ear.fftSize = 1024), silence = this.context.createConstantSource();
          // An analyser that nothing plays into would keep its last samples.
          silence.offset.value = 0;
          connect.call(silence, ear); connect.call(ear, to); silence.start();
          setInterval(() => { if (this.context.state !== 'running') return; ear.getFloatTimeDomainData(samples); if (samples.some(value => Math.abs(value) > .001)) window.sounded = performance.now(); }, 15);
        }
        return connect.call(this, to instanceof AudioDestinationNode ? this.context.ear : to, ...rest);
      };
    });
    /** They say something from now on. */
    const talk = async () => { const now = await page.evaluate(() => performance.now()); await page.waitForFunction(now => window.sounded > now + 60, now); };
    /** They stop within a moment, wherever they were. */
    const quiet = async why => {
      const now = await page.evaluate(() => performance.now());
      await wait(1300);
      const late = await page.evaluate(now => window.sounded - now, now);
      assert.ok(late < 250, `${why}: still heard after ${Math.round(late)} ms`);
    };
    await page.goto(home);
    await page.waitForFunction(() => window.announced.length > 1);
    if (await page.locator('#sound').textContent() === 'Enable sound') {
      assert.equal(await page.evaluate(() => window.sounded), 0, 'Silent while blocked');
      await page.keyboard.press('Tab');
    }
    await talk();
    await press(page, 'Pause');
    await quiet('A pause');
    await press(page, 'Play');
    await talk();
    await stir(page); await page.locator('#speed').click();
    await talk();
    await press(page, 'Mute');
    assert.ok(await page.locator('#interlude').count(), 'They are still talking');
    await quiet('Sound off');
    await press(page, 'Unmute');
    await talk();
    await press(page, 'Next demonstration');
    await quiet('Going on');
    await watch.close();
  },
  /** Every visit and every round has another order. */
  async shuffling(browser) {
    const watch = await viewer(browser, usual, { anyOrder: true }), { page } = watch;
    const film = () => page.locator('#film .shot').evaluateAll(nodes => nodes.map(node => node.dataset.journey)), kind = id => journeyById(id).experience;
    const fair = order => {
      assert.deepEqual([...order].sort(), playlist('tour').map(item => item.id).sort());
      order.forEach((id, at) => assert.notEqual(kind(id), kind(order[(at + 1) % order.length]), 'Two of a kind apart'));
    };
    const seen = new Set();
    for (let i = 0; i < 4; i++) {
      await page.goto(home);
      const order = await film();
      fair(order);
      assert.equal(await marked(page), order[0]);
      assert.equal(await page.locator('#interlude').count(), Number(!community));
      seen.add(order.join());
    }
    assert.ok(seen.size > 1, 'Another visit, another order');
    // Past the last one a new round begins.
    const order = await film(), last = order.at(-1);
    await skip(page);
    await stir(page);
    await page.locator(`#film [data-journey=${last}]`).click();
    await skip(page);
    await onScreen(page, last);
    await press(page, 'Next demonstration');
    const next = await film();
    fair(next);
    assert.notDeepEqual(next, order);
    assert.equal(await marked(page), next[0]);
    assert.notEqual(kind(next[0]), kind(last));
    await watch.close();
  },

  async layouts(browser) {
    const watch = await viewer(browser), { page } = watch;
    // Smooth scrolling would still be on its way when the picture is measured.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await visit(page, '?journey=piano-challenge');
    await heard(page, 'piano-challenge', 'first-answer', 20_000);
    await press(page, 'Pause');
    const seen = page.frames().at(-1);
    for (const { id, viewport } of [...viewportProfiles, { id: '1366x768', ...usual }]) {
      await page.setViewportSize(viewport);
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
      assert.deepEqual(await page.evaluate(() => {
        const problems = [], sheet = document.querySelector('#dock').getBoundingClientRect(), frame = document.querySelector('iframe').getBoundingClientRect();
        if (document.documentElement.scrollWidth > innerWidth) problems.push('scrolls sideways');
        const app = document.querySelector('iframe'), bar = document.querySelector('#bar').getBoundingClientRect();
        if (app.offsetWidth !== innerWidth || app.offsetHeight !== innerHeight) problems.push('the app gave up room');
        if (Math.abs(frame.bottom - bar.top) > 1 || Math.abs(frame.width - frame.height * innerWidth / innerHeight) > 1 ||
          frame.left < -1 || frame.right > innerWidth + 1 || Math.abs(frame.top) > 1) problems.push('picture cropped, stretched or behind the handle');
        if (sheet.height > innerHeight * .62) problems.push(`the controls take ${Math.round(sheet.height)} of ${innerHeight}`);
        for (const node of document.querySelectorAll('#transport > *, #turn, #exit, #tab, #sound')) {
          const box = node.getBoundingClientRect();
          if (box.width < 44 || box.height < 44) problems.push(`${node.id} is ${box.width} × ${box.height}`);
          if (box.left < 0 || box.right > innerWidth || box.bottom > innerHeight) problems.push(node.id + ' is cut off');
        }
        const shot = document.querySelector('#film [aria-current]').getBoundingClientRect();
        if (shot.left < -1 || shot.right > innerWidth + 1) problems.push('the picture of this one is out of view');
        for (const node of document.querySelectorAll('.shot .still')) if (node.closest('#film') && node.getBoundingClientRect().height < 44) problems.push('small picture');
        return problems;
      }), [], id);
      await reviewScreenshot(page, { path: `${evidence}/layout-${id}.png` });
      await press(page, 'All demonstrations');
      assert.ok(await page.locator('#browse').evaluate(node => node.scrollWidth <= node.clientWidth && node.getBoundingClientRect().right <= innerWidth), id);
      if (['phone', 'phone-landscape'].includes(id)) await reviewScreenshot(page, { path: `${evidence}/browse-${id}.png` });
      await press(page, 'Close');
    }
    assert.ok(seen);
    await watch.close();
  },
};

/** The app in Watch is the app. Compare what is drawn, at the same moment, in both. */
const parts = {
  'note-names': ['first-answer', '.shell-area, .practice-play :is(.staff, .answer)'],
  'piano-challenge': ['first-answer', '.practice-play :is(.staff, .piano-key)'],
  'chromatic-tug': ['colored', '.tug-inline :is(.tug-yard, .tug-top, .tug-marks, button)'],
  // Watch rests three fingertips on the valves, so those look different on purpose.
  'trumpet-warm-up': ['two-valves', '.warm-up :is(.staff, .warm-up-note)'],
  'mutt-merge': ['won', '.dw-board, .dw-cell, .dw-feedback, .dw-feedback h2'],
  'bugle-call': ['slide', '.explorer-reading, .slide-rail, .slide-rail > span, .explorer select'],
  // The whole board, with its header and dock. The timer runs on, so its digits are left out.
  'rehearsal-board': ['getting-ready', '.app-header, .dock, .dock button, .countdown, textarea, button.pet'],
  'count-then-play': ['checked', '.shell-area, .passage, .notation svg, .counting-totals'],
};
const drawn = nodes => nodes.filter(node => node.getClientRects().length).map(node => {
  const box = node.getBoundingClientRect(), style = getComputedStyle(node);
  return [node.ariaLabel ?? node.className.baseVal ?? node.className, [box.x, box.y, box.width, box.height].map(Math.round).join(' '),
    ...['color', 'backgroundColor', 'backgroundImage', 'borderColor', 'borderRadius', 'opacity', 'fontFamily', 'fontSize', 'fontWeight'].map(name => style[name])].join(' | ');
});
const parity = (id, size, theme) => ({ name: `${id} looks the same at ${size} in ${theme}`, async run(browser) {
  const options = size === '1366x768' ? usual : profile(size), [milestone, selector] = parts[id];
  // The rope and the notes bob and breathe, so compare them at rest.
  const calm = { ...options, reducedMotion: 'reduce' };
  const ordinary = await browser.newContext({ ...calm, serviceWorkers: 'block' });
  // Watch leaves out the line about offline use, which has nothing to say in a demonstration.
  await ordinary.addInitScript(() => addEventListener('DOMContentLoaded', () => document.head.append(Object.assign(document.createElement('style'), { textContent: '#offline-status, .dock-status { display: none !important }' }))));
  const watch = await viewer(browser, calm), { page } = watch;
  // Compare at native size from the start. Firefox snaps scrolling to the scaled
  // frame's pixel grid, even if the bar is removed later for the screenshot.
  await page.addInitScript(() => {
    if (self === parent) addEventListener('DOMContentLoaded', () => { document.querySelector('#dock').style.display = 'none'; });
  });
  await page.addInitScript(([milestone, theme]) => { if (self === parent) { window.holdAt = milestone; localStorage.setItem('tuno.theme.v1', theme); } }, [milestone, theme]);
  // Together, because a timer in the ordinary app runs on.
  const [{ page: app }] = await Promise.all([performJourney(ordinary, origin, id, { stopAt: milestone, theme }),
    visit(page, '?journey=' + id).then(() => heard(page, id, milestone, 30_000))]);
  const frame = page.frames().at(-1);
  await app.bringToFront();
  // A pointer that presses for real can nudge the page by a pixel first. Anything more is a difference.
  const [here, there] = await Promise.all([app, frame].map(view => view.evaluate(() => scrollY)));
  assert.ok(Math.abs(here - there) <= 2, `The pages are scrolled alike, not ${there} and ${here}`);
  if (here !== there) await app.evaluate(y => scrollTo({ top: y, behavior: 'instant' }), there);
  const real = await app.locator(selector).evaluateAll(drawn);
  const shown = await frame.locator(selector).evaluateAll(drawn);
  await reviewScreenshot(app, { path: `${evidence}/parity-${id}-${size}-${theme}-app.png` });
  await reviewScreenshot(page, { path: `${evidence}/parity-${id}-${size}-${theme}-watch.png` });
  assert.ok(real.length);
  assert.deepEqual(shown, real);
  await watch.close(); await ordinary.close();
} });

try {
  const jobs = [
    ...community ? [] : [{ name: 'idle', run: sections.idle }],
    ...['count-then-play', 'yard-guard', 'rhythm-craft', 'bugle-call', 'tuner-trail', 'rehearsal-board', 'mutt-merge', 'chromatic-tug', 'piano-challenge', 'note-names', 'bass-fixed-do', 'trumpet-warm-up', 'big-dream'].map(journeyById).filter(journey => catalog.includes(journey)).map(playing),
    // The player is the same in both editions, and its sections name official journeys and apps.
    ...Object.entries(sections).filter(([name]) => name !== 'idle' && (!community || name === 'layouts')).map(([name, run]) => ({ name, run })),
    ...Object.keys(parts).filter(id => catalog.some(journey => journey.id === id)).map(id => parity(id, '1366x768', 'sunny')),
    parity('piano-challenge', 'phone', 'under'), parity('note-names', 'phone-landscape', 'classic'), parity('chromatic-tug', 'phone', 'sunny'),
  ].filter(job => !only || only.some(name => job.name.includes(name)));
  assert.equal(catalog.length, community ? 11 : 13, 'Give a new journey a place in this list and in views');
  const slow = [];
  await workers(jobs.map(job => ({ ...job, async run(browser) {
    const began = Date.now();
    try { await job.run(browser); }
    catch (error) {
      await Promise.all(browser.contexts().flatMap(context => context.pages()).map((page, index) =>
        page.screenshot({ path: `${evidence}/failed-${job.name.replaceAll(' ', '-')}-${index}.png` }).catch(() => {})));
      throw error;
    } finally {
      slow.push([Date.now() - began, job.name]);
      await Promise.all(browser.contexts().map(context => context.close()));
    }
  } })), () => ({ chromium, firefox })[engine].launch(), { size: 5 });
  console.log(slow.sort((a, b) => b[0] - a[0]).slice(0, 5).map(([ms, name]) => `${name} ${(ms / 1000).toFixed(0)} s`).join(', '));
  console.log(`Watch passed in ${engine}: ${jobs.length} sections`);
} finally { await front.close(); }
