/** The Practice result screen that matches Chromatic Tug: every kind of round, the rope, a temporary short run, and layout.
 * Needs a build with Chromatic Tug open: see `tugHost`. TUNO_BROWSER=firefox runs it there.
 * OUTRO_ONLY=<name> runs the parts that start with it. OUTRO_SCREENSHOTS=<folder> keeps the pictures for review. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { tugHost } from './test-host.mjs';
import { answerName, notesMode, openData, printedNote, readyForAnswer } from './notes-setup-helpers.mjs';
import { readNotesData, waitNotesSaved } from './notes-storage-helpers.mjs';
import { openMethods } from './notes-hand-checks.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';
import { activityUrl } from '../src/shared/sharing/activity-link.ts';
import { captureRange, notesAdapter } from '../src/apps/tunotes/sharing.ts';
import { defaultTimed } from '../src/apps/tunotes/engine/challenge.ts';
import { chromatic, keySignature, parsePitch } from '../src/apps/tunotes/domain/notation.ts';
import { fingeringFor, isOpenNote } from '../src/apps/tunotes/domain/fingering.ts';
import { fingerHeld } from '../src/shared/input/fingering-code.ts';
import { normalizePreset, presets } from '../src/apps/tunotes/domain/presets.ts';

const engine = process.env.TUNO_BROWSER || 'chromium', folder = process.env.OUTRO_SCREENSHOTS;
if (folder) await mkdir(folder, { recursive: true });
const browser = await ({ chromium, firefox })[engine].launch(), host = await tugHost();
const errors = [];
const profile = id => viewportProfiles.find(item => item.id === id);
const preset = id => presets.find(item => item.id === id);
const wide = normalizePreset({ id: 'custom-current', name: 'Wide', clef: 'treble', range: ['C4', 'C7'], content: 'lines-and-spaces', key: keySignature('F'), accidentals: 'key-only', exactRange: true });
const shown = page => page.locator('.tug-outro[open]');
const text = (page, part) => shown(page).locator(part).textContent();
const button = (page, name) => shown(page).getByRole('button', { name, exact: true });
const goal = (page, side) => shown(page).locator(`.outro-goal.is-${side} .outro-goal-main`);
const pressed = page => Promise.all(['top', 'low'].map(async side => await goal(page, side).getAttribute('aria-pressed') === 'true'));
const next = page => text(page, '.outro-next');
/** Firefox may deliver the last movement of a drag a moment later. */
async function catches(page, want, message) {
  await page.waitForFunction(want => ['top', 'low'].every((side, i) => (document.querySelector(`.tug-outro[open] .is-${side} .outro-goal-main`).getAttribute('aria-pressed') === 'true') === want[i]), want)
    .catch(() => {}); // The comparison below reports what was caught instead.
  assert.deepEqual(await pressed(page), want, message);
}

async function open(range, { view = profile('chromebook'), theme = 'sunny', motion = 'reduce', query = '' } = {}) {
  const context = await browser.newContext({ viewport: view.viewport, hasTouch: view.hasTouch, reducedMotion: motion, serviceWorkers: 'block' });
  const page = await context.newPage(); page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(({ theme, saved, id }) => {
    localStorage.setItem('tuno.theme.v1', theme);
    if (!localStorage.getItem('tunotes:class-personal-range')) {
      localStorage.setItem('tunotes:class-personal-range', saved); localStorage.setItem('tunotes:instrument-ranges:v1', JSON.stringify([id]));
    }
    window.micAsked = 0;
    Object.defineProperty(navigator, 'mediaDevices', { value: { async getUserMedia() {
      window.micAsked++;
      // A browser prompt that waits for this rehearsal's answer. Dismissing one is refused with the same error name.
      if (window.micHolds) await new Promise((allow, deny) => { window.micAnswer = { allow, deny: () => deny(new DOMException('Denied', 'NotAllowedError')), dismiss: () => deny(new DOMException('Dismissed', 'NotAllowedError')) }; });
      return new AudioContext().createMediaStreamDestination().stream;
    } } });
  }, { theme, saved: JSON.stringify(captureRange(range, false, true)), id: range.id });
  await page.goto(`${host.origin}/notes/${query}`);
  await notesMode(page, 'Practice');
  return page;
}
const playing = page => page.locator('.practice-view[data-screen="playing"] .practice-play').waitFor();
async function begin(page, start = page.locator('#notes-practice .start-split-main')) {
  await start.click();
  await page.locator('.practice-play:visible, .preview-start:visible').first().waitFor();
  if (await page.locator('.preview-start').isVisible()) await page.locator('.preview-start').click();
  await playing(page);
}
/** Answers by note name. `slips` says how often to miss a note; `*` misses whatever comes. */
async function answer(page, count, slips = {}, done = 0) {
  const left = { ...slips };
  for (let i = 0; i < count; i++) {
    await readyForAnswer(page);
    const label = await printedNote(page), name = answerName(label), miss = left[label] > 0 ? label : left['*'] > 0 ? '*' : '';
    if (miss) { left[miss]--; await page.locator(`.answer:visible:enabled:not([aria-label="${name}"])`).first().click(); }
    else await page.getByRole('button', { name, exact: true }).first().click();
    await page.waitForFunction(n => document.querySelector('#practice-counts').textContent.includes(`/ ${n} attempts`), done + i + 1);
  }
}
async function finish(page) { await page.getByRole('button', { name: 'Finish', exact: true }).click(); await shown(page).waitFor(); }
async function round(range, count, slips, options) { const page = await open(range, options); await begin(page); await answer(page, count, slips); await finish(page); return page; }
const shot = async (page, name) => { if (folder) { await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(250); await page.screenshot({ path: `${folder}/${engine}-${name}.png` }); } };
const center = async item => { const box = await item.boundingBox(); return { x: box.x + box.width / 2, y: box.y + box.height / 2, left: box.x }; };

