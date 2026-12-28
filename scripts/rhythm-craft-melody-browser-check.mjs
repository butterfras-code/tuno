import assert from 'node:assert/strict';
import { LOW, middle, place, point, pull, target, trumpet } from './rhythm-craft-melody-driver.mjs';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { captureFailure } from './verification-screenshots.mjs';
import { primaryViewports } from './viewport-profiles.mjs';

// Rhythm Craft's optional melodic mode, played with a real pointer and keyboard. The puzzle is read only from the drawn
// blueprint, so finishing it also proves that the blueprint's geometry says enough to be translated into notation.
const engine = process.env.TUNO_BROWSER || 'chromium';
const browser = await ({ chromium, firefox })[engine].launch();
const host = await hostBuild();
const url = new URL('/rhythm/?game=rhythm-craft&theme=sunny', host.url).href;

async function open({ width = 1366, height = 650, touch = false, melodic = true } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.errors = [];
  page.on('pageerror', error => page.errors.push(String(error)));
  await page.addInitScript(([range, on]) => {
    let seed = 777;
    Math.random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    window.tones = [];
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (when) { window.tones.push(this.frequency.value); return start.call(this, when); };
    if (localStorage.getItem('tuno:rhythm-craft:entry')) return;
    localStorage.setItem('tuno:rhythm-craft:entry', JSON.stringify({ presetId: 'uno-1', buildGoal: 'house', walkthroughDismissed: true }));
    localStorage.setItem('tunotes:class-personal-range', JSON.stringify(range));
    if (on) localStorage.setItem('tuno:rhythm-craft:melody', JSON.stringify({ enabled: true }));
  }, [trumpet, melodic]);
  await page.goto(url);
  if (melodic) await page.waitForSelector('.rc-melody-change:not([disabled])');
  await page.locator('.rc-start-btn').click();
  await page.waitForSelector(melodic ? '.rc-melody-staff' : '.rc-notation-svg');
  return page;
}
const geometry = page => page.evaluate(() => [...document.querySelectorAll('[data-bp-kind]')]
  .map(g => [g.dataset.bpKind, g.dataset.bpMeasure, g.dataset.bpX, g.dataset.bpW, g.dataset.bpY].join()).join(';'));
const notes = page => page.locator('.rc-placed-body').evaluateAll(all => all.map(b => b.getAttribute('aria-label').split(' — ')[0]));
const tones = page => page.evaluate(() => window.tones.splice(0).filter(f => f < 2000).map(f => Math.round(f * 10) / 10));

const concert = half => Math.round(440 * 2 ** ((LOW + half - 2 - 69) / 12) * 10) / 10;

