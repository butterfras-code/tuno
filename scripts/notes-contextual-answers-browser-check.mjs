/** Contextual enharmonic answers (B08): the same buttons in the same places, whole families of second names, both ways to answer,
 * the keyboard with and without Shift, focus, speech, feedback, and inputs that cannot express a spelling.
 * Notes with 𝄪 and 𝄫 come from a fixture, because nothing in the app can choose, save or send one.
 * CONTEXT_SCREENSHOTS=<folder> keeps the pictures for review. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { build } from 'esbuild';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { captureFailure } from './verification-screenshots.mjs';
import { keySignature } from '../src/apps/tunotes/domain/notation.ts';
import { gameNotes, memoryAdapter } from '../src/apps/tunotes/arcade-sharing.ts';
import { resolveSharedPreset } from '../src/apps/tunotes/sharing.ts';
import { activityUrl } from '../src/shared/sharing/activity-link.ts';
import { primaryViewports, secondaryViewports } from './viewport-profiles.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium', folder = process.env.CONTEXT_SCREENSHOTS;
if (folder) await mkdir(folder, { recursive: true });
const bundle = await build({ entryPoints: ['scripts/contextual-answers-fixture.ts'], bundle: true, write: false, format: 'iife', globalName: 'context', define: { __COMMUNITY__: 'false' }, loader: { '.svg': 'dataurl', '.png': 'dataurl' } });
const host = await hostBuild(), browser = await ({ chromium, firefox })[engine].launch(), errors = [];
/** Entered by hand. Everyday button, then the second name, in words. */
const families = {
  single: { C: 'B sharp', F: 'E sharp', E: 'F flat', B: 'C flat' },
  sharps: { D: 'C double sharp', E: 'D double sharp', 'F sharp': 'E double sharp', G: 'F double sharp', A: 'G double sharp', B: 'A double sharp', 'C sharp': 'B double sharp' },
  flats: { 'B flat': 'C double flat', C: 'D double flat', D: 'E double flat', 'E flat': 'F double flat', F: 'G double flat', G: 'A double flat', A: 'B double flat' },
};
const everyday = ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'C sharp', 'D sharp', 'F sharp', 'G sharp', 'A sharp', 'D flat', 'E flat', 'G flat', 'A flat', 'B flat'].sort();
const sizes = [...primaryViewports, ...secondaryViewports.filter(size => ['chromebook-short', 'narrow', 'phone-landscape'].includes(size.id))];