// The microphone prompt.
const title = page => page.locator('.practice-play-header h2').textContent();
const kept = page => page.evaluate(() => JSON.stringify(['tunotes:class-personal-range', 'tunotes:instrument-ranges:v1', 'tunotes:class-personal-id', 'tunotes:input-instrument'].map(key => localStorage.getItem(key))));
const saved = async page => { await waitNotesSaved(page); return [await kept(page), await readNotesData(page, data => [data.customPresets, data.configuration.presetId])]; };
const setup = page => page.locator('#preset-summary').textContent(), input = page => page.locator('#notes-practice .start-split-toggle').getAttribute('aria-label');
const ask = async page => {
  await page.evaluate(() => { window.micHolds = true; window.micAnswer = undefined; });
  await button(page, 'Practice →').click(); await page.waitForFunction(() => window.micAnswer);
  assert.equal(await text(page, '.outro-coach'), 'Allow microphone access to begin.');
};
const reply = async (page, how) => { await page.evaluate(how => { window.micHolds = false; window.micAnswer[how](); }, how); };
/** Both targets, with the microphone as the way to answer. */
const both = async page => {
  await shown(page).locator('.tug-handle').press('ArrowRight'); await catches(page, [true, true]);
  await shown(page).getByLabel('Change how to answer').selectOption('My trumpet'); assert.match(await next(page), /on my trumpet/);
};

