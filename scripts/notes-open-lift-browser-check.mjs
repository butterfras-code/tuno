// Lifting plays open for winds. Strings require an independent attack even with every finger lifted.
import { practiceResult, choosePreset, notesMode, printedNote, setPacing, startPractice } from './notes-setup-helpers.mjs';
import { captureFailure } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { openMethods } from './notes-hand-checks.mjs';
import { inputInstruments } from '../src/apps/tunotes/domain/input.ts';
import { chromatic, parsePitch } from '../src/apps/tunotes/domain/notation.ts';
import { fingeringFor } from '../src/apps/tunotes/domain/fingering.ts';
import { fingerPositions, isOpenFingering, parseFingering } from '../src/shared/input/fingering-code.ts';

const engine = process.env.TUNO_BROWSER || 'chromium';
const browser = await ({ chromium, firefox })[engine].launch();
const host = await hostBuild();
const errors = [];

async function open(instrument, { pace = 'Normal', touch = false, preset = `${instrument}-starter`, highest = false, saved = false } = {}) {
  const context = await browser.newContext({ viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 800 }, hasTouch: touch, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const page = await context.newPage(); page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(({ highest, saved }) => {
    if (saved) { localStorage.setItem('tunotes:input-method', 'instrument'); localStorage.setItem('tunotes:input-instrument', saved); }
    localStorage.setItem('tunotes:fingering-tip-dismissed', 'true');
    // Leaves the shuffled notes in order, so the highest one would come first.
    if (highest) Math.random = () => .999;
    window.openPresses = 0;
    addEventListener('click', event => { if (event.target.closest?.('.fingering-open')) window.openPresses++; }, true);
    addEventListener('keydown', event => { if (event.key === ' ') window.openPresses++; }, true);
    // When each note appeared and when each answer was counted, from the page itself.
    window.timeline = [];
    const latest = {};
    addEventListener('DOMContentLoaded', () => new MutationObserver(records => {
      // Every prompt draws a new staff. Feedback only changes the one that is there.
      for (const { target } of records) {
        const kind = target.closest?.('.staff-panel') ? 'note' : target.closest?.('#practice-counts') ? 'count' : undefined;
        const shown = kind === 'note' ? document.querySelector('.practice-play .staff') : kind && target.closest('#practice-counts').textContent;
        if (!shown || latest[kind] === shown) continue;
        latest[kind] = shown; window.timeline.push({ kind, at: performance.now() });
      }
    }).observe(document.body, { subtree: true, childList: true }));
  }, { highest, saved: saved && instrument });
  await page.goto(new URL('/notes/', host.url).href);
  await choosePreset(page, preset);
  await setPacing(page, pace);
  if (pace === 'Auto Every') {
    await page.locator('.auto-toggle', { hasText: 'Metronome' }).click();
    await page.getByLabel('Tempo in BPM', { exact: true }).fill('150');
    await page.getByLabel('Tempo in BPM', { exact: true }).press('Tab');
    await page.waitForFunction(() => !document.querySelector('.auto-toggle:last-child input').checked);
  }
  await notesMode(page, 'Practice');
  await startPractice(page);
  if (saved) { await page.locator('.fingering-input, .string-attack').first().waitFor(); return page; }
  await openMethods(page);
  await page.getByRole('button', { name: /^Choose instrument/ }).click();
  await page.locator(`.instrument-picker [data-instrument="${instrument}"]`).click();
  await page.locator('.fingering-input, .string-attack').first().waitFor();
  return page;
}
const chartOf = instrument => { const item = inputInstruments.find(entry => entry.value === instrument); return fingeringFor(item.instrument, item.valves); };
const primary = (chart, note) => chart.pitches[chromatic(parsePitch(note.replace('♯', '#').replace('♭', 'b')))][0];
const counts = async page => { const [, correct, attempts] = /(\d+) correct \/ (\d+) attempts/.exec(await page.locator('#practice-counts').textContent()); return { correct: Number(correct), attempts: Number(attempts) }; };
const attempted = (page, count, timeout = 5000) => page.waitForFunction(count => Number(/\/ (\d+) attempts/.exec(document.querySelector('#practice-counts').textContent)[1]) >= count, count, { timeout });

/** Restart after choosing the instrument so the round begins with fingering input on. */
async function restart(page) {
  await page.getByRole('button', { name: 'Finish', exact: true }).click();
  await practiceResult(page, 'Retry').waitFor();
  await practiceResult(page, 'Retry').click();
  await page.locator('.preview-start:visible, .practice-play:visible').first().waitFor();
  if (await page.locator('.preview-start').isVisible()) await page.locator('.preview-start').click();
  await page.locator('.practice-view[data-screen="playing"] :is(.fingering-input,.string-attack)').first().waitFor();
}
/** Keys, or contacts on the pads. Chromium gets real touches; Playwright offers Firefox only a mouse pointer to hold. */
async function hands(page, chart, touch) {
  const cdp = touch && engine === 'chromium' ? await page.context().newCDPSession(page) : undefined;
  const held = code => fingerPositions.filter(name => parseFingering(code).fingers[name].length).map(name => chart.fingers.find(finger => finger.position === name));
  let keys = [], down = false;
  return {
    async press(code) {
      down = true;
      const fingers = held(code);
      if (!touch) { keys = fingers.map(finger => finger.key); for (const key of keys) await page.keyboard.down(key); return; }
      const points = [];
      for (const [id, finger] of fingers.entries()) {
        const box = await page.getByRole('button', { name: finger.accessibleLabel, exact: true }).boundingBox();
        points.push({ x: box.x + box.width / 2, y: box.y + box.height / 2, id });
      }
      if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points });
      else { assert.equal(points.length, 1, 'one mouse pointer holds one finger'); await page.mouse.move(points[0].x, points[0].y); await page.mouse.down(); }
    },
    async lift() {
      if (!down) return;
      down = false;
      if (!touch) { for (const key of keys) await page.keyboard.up(key); keys = []; }
      else if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      else await page.mouse.up();
    },
  };
}
/** Plays `notes` notes, letting go as soon as each one counts, or after the next note has been read. */
async function play(page, instrument, notes, { touch = false, hold = 0, look = async () => {} } = {}) {
  const chart = chartOf(instrument), hand = await hands(page, chart, touch), played = [];
  let down = false;
  const start = (await counts(page)).attempts;
  for (let i = 0; i < notes; i++) {
    // Correct Only shows the answered note briefly before the next one.
    await page.waitForFunction(count => window.timeline.filter(entry => entry.kind === 'note').length >= count, played.at(-1)?.next ?? 0);
    const shown = await page.evaluate(() => window.timeline.filter(entry => entry.kind === 'note').length);
    const note = await printedNote(page), open = isOpenFingering(primary(chart, note));
    played.push({ note, open, next: shown + 1 });
    await look(note, open);
    if (down) { await page.waitForTimeout(hold); await hand.lift(); down = false; }
    if (!open) {
      await hand.press(primary(chart, note)); down = true;
      await attempted(page, start + i + 1);
      if (!hold) { await hand.lift(); down = false; }
    } else await attempted(page, start + i + 1);
  }
  if (down) await hand.lift();
  assert.deepEqual(await counts(page), { correct: start + notes, attempts: start + notes });
  assert.ok(played.some(entry => entry.open) && played.some(entry => !entry.open));
  assert.ok(!played.some((entry, i) => entry.open && played[i + 1]?.open), 'never two open notes in a row');
  assert.equal(await page.evaluate(() => window.openPresses), 0, 'Open and Space were never pressed');
  return played;
}
/** Tap an actual string even on an open note. Firefox uses the one-pointer option. */
async function playStrings(page, instrument, notes) {
  const chart = chartOf(instrument);
  const cdp = engine === 'chromium' ? await page.context().newCDPSession(page) : undefined;
  if (!cdp) await page.locator('.string-sticky').click();
  for (let i = 1; i <= notes; i++) {
    const note = await printedNote(page);
    const [string, stop] = primary(chart, note).split(':');
    const attack = page.locator(`.string-attack[data-string="${string}"]`);
    const finger = page.locator(`.string-stop[data-placement="${stop[0]}"]`);
    const offset = stop.endsWith('-') ? -1 : stop.endsWith('+') ? 1 : 0;
    const contact = async pad => {
      const box = await pad.boundingBox();
      const span = Number(await pad.getAttribute(offset < 0 ? 'data-above' : 'data-below'));
      return { x:box.x + box.width/2, y:box.y + box.height/2 + (pad === finger ? offset*span*.39 : 0) };
    };
    if (cdp) {
      const points = [];
      for (const pad of stop === '0' ? [attack] : [finger, attack]) {
        points.push({ ...await contact(pad), id: points.length });
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      if (stop !== '0') { const {x,y} = await contact(finger); await page.touchscreen.tap(x,y); }
      await attack.tap();
    }
    await attempted(page, i);
    await page.waitForTimeout(300);
    assert.deepEqual(await counts(page), { correct: i, attempts: i });
  }
  assert.equal(await page.evaluate(() => window.openPresses), 0);
  await cdp?.detach();
}
/** Shortest time between an open note appearing and its answer counting. */
async function readingTimes(page, played) {
  const timeline = await page.evaluate(() => window.timeline.map(({ kind, at }) => ({ kind, at })));
  const last = played.length, notes = timeline.filter(entry => entry.kind === 'note').slice(-last - 1), done = timeline.filter(entry => entry.kind === 'count').slice(-last);
  return played.flatMap(({ open }, i) => {
    const shown = notes.findLast(entry => entry.at < done[i].at - 5);
    return open ? [done[i].at - shown.at] : [];
  });
}

try {
  // Each scene has its own browser context. Firefox windows take focus from each other, and losing focus
  // rightly cancels an answer, so its scenes take turns.
  let turn = Promise.resolve();
  const scenes = await Promise.allSettled([
    ['the first note is fingered', async () => {
      const page = await open('trumpet-bb', { highest: true });
      await restart(page);
      const note = await printedNote(page);
      assert.ok(!isOpenFingering(primary(chartOf('trumpet-bb'), note)), `the round started on open ${note}`);
      await page.context().close();
    }],
    ['the first round of a visit starts fingered when the instrument is remembered', async () => {
      const page = await open('trumpet-bb', { highest: true, saved: true });
      const note = await printedNote(page);
      assert.ok(!isOpenFingering(primary(chartOf('trumpet-bb'), note)), `the round started on open ${note}`);
      await page.context().close();
    }],
    ['an open note left waiting earns nothing after Finish', async () => {
      const page = await open('trumpet-bb', { pace: 'Correct Only', saved: true });
      const chart = chartOf('trumpet-bb'), hand = await hands(page, chart, false);
      let i = 1;
      for (; ; i++) {
        const note = await printedNote(page);
        if (isOpenFingering(primary(chart, note))) break;
        await hand.press(primary(chart, note)); await attempted(page, i); await hand.lift(); await page.waitForTimeout(300);
      }
      await page.getByRole('button', { name: 'Finish', exact: true }).click();
      await practiceResult(page, 'Retry').waitFor();
      const result = page.locator('#result-summary'), before = await result.innerText();
      assert.match(before, new RegExp(`${i - 1} attempts`));
      await page.waitForTimeout(1500);
      assert.equal(await result.innerText(), before); assert.equal((await counts(page)).attempts, i - 1);
      await page.context().close();
    }],
    ['keyboard, Normal, trumpet', async () => {
      const page = await open('trumpet-bb'); await restart(page);
      const played = await play(page, 'trumpet-bb', 8, { hold: 450 });
      for (const time of await readingTimes(page, played)) assert.ok(time >= 600, `an open note counted after ${time} ms`);
      await page.context().close();
    }],
    ['touch, Normal, violin', async () => {
      const page = await open('violin', { touch: true }); await restart(page);
      await playStrings(page, 'violin', 8);
      await page.context().close();
    }],
    ['keyboard, Correct Only, horn, letting go at once', async () => {
      const page = await open('horn-f', { pace: 'Correct Only' }); await restart(page);
      const played = await play(page, 'horn-f', 8);
      for (const time of await readingTimes(page, played)) assert.ok(time >= 950, `an open note counted after ${time} ms`);
      await page.context().close();
    }],
    ['touch, Correct Only, viola, letting go at once', async () => {
      const page = await open('viola', { pace: 'Correct Only', touch: true }); await restart(page);
      await playStrings(page, 'viola', 10);
      await page.context().close();
    }],
    ['keyboard, Auto Every, trumpet, letting go at once, then stopping', async () => {
      const page = await open('trumpet-bb', { pace: 'Auto Every' });
      await restart(page);
      const chart = chartOf('trumpet-bb'), hand = await hands(page, chart, false);
      await page.waitForFunction(() => document.querySelector('.practice-beats').dataset.countingIn === 'false');
      let opens = 0;
      for (let i = 1; i <= 8; i++) {
        const note = await printedNote(page), was = await page.evaluate(() => window.timeline.filter(entry => entry.kind === 'note').length);
        if (isOpenFingering(primary(chart, note))) opens++;
        else await hand.press(primary(chart, note));
        await attempted(page, i); await hand.lift();
        assert.deepEqual(await counts(page), { correct: i, attempts: i });
        if (i < 8) await page.waitForFunction(count => window.timeline.filter(entry => entry.kind === 'note').length > count, was);
      }
      assert.ok(opens);
      // Walking away: at most the next note can still be an open one that follows an answer.
      await attempted(page, 14, 15000);
      assert.ok((await counts(page)).correct <= 9);
      assert.equal(await page.evaluate(() => window.openPresses), 0);
      await page.context().close();
    }],
    ['leaving the page earns nothing', async () => {
      const page = await open('trumpet-bb', { pace: 'Correct Only' }); await restart(page);
      const chart = chartOf('trumpet-bb'), hand = await hands(page, chart, false);
      for (let i = 1; ; i++) {
        const note = await printedNote(page);
        if (isOpenFingering(primary(chart, note))) break;
        await hand.press(primary(chart, note)); await attempted(page, i); await hand.lift(); await page.waitForTimeout(300);
      }
      const before = await counts(page);
      await page.evaluate(() => dispatchEvent(new Event('blur')));
      await page.waitForTimeout(1800);
      assert.deepEqual(await counts(page), before);
      // The button still answers, and so do Space and a press and lift.
      await page.getByRole('button', { name: 'Open (Space)', exact: true }).click();
      assert.equal((await counts(page)).correct, before.correct + 1);
      await page.context().close();
    }],
  ].filter(([label]) => label.includes(process.argv[2] ?? '')).map(async ([label, run]) => {
    const before = turn;
    let done;
    turn = new Promise(resolve => { done = resolve; });
    if (engine === 'firefox') await before;
    try { await run(); console.log(`${engine}: ${label}`); }
    catch (error) { error.message = `${label}: ${error.message}`; console.error(`FAILED ${error.message}`);
      throw error; }
    finally { done(); }
  }));
  const failed = scenes.find(scene => scene.status === 'rejected');
  if (failed) throw failed.reason;
  assert.deepEqual(errors, []);
  console.log(`Open notes by lifting passed in ${engine}.`);
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally {
  await browser.close();
  await host.close();
}