try {
  // First visit, with no saved settings or tuNotes range. Exercise the actual setup button.
  const fresh = await browser.newPage();
  fresh.setDefaultTimeout(10_000);
  // The LAN preview runs over HTTP. SVG IDs must work without secure-context APIs.
  await fresh.addInitScript(() => Object.defineProperty(crypto, 'randomUUID', { value: undefined }));
  await fresh.goto(url);
  const toggle = fresh.getByRole('button', { name: 'Melodic mode', exact: true });
  assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
  await toggle.click();
  await fresh.locator('.rc-melody-change:enabled').waitFor();
  assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
  await fresh.locator('.rc-start-btn').click();
  await fresh.locator('.rc-melody-staff').waitFor();
  await fresh.close();

  // Off by default: nothing melodic on screen, and the suite's range is never read or written.
  const plain = await open({ melodic: false });
  assert.equal(await plain.locator('.rc-melody-staff, .rc-labels-btn:visible, .rc-staff-start:visible').count(), 0);
  assert.equal(await plain.evaluate(() => localStorage.getItem('tuno:rhythm-craft:melody')), null);
  // Tapping a placed piece selects it here too. Remove takes it away.
  await plain.locator('[data-piece-key="note:quarter"]').click();
  await plain.locator('.rc-slot').first().click();
  while (await plain.locator('.rc-piece[aria-pressed="true"]').count()) await plain.keyboard.press('Escape');
  await plain.keyboard.press('Escape');
  await plain.locator('.rc-placed-body').click();
  assert.equal(await plain.locator('.rc-placed.is-active').count(), 1, 'a tap selects');
  await plain.keyboard.press('ArrowRight');
  assert.match((await notes(plain))[0], /Beat 2$/);
  await plain.getByRole('button', { name: 'Remove', exact: true }).click();
  assert.equal(await plain.locator('.rc-placed').count(), 0);
  await plain.locator('.rc-undo-btn').click();
  assert.equal(await plain.locator('.rc-placed').count(), 1);
  assert.deepEqual(plain.errors, []);
  await plain.context().close();

  const page = await open(), work = page.locator('.rc-placed-body'), puzzle = await target(page), before = await geometry(page);
  assert.equal(await page.locator('.rc-labels-btn').getAttribute('aria-pressed'), 'false', 'pitch labels start off');
  // The first pitch is marked with a dashed notehead that has no stem, flag or fill to give its length away.
  const startMark = page.locator('.rc-melody-staff .rc-staff-start');
  assert.equal(await startMark.getAttribute('data-position'), String(puzzle.find(item => item.kind === 'note').step));
  assert.equal(await startMark.locator('.rc-staff-stem, [data-flag]').count(), 0);
  assert.equal(await startMark.locator('.rc-staff-start-head').evaluate(head => getComputedStyle(head).fill), 'none');
  await tones(page);
  await place(page, puzzle[0]);
  assert.equal(await startMark.count(), 0, 'the mark gives way to the student’s note');
  assert.deepEqual(await tones(page), [concert(puzzle[0].half)], 'a placed note sounds once, at concert pitch');
  const first = await notes(page);

  // Pitch and time stay separate under an unsteady hand.
  const here = await middle(work.first()), size = (await point(page, puzzle[0])).step, up = puzzle[0].step < 3 ? -1 : 1;
  await pull(page, here, { x: here.x + 4, y: here.y + up * size * 2 });
  const [moved] = await notes(page);
  assert.notEqual(moved, first[0]);
  assert.equal(moved.split(' at ')[1], first[0].split(' at ')[1], 'a vertical drag keeps the beat');
  assert.equal((await tones(page)).length > 0, true, 'a new pitch is heard');
  await page.locator('.rc-undo-btn').click();
  assert.deepEqual(await notes(page), first, 'undo restores the pitch');

  // Labels are a view, not a new puzzle.
  await page.locator('.rc-labels-btn').click();
  assert.equal(await geometry(page), before);
  assert.deepEqual(await notes(page), first);
  await page.locator('.rc-labels-btn').click();

  for (const item of puzzle.slice(1)) await place(page, item);
  // One wrong pitch: the rhythm is credited and the answer stays the student's to find.
  const last = puzzle.findLastIndex(item => item.kind === 'note'), key = puzzle[last].step < 3 ? ['ArrowUp', 'ArrowDown'] : ['ArrowDown', 'ArrowUp'];
  await work.nth(last).focus();
  await page.keyboard.press(key[0]);
  await page.locator('.rc-submit-btn').click();
  const says = page.locator('.rc-app');
  await says.getByText(/The rhythm fits! One note/).first().waitFor();
  await work.nth(last).focus();
  await page.keyboard.press(key[1]);
  await tones(page);
  await page.getByRole('button', { name: 'Play response' }).click();
  await page.waitForFunction(() => window.tones.filter(f => f < 2000).length > 0);
  assert.equal((await tones(page))[0], concert(puzzle.find(item => item.kind === 'note').half));
  await page.locator('.rc-submit-btn').click();
  await says.getByText(/Blueprint matched!/).first().waitFor();

  // Change notes holds tuNotes' own Chromatic Tug. Escape drops a draft, Apply keeps it.
  const opener = page.locator('.rc-change-notes-btn'), notesWindow = page.locator('.rc-notes-window');
  const focusReturns = () => page.waitForFunction(() => document.activeElement?.classList.contains('rc-change-notes-btn'));
  const chooseBigFive = async () => {
    await opener.click();
    await notesWindow.locator('.chromatic-tug .tug-presets').click();
    await page.locator('dialog.range-picker-dialog:modal button', { hasText: 'Big 5' }).click();
    await page.waitForFunction(() => !document.querySelector('dialog.range-picker-dialog:modal'));
  };
  const savedPool = () => page.evaluate(() => JSON.parse(localStorage.getItem('tunotes:class-personal-range')).pool.join(' '));
  const pool = await savedPool();
  await chooseBigFive();
  await page.keyboard.press('Escape');
  await focusReturns();
  assert.equal(await notesWindow.isVisible(), false);
  assert.equal(await savedPool(), pool, 'Escape keeps the saved notes');
  assert.equal(await geometry(page), before);
  await chooseBigFive();
  await notesWindow.getByRole('button', { name: 'Apply', exact: true }).click();
  await focusReturns();
  assert.equal((await savedPool()).split(' ').length, 5, 'Apply saves the notes for the suite');
  assert.notEqual(await geometry(page), before, 'new notes bring a new blueprint');
  assert.deepEqual(page.errors, []);
  await page.context().close();

  for (const { id: name, viewport: { width, height }, hasTouch: touch } of primaryViewports) {
    const sized = await open({ width, height, touch });
    const wide = await sized.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(wide <= 0, `${name}: no sideways page scroll (${wide}px)`);
    const staff = await sized.locator('.rc-notation-svg').boundingBox();
    assert.ok(staff.y >= 0 && staff.y + staff.height <= height, `${name}: the staff is in view without scrolling`);
    await target(sized);
    assert.deepEqual(sized.errors, []);
    await sized.context().close();
  }
  console.log(`${engine}: Rhythm Craft melodic mode placement, pitch edits, undo, labels, transposition, feedback, range editor and ${primaryViewports.length} viewports passed.`);
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally {
  await browser.close();
  await host.close();
}