const scenes = {
  async rope() {
    const page = await round(preset('trumpet-bb-starter'), 24, { E4: 2 }, { motion: 'no-preference' }), rope = shown(page).locator('.tug-handle');
    assert.equal(await text(page, '#outro-praise'), 'Great round!');
    assert.equal(await text(page, '.outro-said'), 'You named 22 of 24 notes in C major.');
    assert.equal(await text(page, '.outro-told'), 'E4 slipped away twice. Tap it to see why.');
    assert.equal(await next(page), 'Next, I’ll name the same 5 notes.');
    assert.equal(await page.evaluate(() => document.activeElement.className), 'outro-said', 'the result is read once, from the sentence');
    assert.equal(await page.locator('.practice-results').isVisible(), false);
    // Drag: one target, both, the other, and back. Nothing is announced on the way.
    const [hand, top, low] = await Promise.all([center(rope), center(goal(page, 'top').locator('..')), center(goal(page, 'low').locator('..'))]);
    const middle = (top.y + low.y) / 2, bursts = () => page.evaluate(() => window.bursts);
    await page.evaluate(() => { window.bursts = 0; new MutationObserver(list => { for (const { addedNodes } of list) for (const node of addedNodes) if (node.classList?.contains('outro-burst')) window.bursts++; }).observe(document.querySelector('.tug-outro .tug-yard'), { childList: true }); });
    await page.mouse.move(hand.x, hand.y); await page.mouse.down();
    await page.mouse.move(top.left, top.y, { steps: 6 }); await catches(page, [true, false]);
    assert.equal(await next(page), 'Next, I’ll name 8 notes.');
    assert.equal(await shown(page).locator('.outro-note.is-new').count(), 3);
    await page.mouse.move(top.left, middle, { steps: 3 }); await catches(page, [true, true]);
    assert.equal(await next(page), 'Next, I’ll play 8 notes with fingerings.');
    await page.mouse.move(top.left, low.y, { steps: 3 }); await catches(page, [false, true]);
    assert.equal(await shown(page).locator('.outro-note.is-new').count(), 0);
    await page.mouse.move(hand.x, hand.y, { steps: 5 }); await catches(page, [false, false]);
    assert.equal(await text(page, '.outro-spoken'), '');
    await page.mouse.move(top.left, middle, { steps: 6 }); await page.mouse.up();
    await catches(page, [true, true]); assert.equal(await bursts(), 2, 'sparks once for each catch');
    assert.equal(await text(page, '.outro-spoken'), 'Next, I’ll play 8 notes with fingerings. New notes and a new skill. Go for it!');
    // Tapping and the keyboard do everything dragging does.
    await goal(page, 'top').click(); await catches(page, [false, true]);
    await goal(page, 'low').click(); await catches(page, [false, false]);
    await goal(page, 'top').click(); await goal(page, 'low').click(); await catches(page, [true, true]);
    for (const [key, want] of [['ArrowLeft', [false, false]], ['ArrowUp', [true, false]], ['ArrowDown', [false, true]], ['ArrowRight', [true, true]]]) { await rope.press(key); await catches(page, want, key); }
    // An arrow swaps its offer in place.
    await shown(page).getByLabel('Change which notes').selectOption('15 notes'); assert.equal(await next(page), 'Next, I’ll play 15 notes with fingerings.');
    await shown(page).getByLabel('Change how to answer').selectOption('My trumpet'); assert.equal(await next(page), 'Next, I’ll play 15 notes on my trumpet.');
    // A note explains itself by tap and by keyboard.
    await shown(page).locator('[data-pitch=E4]').click(); assert.match(await text(page, '.outro-told'), /^E4 slipped 2 of \d times\. /);
    await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter'); assert.equal(await text(page, '.outro-told'), 'F4 is steady.');
    // Escape closes the details first.
    await button(page, 'Round details').click(); assert.match(await text(page, '.outro-details'), /Points.*Accuracy92%.*Best streak.*Treats/);
    await page.keyboard.press('Escape'); assert.equal(await shown(page).locator('.outro-details').isVisible(), false); assert.ok(await shown(page).isVisible());
    // Only Practice asks for the microphone, and it starts what the sentence says.
    assert.equal(await page.evaluate(() => window.micAsked), 0);
    await begin(page, button(page, 'Practice →')); assert.equal(await page.evaluate(() => window.micAsked), 1);
    assert.match(await page.locator('.practice-play-header h2').textContent(), /2 octaves/);
    await page.context().close();
  },
  async temporary() { // A guest's short run leaves nothing behind.
    const range = preset('trumpet-bb-one-octave'), page = await round(range, 20, { E4: 2, F4: 2, G4: 2 });
    assert.equal(await shown(page).locator('.outro-goal:visible').count(), 1);
    const kept = () => page.evaluate(() => JSON.stringify(['tunotes:class-personal-range', 'tunotes:instrument-ranges:v1', 'tunotes:class-personal-id'].map(key => localStorage.getItem(key))));
    const before = [await kept(), await readNotesData(page, data => [data.customPresets, data.configuration.presetId])];
    await goal(page, 'top').click(); assert.equal(await next(page), 'Next, I’ll name just E4 to G4.');
    await begin(page, button(page, 'Practice →'));
    assert.equal(await page.locator('.practice-play-header h2').textContent(), 'Tricky notes: E4 to G4');
    await answer(page, 20); await finish(page);
    assert.equal(await goal(page, 'top').innerText().then(value => value.replace(/\s+/g, ' ')), 'All 8 notes Your whole set');
    assert.deepEqual([await kept(), await readNotesData(page, data => [data.customPresets, data.configuration.presetId])], before);
    await shot(page, 'after-short-run');
    // Leaving brings back the student's own range at once, and so does the whole set on the rope.
    await goal(page, 'top').click(); await begin(page, button(page, 'Practice →'));
    assert.equal(await page.locator('.practice-play-header h2').textContent(), range.name);
    await answer(page, 20, { E4: 2, F4: 2, G4: 2 }); await finish(page); await goal(page, 'top').click();
    await begin(page, button(page, 'Practice →')); await answer(page, 3); await finish(page); await button(page, 'Done').click();
    assert.match(await page.locator('#notes-practice').innerText(), /1 octave/); assert.doesNotMatch(await page.locator('#app').innerText(), /Tricky notes/);
    await page.reload(); await notesMode(page, 'Practice'); assert.match(await page.locator('#notes-practice').innerText(), /1 octave/);
    assert.doesNotMatch(JSON.stringify(await readNotesData(page)) + await kept(), /ricky/);
    await page.context().close();
  },
  async prompt() { // While the browser asks for the microphone, nothing has changed yet.
    const range = preset('trumpet-bb-starter');
    // The "both" catch, then Done. A late answer changes nothing, with setup open or in another round.
    const page = await open(range), chosen = await setup(page), way = await input(page);
    await begin(page); await answer(page, 20); await finish(page);
    const before = await saved(page);
    for (const how of ['allow', 'deny']) {
      await both(page); await ask(page);
      assert.deepEqual(await saved(page), before, 'nothing is chosen while the browser asks');
      await button(page, 'Done').click(); assert.equal(await setup(page), chosen, 'Done keeps the original notes'); assert.equal(await input(page), way, 'and the way to answer');
      if (how === 'deny') { await begin(page); await answer(page, 3); }
      await reply(page, how); await page.waitForTimeout(400);
      if (how === 'deny') {
        assert.match(await page.locator('#practice-counts').textContent(), /3 correct \/ 3 attempts/); assert.equal(await title(page), range.name);
        assert.equal(await page.locator('.note-entry').getAttribute('data-input-method'), 'names');
        await answer(page, 17, {}, 3); await finish(page);
      } else {
        assert.equal(await page.locator('.practice-view').getAttribute('data-screen'), 'setup'); assert.equal(await setup(page), chosen); assert.equal(await input(page), way);
        await begin(page); assert.equal(await title(page), range.name); await answer(page, 20); await finish(page);
      }
    }
    // Escape is Done too. The original set is still there after a reload.
    await both(page); await ask(page); await page.keyboard.press('Escape'); assert.equal(await setup(page), chosen);
    assert.deepEqual(await saved(page), before);
    await page.reload(); await notesMode(page, 'Practice'); assert.equal(await setup(page), chosen); assert.equal(await input(page), way);
    await page.context().close();
  },
  async promptAnswered() { // Every answer goes ahead with the choice. Notes alone work for a student who already uses the microphone.
    const range = preset('trumpet-bb-starter');
    await Promise.all(['allow', 'deny', 'dismiss'].map(async how => {
      const mic = await round(range, 20), chosen = await setup(mic);
      if (how === 'allow') { // The microphone is this student's own way, so Done keeps it.
        await button(mic, 'Done').click(); await begin(mic); await answer(mic, 20); await openMethods(mic); await mic.getByRole('button', { name: 'Mic', exact: true }).click(); await finish(mic);
        await goal(mic, 'top').click(); await ask(mic); await button(mic, 'Done').click(); assert.equal(await setup(mic), chosen); assert.match(await input(mic), /Mic/);
        await reply(mic, 'allow'); await mic.waitForTimeout(400); assert.equal(await setup(mic), chosen);
        await begin(mic); await openMethods(mic); await mic.getByRole('button', { name: 'Note Names', exact: true }).click(); await answer(mic, 20); await finish(mic);
      }
      await both(mic); await ask(mic); await reply(mic, how);
      await mic.locator('.practice-play:visible, .preview-start:visible').first().waitFor();
      if (await mic.locator('.preview-start').isVisible()) await mic.locator('.preview-start').click();
      await playing(mic); assert.notEqual(await title(mic), range.name, `${how} goes ahead with the new notes`);
      assert.equal(await mic.locator('.note-entry').getAttribute('data-input-method'), 'mic');
      if (how === 'allow') await mic.getByRole('button', { name: 'Stop mic', exact: true }).waitFor();
      else await mic.getByText('Microphone permission denied.', { exact: false }).first().waitFor();
      await mic.context().close();
    }));
  },
  async promptAfterRun() { // Back from a short run, with both. Done leaves the student's own whole set.
    const whole = preset('trumpet-bb-one-octave'), run = await round(whole, 20, { E4: 2, F4: 2, G4: 2 }), all = await setup(run), way = await input(run), own = await saved(run);
    await goal(run, 'top').click(); await begin(run, button(run, 'Practice →')); await answer(run, 20); await finish(run);
    for (const offer of [0, 1]) { // All of their notes, then a set wider than those.
      await shown(run).getByLabel('Change which notes').selectOption({ index: offer }); await both(run); await ask(run);
      await button(run, 'Done').click(); assert.equal(await setup(run), all); assert.deepEqual(await saved(run), own);
      await reply(run, 'allow'); await run.waitForTimeout(400); assert.equal(await setup(run), all); assert.equal(await input(run), way);
      if (offer) break;
      await begin(run); await answer(run, 20, { E4: 2, F4: 2, G4: 2 }); await finish(run);
      await goal(run, 'top').click(); await begin(run, button(run, 'Practice →')); await answer(run, 20); await finish(run);
    }
    await run.context().close();
  },
  async promptNoRoom() { // A full list of saved ranges has no place for the range being tried. The round still starts, and the list stays.
    const page = await open(preset('violin-starter'));
    await waitNotesSaved(page);
    await page.evaluate(async source => {
      const db = await new Promise(done => { const request = indexedDB.open('tunotes-progress', 1); request.onsuccess = () => done(request.result); });
      const tx = db.transaction('meta', 'readwrite'), meta = tx.objectStore('meta'), state = await new Promise(done => { const request = meta.get('state'); request.onsuccess = () => done(request.result); });
      state.customPresets = Array.from({ length: 100 }, (_, i) => ({ ...source, id: `custom-${i}`, name: `Full ${i}` }));
      meta.put(state, 'state'); await new Promise(done => { tx.oncomplete = done; }); db.close();
    }, (({ pool, version, instrument, expansion, ...source }) => source)(preset('violin-starter')));
    await page.reload(); await notesMode(page, 'Practice');
    await begin(page); await answer(page, 20); await finish(page);
    await goal(page, 'top').click(); await goal(page, 'low').click(); await shown(page).getByLabel('Change how to answer').selectOption('My violin');
    await ask(page); await reply(page, 'allow');
    await playing(page); assert.equal(await shown(page).count(), 0);
    assert.deepEqual(await readNotesData(page, data => [data.customPresets.length, data.customPresets.every(range => range.name.startsWith('Full'))]), [100, true]);
    await page.context().close();
  },
  async history() { // A profile keeps the notes and the result, without a preset for them.
    const range = preset('trumpet-bb-one-octave'), page = await open(range);
    await openData(page); await page.getByRole('button', { name: 'Add profile', exact: true }).click(); await waitNotesSaved(page);
    const id = await readNotesData(page, data => data.configuration.profileId ?? data.profiles[0].id);
    await page.evaluate(async ({ id, preset }) => {
      const db = await new Promise(done => { const request = indexedDB.open('tunotes-progress', 1); request.onsuccess = () => done(request.result); });
      const tx = db.transaction(['meta', 'profiles'], 'readwrite'), meta = tx.objectStore('meta'), rows = tx.objectStore('profiles');
      const get = request => new Promise(done => { request.onsuccess = () => done(request.result); });
      const state = await get(meta.get('state')), row = (await get(rows.getAll())).find(item => item.value.id === id);
      Object.assign(state.configuration, { profileId: id, remember: true, presetId: preset }); row.value.defaultPresetId = preset;
      meta.put(state, 'state'); if (rows.keyPath) rows.put(row); else rows.put(row, id);
      await new Promise(done => { tx.oncomplete = done; }); db.close();
    }, { id, preset: range.id });
    await page.reload(); await notesMode(page, 'Practice');
    await begin(page); await answer(page, 20, { E4: 2, F4: 2, G4: 2 }); await finish(page); await goal(page, 'top').click(); assert.equal(await next(page), 'Next, I’ll name just E4 to G4.');
    await begin(page, button(page, 'Practice →')); assert.equal(await page.locator('.practice-play-header h2').textContent(), 'Tricky notes: E4 to G4');
    await answer(page, 20); await finish(page); await waitNotesSaved(page);
    const saved = await readNotesData(page, data => ({ custom: data.customPresets, preset: data.configuration.presetId, ...data.profiles.find(item => item.id === id) }));
    assert.deepEqual([saved.custom, saved.preset, saved.defaultPresetId], [[], range.id, range.id]);
    assert.deepEqual(saved.results.map(result => [JSON.parse(result.context)[0], JSON.parse(result.context)[5].length, result.attempts]), [[range.id, 8, 20], [range.id, 3, 20]]);
    assert.deepEqual(saved.contexts.map(context => JSON.parse(context.fingerprint)[5].length), [8], 'both rounds build one history');
    assert.ok(['E4', 'F4', 'G4'].every(note => saved.contexts[0].notes[note].length > 6 || saved.contexts[0].notes[note].at(-1).correct));
    await page.context().close();
  },
  async lift() { // Open notes by lifting: a round, a waiting note at Finish, the short run, and fingerings chosen on the rope.
    const chart = fingeringFor('trumpet-bb'), keys = pitch => chart.fingers.filter(finger => fingerHeld(chart.pitches[chromatic(pitch)][0], finger.position)).map(finger => finger.key);
    const attempts = page => page.evaluate(() => Number(/\/ (\d+) attempts/.exec(document.querySelector('#practice-counts').textContent)[1]));
    const asked = async page => parsePitch((await printedNote(page)).replace('♯', '#').replace('♭', 'b'));
    const finger = async (page, count, slips = {}) => {
      const left = { ...slips };
      for (let i = 0; i < count; i++) {
        const pitch = await asked(page), label = `${pitch.letter}${pitch.octave}`;
        if (!i) assert.ok(!isOpenNote(chart, pitch), `started on open ${label}`);
        const held = left[label] > 0 ? (left[label]--, label === 'F4' ? ['k'] : ['j']) : keys(pitch);
        for (const key of held) await page.keyboard.down(key);
        await page.waitForFunction(n => Number(/\/ (\d+) attempts/.exec(document.querySelector('#practice-counts').textContent)[1]) >= n, i + 1);
        for (const key of held) await page.keyboard.up(key);
      }
    };
    const page = await open(preset('trumpet-bb-one-octave'));
    await page.evaluate(() => { for (const [key, value] of [['input-method', 'instrument'], ['input-instrument', 'trumpet-bb'], ['fingering-tip-dismissed', 'true']]) localStorage.setItem(`tunotes:${key}`, value); });
    await page.reload(); await notesMode(page, 'Practice'); await begin(page);
    await finger(page, 20, { E4: 2, F4: 2 });
    let count = 20;
    while (!isOpenNote(chart, await asked(page))) { // Finish with the hand up on an open note.
      const held = keys(await asked(page)); for (const key of held) await page.keyboard.down(key);
      await page.waitForFunction(n => document.querySelector('#practice-counts').textContent.includes(`/ ${n} attempts`), ++count);
      for (const key of held) await page.keyboard.up(key);
    }
    await finish(page); const said = await text(page, '.outro-said');
    await page.waitForTimeout(1500); assert.equal(await attempts(page), count, 'nothing counts on the result screen'); assert.equal(await text(page, '.outro-said'), said);
    await goal(page, 'top').click(); await begin(page, button(page, 'Practice →'));
    assert.match(await page.locator('.practice-play-header h2').textContent(), /^Tricky notes/);
    await finger(page, 10); assert.match(await page.locator('#practice-counts').textContent(), /10 correct \/ 10 attempts/);
    await page.context().close();
    // Named first, then fingered from the rope.
    const named = await round(preset('trumpet-bb-starter'), 20);
    await named.evaluate(() => localStorage.setItem('tunotes:fingering-tip-dismissed', 'true'));
    await goal(named, 'low').click(); await shown(named).getByLabel('Change how to answer').selectOption('Fingerings').catch(() => {});
    assert.match(await next(named), /fingerings/);
    await begin(named, button(named, 'Practice →')); await named.locator('.fingering-input').waitFor();
    await finger(named, 8); assert.match(await named.locator('#practice-counts').textContent(), /8 correct \/ 8 attempts/);
    await named.context().close();
  },
  async quiet() { // Very short, unanswered, and nothing suitable to offer.
    for (const [count, slips, said, cheer] of [[0, {}, 'No notes yet. These 5 are waiting.', /^No rush/], [4, { '*': 1 }, 'You named 3 of 4 notes in C major.', /^No rush/]]) {
      const page = await round(preset('trumpet-bb-starter'), count, slips);
      assert.equal(await text(page, '.outro-said'), said); assert.match(await text(page, '.outro-coach'), cheer);
      assert.equal(await shown(page).locator('.outro-goal:visible').count(), 0); assert.equal(await button(page, 'Round details').isVisible(), count > 0);
      await button(page, 'Change notes').click(); await page.locator('.tug-inline .tug-handle').waitFor();
      await page.context().close();
    }
  },
  async bass() {
    const page = await round(preset('double-bass-starter-e'), 20);
    assert.equal(await text(page, '.outro-mic'), 'The mic can’t hear notes this low, but they’ll sound great on your double bass!');
    assert.deepEqual(await shown(page).locator('.is-low option').allTextContents(), ['Fingerings']);
    await page.context().close();
  },
  async colors() { // Yellow is which notes and sage is how to answer, and every state is readable in every theme.
    for (const theme of ['sunny', 'under', 'wonderland', 'classic']) {
      const page = await round(preset('trumpet-bb-starter'), 20, { E4: 1 }, { theme });
      for (const key of ['ArrowLeft', 'ArrowUp', 'ArrowDown', 'ArrowRight']) {
        await shown(page).locator('.tug-handle').press(key);
        const seen = await shown(page).evaluate(panel => {
          const brush = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
          const paint = color => { brush.clearRect(0, 0, 1, 1); brush.fillStyle = color; brush.fillRect(0, 0, 1, 1); return [...brush.getImageData(0, 0, 1, 1).data]; };
          const light = rgb => rgb.slice(0, 3).map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
          const ground = node => { for (; node; node = node.parentElement) { const color = paint(getComputedStyle(node).backgroundColor); if (color[3] > 250) return color; } };
          const contrast = (a, b) => { const [low, high] = [light(a), light(b)].sort((x, y) => x - y); return (high + .05) / (low + .05); };
          const words = [...panel.querySelectorAll('.outro-goal strong, .outro-goal small, .outro-goal-swap, .outro-next, .outro-next b, .outro-coach')];
          return { weak: words.map(node => [node.className || node.localName, node.textContent, contrast(paint(getComputedStyle(node).color), ground(node))]).filter(([, , ratio]) => ratio < 4.5),
            lines: [...panel.querySelectorAll('.outro-next b')].map(node => node.className), fills: [...panel.querySelectorAll('.outro-goal')].map(node => getComputedStyle(node).backgroundColor) };
        });
        assert.deepEqual(seen.weak, [], `${theme} ${key}`); assert.notEqual(seen.fills[0], seen.fills[1]);
        assert.deepEqual(seen.lines, ['ArrowLeft', 'ArrowUp'].includes(key) ? ['is-way', 'is-notes'] : ['is-notes', 'is-way'], 'a line under the verb when it names notes');
      }
      await page.context().close();
    }
  },
  async warmup() { // The first fingerings come before the round the rope starts, and never on top of the rope or a short run.
    const warmUp = page => page.locator('.warm-up'), title = page => page.locator('.practice-play-header h2').textContent();
    const seen = page => page.evaluate(() => localStorage.getItem('tunotes:fingering-warm-up'));
    const fingerings = async page => { await openMethods(page); await page.getByRole('button', { name: /^Choose instrument/ }).click(); await page.locator('.instrument-picker [data-instrument="trumpet-bb"]').click(); };
    const range = preset('trumpet-bb-one-octave');
    const page = await round(range, 20, {});
    await goal(page, 'low').click(); await button(page, 'Practice →').click(); await warmUp(page).waitFor();
    assert.equal(await shown(page).count(), 0, 'the rope makes way');
    await page.waitForTimeout(300); assert.ok(await warmUp(page).isVisible(), 'the warm-up stays');
    await warmUp(page).getByRole('button', { name: 'Skip', exact: true }).click(); await playing(page);
    assert.equal(await title(page), range.name); assert.match(await page.locator('#practice-counts').textContent(), /0 attempts/);
    assert.equal(await page.locator('.note-entry').getAttribute('data-input-method'), 'fingering');
    await finish(page); assert.equal(await warmUp(page).count(), 0); await page.context().close();

    // A short run opens the hand step alone. The warm-up is still there for the next ordinary round.
    const run = await round(range, 20, { E4: 2, F4: 2, G4: 2 });
    await goal(run, 'top').click(); await begin(run, button(run, 'Practice →')); assert.equal(await title(run), 'Tricky notes: E4 to G4');
    await fingerings(run); await run.getByRole('dialog', { name: 'Rest your hand', exact: true }).waitFor();
    assert.equal(await warmUp(run).count(), 0); assert.equal(await seen(run), null); assert.equal(await title(run), 'Tricky notes: E4 to G4');
    await run.getByRole('button', { name: 'Play', exact: true }).click();
    await run.getByRole('button', { name: 'Finish', exact: true }).click(); await shown(run).waitFor(); assert.equal(await warmUp(run).count(), 0);
    await button(run, 'Done').click(); await run.locator('#notes-practice .start-split-main').click(); await warmUp(run).waitFor();
    await run.context().close();

    // An ordinary round waits for the warm-up, then ends on the rope as usual.
    const middle = await open(range); await begin(middle); await answer(middle, 2); await fingerings(middle); await warmUp(middle).waitFor();
    await warmUp(middle).getByRole('button', { name: 'Skip', exact: true }).click(); await playing(middle);
    assert.match(await middle.locator('#practice-counts').textContent(), /2 attempts/); await finish(middle); await middle.context().close();

    // A link to something else is never interrupted.
    {
      const link = new URL(await activityUrl(`${host.origin}/notes/`, notesAdapter, { mode: 'practice', ranges: [captureRange(range, false, false)], pace: 'instant', intro: false, rules: defaultTimed, format: 'turns' }));
      const guest = await open(range); await guest.evaluate(() => { localStorage.setItem('tunotes:input-method', 'instrument'); localStorage.setItem('tunotes:input-instrument', 'trumpet-bb'); });
      await guest.goto(link.href); await begin(guest); await guest.waitForTimeout(300);
      assert.equal(await warmUp(guest).count(), 0); assert.equal(await seen(guest), null); await guest.context().close();
    }
  },
  async elsewhere() { // An unanswered Challenge keeps the retry screen. chromatic-tug-gate.mjs checks a build without this screen.
    const other = await open(preset('trumpet-bb-starter')); await notesMode(other, 'Challenge');
    await other.getByRole('button', { name: 'Start Challenge', exact: true }).click(); await other.getByRole('button', { name: 'Ready', exact: true }).click();
    await other.getByRole('button', { name: 'Pause', exact: true }).click();
    await other.getByRole('button', { name: 'Finish', exact: true }).click(); await other.locator('.practice-view[data-screen="results"]').waitFor();
    assert.equal(await other.locator('.tug-outro[open]').count(), 0); await other.context().close();
  },
};
/** Everything fits, nothing jumps and every control is big enough. */
async function layout(page, id) {
  const measure = () => shown(page).evaluate(panel => {
    const seen = node => node.getClientRects().length > 0, box = node => node.getBoundingClientRect();
    const main = [...panel.querySelectorAll('.tug-actions button')].at(-1), notes = [...panel.querySelectorAll('.outro-name')].map(box);
    return { height: Math.round(box(panel).height), wide: panel.scrollWidth - panel.clientWidth, practice: box(main).bottom <= innerHeight && box(main).top >= 0,
      small: [...panel.querySelectorAll('button, select, .tug-handle')].filter(node => seen(node) && node.tabIndex >= 0 && (box(node).height < 43.5 || box(node).width < 43.5)).map(node => `${node.textContent || node.className} ${Math.round(box(node).width)}×${Math.round(box(node).height)}`),
      tiny: [...panel.querySelectorAll('strong, small, p, h2, button, text')].filter(node => seen(node) && node.textContent.trim() && !node.closest('.tug-handle, .outro-spoken')).map(node => [node.textContent, node.ownerSVGElement ? box(node).height / 1.25 : parseFloat(getComputedStyle(node).fontSize)]).filter(([, size]) => size < 12.9),
      crowded: notes.some((note, i) => i && note.left < notes[i - 1].right - .5) };
  });
  const check = (seen, height) => assert.deepEqual({ ...seen, height }, { height: seen.height, wide: 0, practice: true, small: [], tiny: [], crowded: false }, id);
  const first = await measure(); check(first, first.height); await shot(page, id);
  for (const key of await shown(page).locator('.outro-goal:visible').count() ? ['ArrowUp', 'ArrowDown', 'ArrowRight'] : []) {
    await shown(page).locator('.tug-handle').press(key); check(await measure(), first.height);
    assert.equal(await shown(page).locator('.outro-burst').count(), 0, 'no sparks with reduced motion');
  }
  if (await shown(page).locator('.outro-goal:visible').count()) {
    await shot(page, `${id}-chosen`);
    await shown(page).locator('.tug-handle').press('ArrowLeft');
    assert.equal(await shown(page).locator('.outro-goal-main[aria-pressed=true]').count(), 0, id + ' resets');
  }
}
const pictures = [['strong', preset('trumpet-bb-starter'), 24, { E4: 2 }], ['rough', preset('trumpet-bb-one-octave'), 20, { '*': 9 }], ['wide', wide, 44, { 'B♭4': 1, E5: 1, G6: 1 }], ['many', wide, 44, { '*': 20 }], ['bass', preset('double-bass-starter-e'), 20, {}], ['none', preset('trumpet-bb-one-octave'), 0, {}]];
const views = ['classroom', 'chromebook', 'phone', 'fold8-cover', 'chromebook-short'].map(profile);
const only = process.env.OUTRO_ONLY;
const selected = name => !only || name.startsWith(only);
const jobs = Object.entries(scenes).filter(([name]) => selected(name));
// The result depends on the notes played, not the screen dimensions. Keep
// separate touch and desktop starts, and try every choice after each resize.
function addLayouts([name, range, count, slips], profiles, theme) {
  const title = id => [name, id, theme].filter(Boolean).join(' ');
  for (const touch of [false, true]) {
    const group = profiles.filter(view => view.hasTouch === touch && selected(title(view.id)));
    if (!group.length) continue;
    jobs.push([group.map(view => title(view.id)).join(', '), async () => {
      const page = await round(range, count, slips, { view: group[0], theme });
      try {
        for (const view of group) {
          if (view !== group[0]) await page.setViewportSize(view.viewport);
          await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
          await layout(page, `${name}-${view.id}-${theme ?? 'sunny'}`);
        }
      } finally { await page.context().close(); }
    }]);
  }
}
for (const picture of pictures) addLayouts(picture, views);
for (const theme of ['under', 'wonderland']) addLayouts(pictures[0], ['chromebook', 'phone'].map(profile), theme);
assert.ok(jobs.length, 'No matching result scene: ' + only);
const failed = [];
const work = async () => { for (let job; job = jobs.shift();) await job[1]().catch(error => { failed.push(job[0]); console.error(`✖ ${job[0]}\n${error.stack ?? error}`); }); };
try {
  // Pages of one Firefox share its mouse, so the drag has the browser to itself.
  if (jobs[0]?.[0] === 'rope') { const rest = jobs.splice(1); await work(); jobs.push(...rest); }
  await Promise.all(Array.from({ length: 4 }, work));
  assert.deepEqual(errors, []); assert.deepEqual(failed, []);
  console.log(`Round outro rehearsal passed in ${engine}.`);
} finally { await browser.close(); await host.close(); }