try {
  const open = async ({ viewport, hasTouch }) => {
    const page = await (await browser.newContext({ viewport, hasTouch, reducedMotion: 'reduce' })).newPage();
    page.setDefaultTimeout(8000); page.on('pageerror', error => errors.push(error.message));
    await page.goto(new URL('/notes/?theme=sunny', host.url).href);
    // The app mounts after it has read saved work, which can be after the page has loaded. Its screen gives the fixture
    // its styles. Taking its place too early leaves two screens and two announcements.
    await page.locator('#home .practice-stage').first().waitFor({ state: 'attached' });
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    await page.evaluate(() => {
      const home = document.querySelector('#home'); home.replaceChildren(); home.style.cssText = 'display:block;height:auto;min-height:0;overflow:visible';
      const stage = document.createElement('div'); stage.className = `play-stage practice-stage${innerWidth <= 760 ? ' play-stage--compact' : ''}`; stage.style.cssText = 'display:block';
      home.append(stage); window.stage = stage;
      window.begin = exercise => { window.round?.dispose(); window.round = context.mount(stage, exercise); };
      window.board = () => [...stage.querySelectorAll('.answer')].filter(b => b.offsetParent).map(b => {
        const r = b.getBoundingClientRect(), also = b.querySelector('.answer-also'), own = b.querySelector('.answer-name');
        const ink = node => { const range = document.createRange(); range.selectNodeContents(node); const box = range.getBoundingClientRect(); return [box.left, box.right, box.top, box.bottom]; };
        return { box: [r.left + scrollX, r.top + scrollY, r.width, r.height].map(n => Math.round(n * 100) / 100), name: b.getAttribute('aria-label'), text: b.textContent, usable: b.getAttribute('aria-disabled') === 'false' && !b.disabled,
          dim: b.classList.contains('answer-unavailable'), also: also && { ink: ink(also), size: parseFloat(getComputedStyle(also).fontSize), own: ink(own) }, edge: [r.left, r.right, r.top, r.bottom], html: b.textContent + b.childElementCount + [...b.classList].filter(c => c !== 'answer-pending').sort().join(' ') };
      });
    });
    return page;
  };
  const board = page => page.evaluate(() => window.board());
  const asked = page => page.locator('.staff').getAttribute('data-asked');
  const said = page => page.locator('.answer-feedback-announcement').textContent();
  const last = page => page.evaluate(() => ({ ...round.session.last, equivalent: round.session.lastEquivalent }));
  const until = (page, note) => page.waitForFunction(note => document.querySelector('.staff')?.dataset.asked === note && round.session.state === 'running', note);
  const shot = async (page, name) => { if (folder) { await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: join(folder, `${engine}-${name}.png`) }); } };

  // ── The board at every size ──
  // One page at a time. With several pages in one busy browser, Firefox sometimes delivers no event for a press, even on a page
  // without any script of ours. The check would then read the previous answer's outcome and praise.
  for (const size of sizes) {
    const page = await open(size), press = button => size.hasTouch ? button.tap() : button.click();
    await page.evaluate(() => begin({ notes: 'F#4 E#4 F#4 F##4 G#4 Bbb4 G#4 Cb5 A4', key: 'E', ordered: true, pace: 'instant' }));
    await page.evaluate(() => document.fonts.ready);
    const ordinary = await board(page);
    assert.deepEqual([...new Set(ordinary.map(b => b.name))].sort(), everyday, size.id);
    assert.ok(ordinary.every(b => !b.also)); await shot(page, `${size.id}-1-ordinary`);
    const plainUsable = ordinary.filter(b => b.usable).map(b => b.name);
    const answered = () => page.evaluate(() => round.log.length);
    /** Presses a button. Exactly one new answer must be on record, so an earlier outcome can never stand in for this one. */
    const answer = async name => {
      const before = await answered();
      await press(page.locator('.answer:visible').and(page.getByRole('button', { name, exact: true })).first());
      assert.equal(await answered(), before + 1, `${size.id}: pressing ${name} records one answer`);
    };
    const steps = [['F♯4', 'F sharp'], ['E♯4', 'F or E sharp', 'single', 'Correct! E sharp sounds like F.'], ['F♯4', 'F sharp'], ['F𝄪4', 'G or F double sharp', 'sharps', 'Correct! F double sharp sounds like G.'],
      ['G♯4', 'G sharp'], ['B𝄫4', 'A or B double flat', 'flats', 'Correct! B double flat sounds like A.'], ['G♯4', 'G sharp'], ['C♭5', 'B or C flat', 'single', 'Correct! C flat sounds like B.'], ['A4', 'A']];
    for (const [i, [note, button, family, praise]] of steps.entries()) {
      await until(page, note); const now = await board(page), at = `${size.id} ${note}`;
      assert.deepEqual(now.map(b => b.box), ordinary.map(b => b.box), `${at}: no button moved or changed size`);
      if (!family) assert.deepEqual(now.map(b => b.html), ordinary.map(b => b.html), `${at}: the ordinary board is back, exactly`);
      else {
        const expected = families[family];
        for (const [index, b] of now.entries()) {
          const plain = ordinary[index].name, second = expected[plain];
          assert.equal(b.name, second ? `${plain} or ${second}` : plain, at);
          assert.equal(b.usable, !!second || plainUsable.includes(plain), `${at}: ${b.name}`); assert.equal(b.dim, !b.usable);
          if (!second) { assert.equal(b.also, null); continue; }
          assert.ok(b.also.size >= 13, `${at}: readable`);
          const [left, right, top, bottom] = b.edge;
          for (const ink of [b.also.ink, b.also.own]) assert.ok(ink[0] >= left && ink[1] <= right && ink[2] >= top - 1 && ink[3] <= bottom + 1, `${at}: ${b.name} fits`);
        }
        await shot(page, `${size.id}-2-${family}-${i}`);
      }
      await answer(button);
      const outcome = await last(page);
      assert.equal(outcome.correct, true, at); assert.equal(outcome.answer.letter + outcome.answer.accidental, outcome.pitch.letter + outcome.pitch.accidental, 'the record keeps the written name');
      if (praise) { assert.equal(await said(page), praise); await shot(page, `${size.id}-3-praise-${i}`); }
      else assert.doesNotMatch(await said(page), /sounds like/);
    }
    // Another button of the family is a wrong answer, and the message names what was written.
    await page.evaluate(() => begin({ notes: 'F##4 F##4', key: 'E', ordered: true, pace: 'instant' })); await until(page, 'F𝄪4');
    await answer('A or G double sharp');
    assert.equal((await last(page)).correct, false); assert.equal(await said(page), 'That was F𝄪.'); await shot(page, `${size.id}-4-wrong`);
    await page.context().close();
  }

  // ── Keyboard and focus ──
  const page = await open(sizes[1]), keys = page.keyboard;
  const one = async (note, press, expected, message, rest = {}) => {
    await page.evaluate(([note, rest]) => begin({ notes: note, ordered: true, key: 'E', ...rest }), [note, rest]); await press();
    const outcome = await page.evaluate(() => round.log.at(-1)?.correct);
    assert.equal(outcome, expected, `${note}: ${press}`); if (message) assert.equal(await said(page), message);
    for (const key of ['Shift', 'ArrowUp', 'ArrowDown']) await keys.up(key);
  };
  const chord = (...held) => async () => { for (const key of held) await keys.down(key); for (const key of held.reverse()) await keys.up(key); };
  await one('F##4', chord('Shift', 'ArrowUp', 'F'), true);
  await one('F##4', chord('ArrowUp', 'Shift', 'F'), true);
  await one('Bbb4', chord('Shift', 'ArrowDown', 'B'), true);
  await one('Bbb4', chord('ArrowDown', 'Shift', 'B'), true);
  assert.doesNotMatch(await said(page), /sounds like/, 'the exact spelling gets ordinary praise');
  await one('F##4', chord('g'), true, 'Correct! F double sharp sounds like G.');
  await one('E##4', chord('ArrowUp', 'f'), true, 'Correct! E double sharp sounds like F sharp.');
  await one('Fb4', chord('e'), true, 'Correct! F flat sounds like E.');
  await one('E#4', chord('ArrowUp', 'e'), true);
  await one('F##4', chord('ArrowUp', 'f'), false, 'That was F𝄪.');
  await one('F##4', chord('f'), undefined, 'Use Shift + ↑ + F for F𝄪');
  await one('F#4', chord('ArrowDown', 'g'), undefined); // G♭ is not in this exercise.
  await one('F#4 Gb4', chord('ArrowDown', 'g'), false, 'Same sound! It’s written F♯.');
  await one('Bb4 B4', chord('b'), undefined, 'Use ↓ + B for B♭');
  await one('E4 F4', chord('Shift', 'e'), true);
  // Shift is not a modifier without 𝄪 or 𝄫 in the exercise. Caps Lock and a held Shift stay harmless.
  await one('F#4', chord('Shift', 'ArrowUp', 'F'), true);
  // Shift released first, a release the page never sees, and a key held through the next question.
  await one('F#4 F##4', async () => { await keys.down('Shift'); await keys.down('ArrowUp'); await keys.up('Shift'); await keys.press('f'); }, true);
  await one('F##4 F##4', async () => {
    await keys.down('Shift'); await keys.down('ArrowUp'); await page.evaluate(() => dispatchEvent(new Event('blur')));
    assert.equal(await page.locator('.keycap-held, .answer-modifier').count(), 0); await keys.up('Shift'); await keys.up('ArrowUp'); await keys.press('g');
  }, true);
  await one('F##4 F##4', async () => { await keys.down('g'); await keys.down('g'); await keys.up('g'); assert.equal(await page.evaluate(() => round.log.length), 1, 'a held key answers once'); }, true);
  // Holding the arrow lights every button with such a name.
  await page.evaluate(() => begin({ notes: 'F##4', ordered: true, key: 'E' })); await keys.down('Shift'); await keys.down('ArrowUp');
  assert.deepEqual(await page.locator('.answer-modifier').evaluateAll(all => [...new Set(all.map(b => b.getAttribute('aria-label')))].sort()), Object.entries(families.sharps).map(pair => pair.join(' or ')).sort());
  await shot(page, 'keyboard-shift-up'); await keys.up('ArrowUp'); await keys.up('Shift');
  // Focus stays where the student left it, and the button waits.
  await page.evaluate(() => begin({ notes: 'E#4 F#4 E#4 F#4', ordered: true, key: 'E' })); const f = page.locator('.answer[data-letter="F"][data-accidental="0"]').first();
  await f.focus(); await keys.press('Enter'); await until(page, 'F♯4');
  assert.ok(await f.evaluate(b => b === document.activeElement && b.getAttribute('aria-disabled') === 'true' && b.getAttribute('aria-label') === 'F'));
  await keys.press('Enter'); await keys.press(' '); assert.equal(await page.evaluate(() => round.log.length), 1, 'it answers nothing now');
  await f.evaluate(b => b.blur()); assert.ok(await f.isDisabled());

  // ── Inputs that cannot express a spelling, and solfège ──
  await page.evaluate(() => { begin({ notes: 'F##4 F##4', ordered: true, key: 'E' }); round.entry.applyInput('piano'); });
  await page.getByRole('button', { name: 'Answer F double sharp 4', exact: true }).click();
  assert.equal((await last(page)).correct, true); assert.doesNotMatch(await said(page), /sounds like/, 'the piano student chose a pitch, not a name');
  await page.evaluate(() => { begin({ notes: 'F##4 F##4', ordered: true, key: 'E' }); round.entry.applyInput('fixed-do'); });
  assert.equal(await page.locator('.answer-paired').count(), 0, 'solfège keeps its seven syllables');
  assert.deepEqual(await page.evaluate(() => [...stage.querySelectorAll('.answer')].map(b => b.textContent)), ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Ti']);
  await page.getByRole('button', { name: 'Fa', exact: true }).click(); assert.equal((await last(page)).correct, true, 'fixed Do follows the letter, as before');

  // ── Uno Says: the board shows a family for the whole reply, never for one hidden note ──
  const range = resolveSharedPreset({ id: 'custom-shared', name: 'x', clef: 'treble', range: ['E#4', 'F#4'], content: 'lines-and-spaces', key: keySignature('F#'), accidentals: 'key-only', exactRange: true });
  const says = await (await browser.newContext({ viewport: sizes[1].viewport, reducedMotion: 'reduce' })).newPage(); says.on('pageerror', error => errors.push(error.message));
  // The game draws F♯ first and then E♯, so one reply holds both.
  await says.addInitScript(() => { const random = Math.random; window.draw = undefined; Math.random = () => window.draw ?? random(); });
  await says.goto(await activityUrl(host.url, memoryAdapter, { range: gameNotes(range, 'names'), showKeySignature: true, micOffset: '0' }));
  await says.evaluate(() => { window.draw = 0.9; });
  await says.getByRole('button', { name: 'Start game', exact: true }).click();
  for (const reply of [['F♯'], ['F♯', 'E♯']]) {
    // Read each note as it is shown, as a student would.
    await says.waitForFunction(length => {
      const root = document.querySelector('.memory-view'), staff = root.querySelector('.staff'); window.heard ??= [];
      if (root.dataset.phase === 'watch' && staff && window.heardStaff !== staff) { window.heardStaff = staff; window.heard.push(staff.getAttribute('aria-label')); }
      return root.dataset.phase === 'response' && window.heard.length >= length;
    }, reply.length, { polling: 30, timeout: 30000 });
    // E♯4 is on the first line and F♯4 in the first space.
    assert.deepEqual((await says.evaluate(() => window.heard.splice(0))).map(label => /first line/.test(label) ? 'E♯' : 'F♯'), reply);
    const paired = async () => await says.locator('.answer-paired:visible').count() > 0, any = reply.includes('E♯');
    await says.evaluate(() => { window.draw = 0.1; });
    for (const [i, note] of reply.entries()) {
      assert.equal(await paired(), any, `the same board for the whole reply: ${reply.join(' ')}, note ${i + 1}`);
      await says.locator('.answers:visible').getByRole('button', { name: note === 'E♯' ? 'F or E sharp' : 'F sharp', exact: true }).first().click();
    }
  }
  await says.locator('.memory-feedback').filter({ hasText: /^Correct! E♯ sounds like F\.Correct! E sharp sounds like F\./ }).waitFor();
  await shot(says, 'uno-says');
  assert.deepEqual(errors, []);
  console.log(`${engine}: contextual names appear by family in place at ${sizes.length} sizes; taps, keys, Shift, focus, speech, piano, solfège and Uno Says follow the rule`);
} catch (error) { await captureFailure(browser, error); throw error; }
finally { await browser.close(); await host.close(); }
