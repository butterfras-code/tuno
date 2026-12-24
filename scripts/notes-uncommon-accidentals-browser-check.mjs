/** E♯, B♯, C♭ and F♭: chosen with a key, shown in the preview, asked, answered by tap and keyboard, reinforced and corrected.
 * UNCOMMON_SCREENSHOTS=<folder> also saves the screens for review. */
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { keySignature } from '../src/apps/tunotes/domain/notation.ts';
import { captureRange, notesAdapter, resolveSharedPreset } from '../src/apps/tunotes/sharing.ts';
import { captureYardRange, yardAdapter } from '../src/apps/tunotes/yard-sharing.ts';
import { activityUrl } from '../src/shared/sharing/activity-link.ts';
import { openCustom, printedNote, rangeDialog, readyForAnswer, setEndpoint, setKey, setModifiers, startPractice, useRange } from './notes-setup-helpers.mjs';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { captureFailure } from './verification-screenshots.mjs';
import { primaryViewports } from './viewport-profiles.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium', folder = process.env.UNCOMMON_SCREENSHOTS;
const browser = await ({ chromium, firefox })[engine].launch(), host = await hostBuild(), errors = [];
/** Entered by reading music. The last column is the notes outside the 17 everyday names. */
const scales = {
  'F#': ['C#4', 'C#5', 'C♯4 D♯4 E♯4 F♯4 G♯4 A♯4 B4 C♯5', ['E♯']],
  'C#': ['C#4', 'C#5', 'C♯4 D♯4 E♯4 F♯4 G♯4 A♯4 B♯4 C♯5', ['E♯', 'B♯']],
  Gb: ['Gb4', 'Gb5', 'G♭4 A♭4 B♭4 C♭5 D♭5 E♭5 F5 G♭5', ['C♭']],
  Cb: ['Cb4', 'Cb5', 'C♭4 D♭4 E♭4 F♭4 G♭4 A♭4 B♭4 C♭5', ['C♭', 'F♭']],
};
const words = { '♯': ' sharp', '♭': ' flat' };
/** The button that answers a note. An uncommon name shares the button of the everyday name for its sound. */
const shared = { 'E♯': 'F or E sharp', 'B♯': 'C or B sharp', 'C♭': 'B or C flat', 'F♭': 'E or F flat' };
const named = label => new RegExp(`^${shared[label] ?? label[0] + (words[label[1]] ?? '')}$`);
const sorted = values => [...new Set(values)].sort();
const link = (key, extra = {}) => { const [low, high] = scales[key]; return resolveSharedPreset({ id: 'custom-shared', name: 'x', clef: 'treble', range: [low, high], content: 'lines-and-spaces', key: keySignature(key), accidentals: 'key-only', exactRange: true, ...extra }); };
const practice = (preset, pace = 'instant', intro = false) => activityUrl(host.url, notesAdapter, { mode: 'practice', ranges: [captureRange(preset, false, true)], pace, intro, rules: { goal: 'timed', seconds: 60, scoring: 'adjusted' }, format: 'turns' });
/** Every answer can be reached: inside the window, large enough and apart from the others. */
async function checkBoard(page, answers, where) {
  // The board sizes itself after the preview closes.
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => { const y = document.querySelector('.practice-play .answers .answer')?.getBoundingClientRect().top, still = y === window.boardTop; window.boardTop = y; return still; }, undefined, { polling: 150 });
  const boxes = await answers.locator('.answer').evaluateAll(nodes => nodes.filter(node => node.offsetParent).map(node => { const r = node.getBoundingClientRect(); return { text: node.textContent, left: r.left, right: r.right, top: r.top, bottom: r.bottom, enabled: node.getAttribute('aria-disabled') === 'false' }; }));
  const size = page.viewportSize();
  for (const [i, box] of boxes.entries()) {
    assert.ok(box.left >= -1 && box.right <= size.width + 1 && box.top >= -1 && box.bottom <= size.height + 1, `${where}: ${box.text} is outside the window`);
    if (box.enabled) assert.ok(box.right - box.left >= 24 && box.bottom - box.top >= 24, `${where}: ${box.text} is ${box.right - box.left}×${box.bottom - box.top}`);
    for (const other of boxes.slice(i + 1)) assert.ok(box.right <= other.left + 1 || other.right <= box.left + 1 || box.bottom <= other.top + 1 || other.bottom <= box.top + 1, `${where}: ${box.text} covers ${other.text}`);
  }
}
try {
  // One page at a time: with several in one busy browser, Firefox sometimes delivers no event for a press.
  for (const { id, viewport, hasTouch } of primaryViewports) {
    const context = await browser.newContext({ viewport, hasTouch, reducedMotion: 'reduce' }), page = await context.newPage();
    const press = target => hasTouch ? target.tap() : target.click();
    page.on('pageerror', error => errors.push(error.message));
    const shot = async name => { if (folder) { await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: join(folder, `${engine}-${id}-${name}.png`) }); } };
    const answers = page.locator('.practice-play .answers'), said = page.locator('.practice-play .answer-feedback-announcement');

    // Choosing: the editor offers the four names only in keys that use them.
    await page.goto(new URL('/notes/', host.url).href); await openCustom(page);
    const dialog = rangeDialog(page), cycle = dialog.getByRole('button', { name: /^Lowest note accidental:/ });
    const offered = async () => { const seen = []; for (let i = 0; i < 3; i++) { seen.push(await cycle.textContent()); await cycle.click(); } return sorted(seen).join(''); };
    await setEndpoint(page, 'Lowest note', 'E4'); assert.equal(await offered(), '♭♮');
    await setKey(page, 'F#'); assert.equal(await offered(), '♭♮♯');
    await setEndpoint(page, 'Lowest note', 'E#4'); await setKey(page, 'G');
    assert.equal(await cycle.textContent(), '♮', 'E♯ returns to E outside its keys');
    await setModifiers(page, ['key', 'sharp']);
    await dialog.getByText('For E♯ and B♯, choose F♯ or C♯ major.', { exact: true }).waitFor();
    assert.ok(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth + 1), `${id}: no sideways scrolling`);
    await shot('1-editor'); await setModifiers(page, ['key']);
    await dialog.getByRole('group', { name: 'Key signature', exact: true }).getByRole('button', { name: 'Key', exact: true }).click();
    const picker = page.locator('.key-picker-dialog[open]');
    assert.equal(await picker.locator('.key-picker-choice').count(), 15);
    await picker.locator('[data-key="C#"]').scrollIntoViewIfNeeded(); await shot('2-keys');
    await picker.locator('[data-key="F#"]').click(); await dialog.locator('[aria-label="Key"][aria-expanded="false"]').waitFor();
    await setEndpoint(page, 'Lowest note', 'C#4'); await setEndpoint(page, 'Highest note', 'C#5'); await useRange(page);

    // Practice with that range asks the whole scale.
    await startPractice(page); await shot('3-practice');
    const met = new Set();
    for (let i = 0; i < 120 && met.size < 8; i++) {
      await readyForAnswer(page); const note = await printedNote(page); met.add(note);
      await press(answers.getByRole('button', { name: named(note.slice(0, -1)) }).first());
    }
    assert.deepEqual(sorted(met), sorted(scales['F#'][2].split(' ')));
    assert.match(await page.locator('#practice-counts').textContent(), /^(\d+) correct \/ \1 attempts/);

    for (const [key, [, , scale, uncommon]] of Object.entries(scales)) {
      // The preview teaches the same notes.
      await page.goto(await practice(link(key), 'instant', true));
      await page.getByRole('button', { name: 'Start Practice', exact: true }).click();
      const intro = page.locator('.note-preview'), taught = [];
      await intro.waitFor();
      for (let i = 0; i < 8; i++) { taught.push(await intro.locator('.preview-staff .preview-note').getAttribute('data-label')); if (i < 7) await intro.getByRole('button', { name: 'Next', exact: true }).click(); }
      assert.deepEqual(taught, scale.split(' ').map(note => note.slice(0, -1)), `${key} preview`);
      await intro.getByRole('button', { name: 'Start Practice', exact: true }).click(); await answers.waitFor();
      await checkBoard(page, answers, `${id} ${key}`); await shot(`4-board-${key.replace('#', 'sharp')}`);

      // An arrow and a letter answers each one from the keyboard.
      const left = new Set(uncommon);
      for (let i = 0; i < 160 && left.size; i++) {
        await readyForAnswer(page); const label = (await printedNote(page)).slice(0, -1), before = await page.locator('#practice-counts').textContent();
        if (left.delete(label)) {
          const arrow = label[1] === '♯' ? 'ArrowUp' : 'ArrowDown';
          await page.keyboard.down(arrow); await page.keyboard.press(label[0].toLowerCase()); await page.keyboard.up(arrow);
        } else await press(answers.getByRole('button', { name: named(label) }).first());
        await page.waitForFunction(text => document.querySelector('#practice-counts').textContent !== text, before);
      }
      assert.equal(left.size, 0, `${key}: every uncommon note was asked`);
      assert.match(await page.locator('#practice-counts').textContent(), /^(\d+) correct \/ \1 attempts/);
    }
    // F and E♯ in one exercise: the other name is close, but it is not what the staff shows.
    const pair = link('F#', { exactRange: undefined, editorVersion: 2, modifiers: ['key', 'natural'], availableClefs: ['treble'], endpointClefs: ['treble', 'treble'], range: ['E#4', 'F4'] });
    for (const [pace, message] of [['instant', /^Same sound! It’s written F\.$/], ['correct', /^Same sound! Read its written name\.$/]]) {
      await page.goto(await practice(pair, pace));
      await page.getByRole('button', { name: 'Start Practice', exact: true }).click(); await readyForAnswer(page);
      const note = (await printedNote(page)).slice(0, -1);
      if (note === 'E♯') {
        await press(answers.getByRole('button', { name: named(note) }));
        assert.equal(await said.textContent(), 'Correct! E sharp sounds like F.'); await shot(`5-reinforced-${pace}`);
        await page.waitForFunction(() => document.querySelector('.practice-play .staff .notehead') && document.querySelector('.practice-play .answer-paired') === null);
        await readyForAnswer(page);
      }
      // F is an everyday name, so E♯ is not an answer to it.
      await page.keyboard.down('ArrowUp'); await page.keyboard.press('e'); await page.keyboard.up('ArrowUp');
      assert.match(await said.textContent(), message); await shot(`5-same-sound-${pace}`);
    }

    // A link from before these notes were readable keeps its own notes.
    const older = captureRange(link('F#'), false, true); older.pool = older.pool.filter(note => note !== 'E♯4');
    await page.goto(await activityUrl(host.url, notesAdapter, { mode: 'practice', ranges: [older], pace: 'instant', intro: false, rules: { goal: 'timed', seconds: 60, scoring: 'adjusted' }, format: 'turns' }));
    await page.getByRole('button', { name: 'Start Practice', exact: true }).click();
    const kept = new Set();
    for (let i = 0; i < 30; i++) { await readyForAnswer(page); const note = await printedNote(page); kept.add(note); await press(answers.getByRole('button', { name: named(note.slice(0, -1)) }).first()); }
    assert.deepEqual(sorted(kept), sorted(older.pool));

    // An ordinary key keeps its 17 buttons.
    await page.goto(await practice(resolveSharedPreset({ ...link('F#'), range: ['C4', 'C5'], key: keySignature('C') })));
    await page.getByRole('button', { name: 'Start Practice', exact: true }).click(); await answers.waitFor();
    assert.equal(await answers.locator('.answer-paired').count(), 0);
    await checkBoard(page, answers, `${id} C`); await shot('6-board-C');

    // Yard Guard by note name asks them too.
    await page.goto(await activityUrl(host.url, yardAdapter, { expansionModel: 'yard-v1', input: 'names', timerMode: 'endless', muted: true, range: captureYardRange(link('Cb'), 'names', false, true) }));
    await page.getByRole('button', { name: 'Start game', exact: true }).click();
    const front = page.locator('.staff-queue [data-index="0"]'), yard = new Set(); await front.waitFor();
    // The queue is random, and 30 notes sometimes hold no F♭.
    for (let i = 0; i < 150 && !(yard.has('C♭') && yard.has('F♭')); i++) {
      const pitch = await front.getAttribute('data-pitch'), first = shared[pitch.slice(0, -1)] && !yard.has(pitch.slice(0, -1)); yard.add(pitch.slice(0, -1));
      await page.locator('.answers:visible').getByRole('button', { name: named(pitch.slice(0, -1)) }).first().click();
      if (first) { await page.getByText(/^Correct! [CF]♭ sounds like [BE]\.$/).first().waitFor(); await shot('7-yard-reinforced'); }
      await page.waitForFunction(was => document.querySelector('.staff-queue [data-index="0"]')?.getAttribute('data-pitch') !== was, pitch, { timeout: 5000 }).catch(() => {});
    }
    assert.ok(yard.has('C♭') && yard.has('F♭')); await shot('7-yard');
    await context.close();
  }
  assert.deepEqual(errors, []);
  console.log(`${engine}: E♯, B♯, C♭ and F♭ can be chosen, previewed, asked, answered and corrected at ${primaryViewports.length} sizes; ordinary keys keep their board`);
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally { await browser.close(); await host.close(); }
