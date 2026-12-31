/** Every screen with a piano: the keys fit their panel, each finger lands on the key it sees, and a tap plays that key.
 * The live class has its own copy of this in classroom/continued-practice-browser-test.mjs, because it needs a room.
 * PIANO_SCREENSHOTS=<folder> keeps the pictures for review. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { keySignature } from '../src/apps/tunotes/domain/notation.ts';
import { captureRange, notesAdapter, resolveSharedPreset } from '../src/apps/tunotes/sharing.ts';
import { captureYardRange, yardAdapter } from '../src/apps/tunotes/yard-sharing.ts';
import { gameNotes, memoryAdapter, relayAdapter } from '../src/apps/tunotes/arcade-sharing.ts';
import { activityUrl } from '../src/shared/sharing/activity-link.ts';
import { openMethods } from './notes-hand-checks.mjs';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { captureFailure } from './verification-screenshots.mjs';
import { primaryViewports } from './viewport-profiles.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium', folder = process.env.PIANO_SCREENSHOTS;
if (folder) await mkdir(folder, { recursive: true });
const browser = await ({ chromium, firefox })[engine].launch(), host = await hostBuild(), errors = [];
const landscape = [[932, 430], [915, 412], [844, 390], [740, 360], [667, 375], [568, 320],
  // An 844 × 390 phone with a notch. The page doesn't ask for the area beside it, so the browser takes 47px from each side.
  [750, 342]].map(([width, height]) => ({ id: `landscape-${width}`, viewport: { width, height } }));
// Upright and sideways come first, while every game is still waiting for an answer.
const sizes = [...primaryViewports, ...landscape].sort((a, b) => first(b) - first(a));
function first({ viewport }) { return Number([390, 844].includes(viewport.width)); }
const frames = page => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));

// All twelve notes, so no key is switched off.
const notes = resolveSharedPreset({ id: 'custom-shared', name: 'All keys', clef: 'treble', range: ['C4', 'C5'], content: 'lines-and-spaces', key: keySignature('C'), accidentals: 'both', exactRange: true });
const lesson = mode => activityUrl(host.url, notesAdapter, { mode, ranges: [captureRange(notes, false, true)], pace: 'instant', intro: false, rules: { goal: 'timed', seconds: 60, scoring: 'adjusted' }, format: 'turns' });
const screens = {
  tone: { url: new URL('/tone/', host.url).href },
  practice: { url: await lesson('practice'), start: 'Start Practice', choose: true },
  challenge: { url: await lesson('challenge'), start: /^Start/, choose: true },
  'uno-says': { url: await activityUrl(host.url, memoryAdapter, { range: gameNotes(notes, 'piano'), showKeySignature: true, micOffset: '0' }), start: /^Start game/ },
  'yard-guard': { url: await activityUrl(host.url, yardAdapter, { expansionModel: 'yard-v1', input: 'piano', timerMode: 'endless', muted: true, range: captureYardRange(notes, 'piano', false, true) }), start: /^Start game/ },
  'hot-dog': { url: await activityUrl(host.url, relayAdapter, { players: 2, seats: [{ ...gameNotes(notes, 'piano'), instrument: '' }], showKeySignature: true, speed: 'Classic' }), start: /^Start relay/i },
};

/** Keys past the edge of anything that clips them, and points on a drawn key that belong to a different key. */
const layout = page => page.evaluate(() => {
  const piano = [...document.querySelectorAll('.piano')].find(el => el.checkVisibility());
  const keys = [...piano.children].filter(key => key.checkVisibility());
  const clip = { left: 0, right: innerWidth, top: -Infinity, bottom: Infinity };
  for (let el = piano.parentElement; el !== document.body; el = el.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(el), box = el.getBoundingClientRect();
    if (overflowX !== 'visible') { clip.left = Math.max(clip.left, box.left); clip.right = Math.min(clip.right, box.right); }
    if (overflowY !== 'visible') { clip.top = Math.max(clip.top, box.top); clip.bottom = Math.min(clip.bottom, box.bottom); }
  }
  const cut = [], stray = []; let covered = 0;
  keys.forEach((key, i) => {
    const box = key.getBoundingClientRect(), black = key.classList.contains('piano-key--black');
    if (box.left < clip.left - 1 || box.right > clip.right + 1 || box.top < clip.top - 1 || box.bottom > clip.bottom + 1) cut.push(i);
    // A white key shows its whole width only below the black keys.
    for (const down of black ? [.1, .5, .95] : [.75, .95]) for (const across of [.1, .5, .9]) {
      const x = box.left + box.width * across, y = box.top + box.height * down;
      if (x < 0 || x >= innerWidth || y < 0 || y >= innerHeight || x < clip.left || x > clip.right) continue;
      const found = document.elementsFromPoint(x, y).map(el => el.closest('.piano-key')).find(Boolean);
      if (!found) covered++;
      else if (found !== key) stray.push([i, across, down, keys.indexOf(found)]);
    }
  });
  return { count: keys.length, black: keys.filter(key => key.classList.contains('piano-key--black')).length, cut, stray, covered };
});
const visibleKeys = page => page.locator('.piano-key').filter({ visible: true });
/** Where a finger goes: the middle of a black key, or the front of a white one. */
async function tapKey(page, key) {
  await key.scrollIntoViewIfNeeded();
  const { x, y, width, height } = await key.boundingBox(), black = await key.evaluate(el => el.classList.contains('piano-key--black'));
  await page.touchscreen.tap(x + width / 2, y + height * (black ? .5 : .85));
}
const signs = { 'M -4 -17': 1, 'M -5 -22': -1 };
/** The sounding note on the staff, from where its notehead and sign are drawn. */
const written = page => page.locator('.practice-play .staff').first().evaluate((svg, signs) => {
  const y = Number(/translate\(\S+ (\S+)\)/.exec(svg.querySelector('.notehead').getAttribute('transform'))[1]);
  const step = (140 - y) / 10 + 2, mark = svg.querySelector('.note-accidental')?.getAttribute('d').slice(0, 8);
  return ([0, 2, 4, 5, 7, 9, 11][step % 7] + (signs[mark] ?? 0) + 12) % 12;
}, signs);

async function check([name, { url, start, choose }]) {
  const context = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, reducedMotion: 'reduce' }), page = await context.newPage();
  page.setDefaultTimeout(10000); page.on('pageerror', error => errors.push(error.message));
  await page.goto(url);
  if (start) await page.getByRole('button', { name: start }).first().click();
  if (choose) {
    await openMethods(page);
    await page.getByRole('button', { name: /^Choose instrument/ }).click();
    await page.locator('.instrument-picker [data-instrument="piano"]').click();
  }
  await visibleKeys(page).first().waitFor();
  // Uno Says holds the keys until its notes have been shown.
  await page.waitForFunction(() => [...document.querySelectorAll('.piano-key')].some(key => key.checkVisibility() && !key.closest('[inert]')));
  const failures = [];
  for (const { id, viewport } of sizes) {
    await page.setViewportSize(viewport); await frames(page); await page.waitForTimeout(150);
    const { count, black, cut, stray, covered } = await layout(page);
    // A narrow Tone keyboard scrolls sideways on purpose, with two more keys and "Swipe keys to explore".
    const swipes = name === 'tone' && viewport.width <= 650;
    // Tone fills a computer's window with as many octaves as leave each key wide enough.
    const across = name !== 'tone' ? 1 : viewport.width >= 1280 ? 3 : viewport.width >= 900 ? 2 : 1;
    assert.deepEqual([count, black], swipes ? [15, 6] : [across * 12 + 1, across * 5], `${name} at ${id}`);
    if (cut.length && !swipes) failures.push(`${name} at ${id}: keys ${cut} are cut off`);
    if (stray.length) failures.push(`${name} at ${id}: touch lands on another key ${JSON.stringify(stray)}`);
    // A finished game puts its result over the keys, which is fine once the first two sizes are done.
    if (covered && first({ viewport })) failures.push(`${name} at ${id}: ${covered} points on the keys are covered`);
    if (folder) await page.screenshot({ path: join(folder, `${engine}-${name}-${id}.png`) });
  }

  // Real taps, upright and sideways. The app must play the key under the finger, black or white.
  if (name === 'tone' || name === 'practice') for (const viewport of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
    await page.setViewportSize(viewport); await frames(page);
    const keys = visibleKeys(page), total = await keys.count();
    for (const sustain of name === 'tone' ? ['on', 'off'] : ['']) {
      if (sustain) {
        const button = page.getByRole('button', { name: /^Sustain/ });
        if (await button.textContent() !== `Sustain ${sustain}`) await button.click();
      }
      for (let i = 0; i < total; i++) {
        const at = `${name} ${viewport.width}×${viewport.height} ${sustain && 'sustain ' + sustain} key ${i}`;
        if (sustain) {
          await tapKey(page, keys.nth(i));
          await page.waitForFunction(i => [...document.querySelectorAll('.piano-key')].findIndex(key => key.ariaPressed === 'true') === i, i, { timeout: 3000 }).catch(() => failures.push(`${at} did not play`));
        } else {
          const read = async () => (await page.locator('#practice-counts').textContent()).match(/(\d+) correct \/ (\d+) attempts/).slice(1).map(Number);
          const [correct, attempts] = await read(), right = await written(page) === i % 12;
          await tapKey(page, keys.nth(i)); await frames(page);
          const after = await read();
          if (after[0] !== correct + right || after[1] !== attempts + 1) failures.push(`${at}: ${[correct, attempts]} became ${after}, expected ${right ? 'right' : 'wrong'}`);
        }
      }
    }
  }
  await context.close();
  return failures;
}
/** One to three octaves: the octave buttons slide the view one octave at a time, C7 stays the top, and nothing but a key or a picker changes the note. */
async function octaves() {
  const page = await browser.newPage({ viewport: { width: 1366, height: 650 } }), octave = page.locator('#view-tone .keyboard-octave-picker');
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(screens.tone.url); await visibleKeys(page).first().waitFor();
  const name = async at => (await visibleKeys(page).nth(at).getAttribute('aria-label')).replace('Select ', '');
  const view = async () => [await octave.locator('span').last().textContent(), await name(0), await name(await visibleKeys(page).count() - 1)];
  const down = page.getByRole('button', { name: '− Octave', exact: true }), up = page.getByRole('button', { name: '+ Octave', exact: true });
  const pressed = () => page.locator('.piano-key[aria-pressed=true]').filter({ visible: true }), chosen = page.locator('.note-picker-trigger');
  const keys = page.getByRole('group', { name: 'Keys on the keyboard', exact: true }), choose = name => keys.getByRole('button', { name, exact: true });
  assert.deepEqual(await view(), ['Octaves 3–5', 'C3', 'C6']);
  // Fifteen keys, and the note that is sounding, both outlast a change of range.
  await page.getByRole('button', { name: 'Play tone', exact: true }).first().click();
  await page.locator('.tone-play[aria-pressed=true]').waitFor();
  for (const [range, shown] of [['8', ['Octave 3', 'C3', 'C4']], ['22', ['Octaves 3–5', 'C3', 'C6']], ['15', ['Octaves 3–4', 'C3', 'C5']]]) {
    await choose(range).click();
    assert.deepEqual(await view(), shown);
    assert.match(await chosen.textContent(), /^B♭3/); assert.equal(await page.locator('.tone-play').getAttribute('aria-pressed'), 'true', `${range} keys keep the tone sounding`);
  }
  await page.locator('.tone-play').click();
  await page.reload(); await visibleKeys(page).first().waitFor();
  assert.deepEqual(await view(), ['Octaves 3–4', 'C3', 'C5'], 'the range is remembered');
  await page.getByRole('button', { name: 'Select G4', exact: true }).focus(); await page.keyboard.press('Enter');
  assert.deepEqual([await view(), await pressed().getAttribute('aria-label')], [['Octaves 3–4', 'C3', 'C5'], 'Select G4'], 'playing the second octave leaves the view alone');
  await down.click(); assert.equal(await pressed().count(), 0);
  await down.click(); assert.deepEqual(await view(), ['Octaves 1–2', 'C1', 'C3']); assert.equal(await down.isDisabled(), true);
  for (let i = 0; i < 4; i++) await up.click();
  assert.deepEqual(await view(), ['Octaves 5–6', 'C5', 'C7']); assert.equal(await up.isDisabled(), true);
  assert.equal(await page.locator('.piano-key:disabled').filter({ visible: true }).count(), 0);
  assert.match(await chosen.textContent(), /^G4/, 'browsing keeps the note');
  await page.getByRole('button', { name: 'Select C7', exact: true }).click(); assert.match(await chosen.textContent(), /^C7/);
  await page.setViewportSize({ width: 768, height: 1024 }); await frames(page);
  assert.deepEqual(await view(), ['Octave 5', 'C5', 'C6']); assert.match(await chosen.textContent(), /^C7/, 'a new size keeps the note');
  await up.click(); assert.deepEqual(await view(), ['Octave 6', 'C6', 'C7']);
  await page.setViewportSize({ width: 1366, height: 650 }); await frames(page);
  assert.deepEqual([await view(), await pressed().getAttribute('aria-label')], [['Octaves 5–6', 'C5', 'C7'], 'Select C7']);
  await down.click(); assert.deepEqual(await view(), ['Octaves 4–5', 'C4', 'C6']);
  // Every range offered keeps its keys wide enough for a finger, and three octaves reach C7.
  await choose('22').click(); for (let i = 0; i < 4 && await up.isEnabled(); i++) await up.click();
  assert.deepEqual(await view(), ['Octaves 4–6', 'C4', 'C7']);
  for (const width of [1920, 1366, 1280, 1180, 1024, 912, 768]) {
    await page.setViewportSize({ width, height: 800 }); await frames(page);
    const offered = await keys.isVisible() ? await keys.getByRole('button').evaluateAll(all => all.filter(node => !node.disabled).map(node => node.textContent)) : [];
    const most = Math.max(8, ...offered.map(Number));
    assert.equal(await visibleKeys(page).filter({ visible: true }).and(page.locator('.piano-key--white')).count(), most, `${width}px shows the most that fits`);
    const narrowest = await page.locator('.piano-key--white').evaluateAll(all => Math.min(...all.filter(node => node.checkVisibility()).map(node => node.getBoundingClientRect().width)));
    assert.ok(narrowest >= 48, `${width}px: ${most} keys are ${narrowest}px wide`);
    assert.equal(most, width >= 1280 ? 22 : width >= 900 ? 15 : 8, `${width}px`);
  }
  await page.close();
  return [];
}
try {
  assert.deepEqual((await Promise.all([...Object.entries(screens).map(check), octaves()])).flat(), []);
  assert.deepEqual(errors, []);
  console.log(`${engine}: piano keys fit and answer to their own touch on ${Object.keys(screens).length} screens at ${sizes.length} sizes.`);
} catch (error) { await captureFailure(browser, error); throw error; }
finally { await browser.close(); await host.close(); }
