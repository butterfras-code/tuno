import { practiceResult, answerName, choosePreset, notesMode, printedNote, tryFingerings } from './notes-setup-helpers.mjs';
import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { openMethods } from './notes-hand-checks.mjs';
import { viewportProfiles, primaryViewports } from './viewport-profiles.mjs';
import { activityUrl } from '../src/shared/sharing/activity-link.ts';
import { captureRange, notesAdapter } from '../src/apps/tunotes/sharing.ts';
import { defaultTimed } from '../src/apps/tunotes/engine/challenge.ts';
import { normalizePreset, presets } from '../src/apps/tunotes/domain/presets.ts';
import { inputInstruments } from '../src/apps/tunotes/domain/input.ts';
import { stringStop } from '../src/shared/input/fingering-code.ts';
import { placementKey, stringKeys } from '../src/shared/input/string-input.ts';
import { lessonAttack, warmUpLesson } from '../src/apps/tunotes/engine/fingering-warm-up.ts';

// The first fingering warm-up: https://github.com/butterfras-code/tuno/issues/128. Rules and per-instrument
// sequences are covered faster in tests/fingering-warm-up.test.ts. This plays the real screen. Three valves and horn start
// from a resting hand, covered in notes-hand-first-browser-check.mjs. Here Uno places their valves.
const engine = process.env.TUNO_BROWSER || 'chromium';
const only = process.argv[2];
const browser = await ({ chromium, firefox })[engine].launch();
const host = await hostBuild();
const output = `dist/validation/warm-up-${engine}`;
await mkdir(output, { recursive: true });
const errors = [], failures = [];
const lessons = inputInstruments.filter(item => item.instrument && item.value !== 'trombone').map(item => warmUpLesson(item.value));
const button = (page, name) => page.getByRole('button', { name, exact: true });
const warmUp = page => page.locator('.warm-up');
const says = page => page.locator('.hand-prompt > span').first().innerText();
const played = page => page.locator('.warm-up-note.is-done').count();
const playing = page => page.locator('.practice-view[data-screen="playing"] .practice-play').waitFor();
const method = page => page.locator('.note-entry').getAttribute('data-input-method');
const counts = page => page.locator('#practice-counts').textContent();
/** Before a game, Challenge or a shared activity: the same hand screen, without the lesson. */
const handStep = page => page.getByRole('dialog', { name: 'Rest your hand', exact: true });

async function open({ url = '/notes/', viewport = { width: 1366, height: 650 }, touch = false, stored = {} } = {}) {
  const context = await browser.newContext({ viewport, hasTouch: touch, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const page = await context.newPage(); page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(stored => { if (!sessionStorage.ready) { sessionStorage.ready = '1'; for (const [key, value] of Object.entries(stored)) localStorage.setItem(key, value); } }, stored);
  await page.goto(new URL(url, host.url).href);
  await page.locator('.activity-setup-toolbar:visible').first().waitFor();
  return page;
}
async function pick(page, value) {
  await page.getByRole('button', { name: /^Input method/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Answer with' });
  await dialog.locator('[data-input-tile="instrument"]').click();
  await dialog.locator(`[data-instrument="${value}"]`).click();
  await dialog.getByRole('button', { name: 'Close input options' }).click();
}
const start = page => page.locator('#notes-practice .start-split-main').click();
/** Straight through the beginner preview when there is one. */
async function toPractice(page) {
  await page.locator('.practice-play:visible, .preview-start:visible').first().waitFor();
  if (await page.locator('.preview-start').isVisible()) await page.locator('.preview-start').click();
  await playing(page);
}
/** Holds pads with real keys, or with several real touches at once in Chromium. */
async function hand(page, lesson, touch) {
  if (touch && await page.locator('.hand-stage[data-phase="rest"]').count()) await page.getByRole('button', { name: 'Place them for me', exact: true }).click();
  const cdp = touch && await page.context().newCDPSession(page), points = new Map();
  const finger = label => lesson.chart.fingers.findIndex(f => f.label === label);
  const send = type => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...points.values()] });
  const held = () => page.locator('.warm-up .hand-valve[aria-pressed="true"]').count();
  return {
    async down(...labels) {
      for (const label of labels) {
        const index = finger(label);
        if (!cdp) { await page.keyboard.down(lesson.chart.fingers[index].key); continue; }
        const box = await page.locator('.warm-up .hand-valve').nth(index).boundingBox();
        points.set(label, { x: box.x + box.width / 2, y: box.y + box.height / 2, id: index }); await send('touchStart');
      }
    },
    async up(...labels) {
      if (!cdp) { for (const label of labels) await page.keyboard.up(lesson.chart.fingers[finger(label)].key); return; }
      points.clear(); await send('touchEnd');
    },
    async lands(count) { await page.waitForFunction(n => document.querySelectorAll('.warm-up-note.is-done').length === n, count); },
    held,
  };
}
/** All four notes by holding and lifting only. Never Space, never a button. */
async function playAll(page, lesson, touch, seen = async () => {}) {
  if (lesson.chart.placements) {
    for (const [i, note] of lesson.notes.entries()) {
      await seen(i);
      const stop = stringStop(lessonAttack(lesson.chart, note));
      const cue = page.locator('.string-lesson .hand-prompt');
      if (i === 0) assert.match(await cue.innerText(),/Hold finger/);
      if (i === 1) assert.match(await cue.innerText(),/Change to finger/);
      if (stop.finger) await page.keyboard.down(placementKey(stop.placement));
      assert.match(await cue.innerText(),stop.finger ? /Pluck / : /Pluck open /);
      await page.keyboard.press(stringKeys[lesson.chart.strings.indexOf(stop.string)]);
      await page.waitForFunction(n => document.querySelectorAll('.warm-up-note.is-done').length === n, i + 1);
      if (stop.finger) await page.keyboard.up(placementKey(stop.placement));
    }
    return;
  }
  const h = await hand(page, lesson, touch);
  let down = [];
  for (const [i, { hold }] of lesson.notes.entries()) {
    assert.doesNotMatch(await warmUp(page).innerText(), /\bpress\b|\btap\b|space/i, `${lesson.value}: nothing to press`);
    assert.equal(await warmUp(page).getByRole('button', { name: /open/i }).count(), 0, `${lesson.value}: no Open button`);
    await seen(i);
    if (!hold.length) { await h.up(...down); down = []; }
    else { await h.down(...hold.filter(label => !down.includes(label))); down = [...hold]; }
    await h.lands(i + 1);
  }
  await h.up(...down);
}
const scene = (name, run) => async () => { if (only && !name.includes(only)) return; try { await run(); console.log(`${engine}: ${name} passed.`); } catch (error) { failures.push(error); console.error(`${engine}: ${name} FAILED. ${error.stack}`); } };

try {
  const scenes = [
    // Input picker, for every instrument: the warm-up replaces the tip, then Practice starts at zero with the same notes.
    ...lessons.map((lesson, i) => scene(`first use on ${lesson.value}`, async () => {
      const touch = engine === 'chromium' && i % 2 === 0;
      const page = await open(touch ? { viewport: { width: 390, height: 844 }, touch } : {});
      await choosePreset(page, lesson.starter.id);
      await pick(page, lesson.value); await start(page);
      await warmUp(page).waitFor();
      assert.equal(await page.evaluate(() => localStorage.getItem('tunotes:fingering-warm-up')), 'seen');
      if (lesson.chart.placements) {
        const fit = page.locator('.string-fit');
        await fit.waitFor();
        await reviewScreenshot(page, { path: `${output}/${lesson.value}-fingers.png` });
        await button(page, 'Next').click();
        await reviewScreenshot(page, { path: `${output}/${lesson.value}-strings.png` });
        await button(page, 'Play').click();
      }
      assert.equal(await button(page, 'Skip').isVisible(), true);
      await playAll(page, lesson, touch);
      assert.equal(await says(page), 'You played all four.');
      // One main button, first and focused. The way back to the lesson stays quiet.
      await button(page, 'Play again').waitFor();
      assert.deepEqual(await warmUp(page).locator('.hand-actions button:visible').allInnerTexts(), ['Start Practice', 'Play again']);
      assert.equal(await warmUp(page).locator('.control--cta:visible').count(), 1);
      assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Start Practice');
      await button(page, 'Play again').click(); assert.equal(await played(page), 0);
      await playAll(page, lesson, touch);
      assert.equal(await says(page), 'You played all four.');
      await warmUp(page).getByRole('button', { name: 'Start Practice', exact: true }).click(); await toPractice(page);
      assert.match(await counts(page), /0 correct \/ 0 attempts/);
      assert.equal(await page.locator('.practice-play-header h2').textContent(), lesson.starter.name);
      if (lesson.chart.placements) {
        await page.locator('.practice-play .string-attack').first().waitFor();
        assert.equal(await page.locator('.practice-play .string-attack').count(), 4);
        assert.equal(await page.locator('.practice-play .string-stop').count(), lesson.chart.placements.filter(p => p.length === 1).length);
        await reviewScreenshot(page, { path: `${output}/${lesson.value}-practice.png` });
      } else assert.equal(await page.locator('.practice-play .fingering-valve').count(), lesson.chart.fingers.length);
      assert.equal(await handStep(page).count(), 0, 'the hand step does not follow');
      await page.context().close();
    })),
    // Once with valves placed for keys, once with fixed pads.
    ...['trumpet-bb', 'euphonium-4'].map(value => scene(`mistakes and help on ${value}`, async () => {
      const lesson = warmUpLesson(value), page = await open({ stored: { 'tunotes:input-method': 'instrument', 'tunotes:input-instrument': value } });
      if (value !== 'trumpet-bb') { await choosePreset(page, lesson.starter.id); await pick(page, value); }
      // A saved choice is enough.
      await start(page); await warmUp(page).waitFor();
      const h = await hand(page, lesson);
      assert.equal(await page.evaluate(() => document.activeElement.tagName), 'H2');
      assert.equal(await page.locator('.hand-prompt').getAttribute('role'), 'status');
      assert.match(await page.locator('.warm-up-staff').getAttribute('aria-label'), value === 'trumpet-bb' ? /^treble clef\. Note 1 of 4, first space from bottom\.$/ : /^bass clef\. Note 1 of 4, /);
      await page.keyboard.down('j'); await page.waitForTimeout(60); await page.keyboard.up('j');
      assert.equal(await says(page), 'Hold it a little longer.');
      await h.down('3'); await page.waitForFunction(() => document.querySelector('.hand-prompt').textContent.startsWith('Not yet. Lift 3. Hold 1.'));
      await reviewScreenshot(page, { path: `${output}/miss-${value}-chromebook.png` });
      await h.up('3'); assert.equal(await played(page), 0);
      await page.keyboard.press('Space'); await page.waitForTimeout(500); assert.equal(await played(page), 0, 'Space is not an answer');
      // Losing the window on the open note still counts as fingers up.
      await h.down('1'); await h.lands(1); await h.down('2'); await h.lands(2);
      await page.waitForTimeout(1200); assert.equal(await played(page), 2, 'held fingers wait');
      await page.evaluate(() => window.dispatchEvent(new Event('blur'))); await h.lands(3);
      await h.up('1', '2');
      await page.waitForTimeout(1200); assert.equal(await played(page), 3, 'resting fingers do not answer a held note');
      await h.down('1', '3'); await h.lands(4); await h.up('1', '3');
      await button(page, 'Play again').click(); assert.equal(await says(page), 'Hold 1.');
      assert.equal(await page.locator('.hand-cue:not(:empty)').innerText(), '↓ Hold');
      // Tab reaches a pad, which holds with Space like any finger.
      await page.locator('.warm-up .hand-valve').first().focus(); await page.keyboard.down('Space'); await h.lands(1); await page.keyboard.up('Space');
      await button(page, 'Skip').click(); await toPractice(page);
      assert.match(await counts(page), /0 correct \/ 0 attempts/);
      await page.context().close();
    })),
    // Games open the hand step alone: notes-games-hand covers it.
    scene('once, and never where it does not belong', async () => {
      const saved = { 'tunotes:input-method': 'instrument', 'tunotes:input-instrument': 'trumpet-bb' };
      const never = async (what, options) => {
        const page = await open(options); await start(page); await toPractice(page); await page.waitForTimeout(150);
        assert.equal(await warmUp(page).count(), 0, what); return page;
      };
      const checks = [
        async () => { // Skipping is seen: no second warm-up and no hand step, now or after a reload.
          const page = await open({ stored: saved });
          await start(page); await button(page, 'Skip').click(); await toPractice(page);
          assert.equal(await handStep(page).count(), 0);
          await button(page, 'Finish').click(); await practiceResult(page, 'Retry').click(); await toPractice(page); assert.equal(await warmUp(page).count(), 0);
          await page.reload(); await start(page); await toPractice(page);
          assert.equal(await warmUp(page).count() + await handStep(page).count(), 0); await page.context().close();
        },
        async () => { const page = await never('the old tip was dismissed', { stored: { ...saved, 'tunotes:fingering-tip-dismissed': 'true' } }); await page.context().close(); },
        async () => { const page = await never('note names', {}); await page.context().close(); },
        async () => { const page = await never('piano', { stored: { 'tunotes:input-method': 'instrument', 'tunotes:input-instrument': 'piano' } }); assert.equal(await method(page), 'keyboard'); await page.context().close(); },
        async () => { // Challenge opens the hand step alone, and spends nothing: Practice still opens the warm-up.
          const page = await open({ stored: saved });
          const offered = async () => { await page.getByRole('button', { name: /^Input method: / }).click(); const seen = await page.locator('.try-fingerings:visible').count(); await page.keyboard.press('Escape'); return seen; };
          await notesMode(page, 'Challenge'); assert.equal(await offered(), 0);
          await button(page, 'Start Challenge').click(); await handStep(page).waitFor(); assert.equal(await warmUp(page).count(), 0);
          await button(page, 'Play').click(); await notesMode(page, 'Practice');
          assert.equal(await offered(), 1);
          await start(page); await warmUp(page).waitFor();
          await page.context().close();
        },
        async () => { // A shared activity opens the hand step alone.
          const range = captureRange(presets.find(p => p.id === 'trumpet-bb-starter'), false, false);
          const link = await activityUrl(new URL('/notes/', host.url).href, notesAdapter, { mode: 'practice', ranges: [range], pace: 'instant', intro: false, rules: defaultTimed, format: 'turns' });
          const page = await open({ url: link }); assert.equal(await page.locator('.try-fingerings').isVisible(), false);
          await pick(page, 'trumpet-bb'); await button(page, 'Start Practice').click(); await handStep(page).waitFor();
          assert.equal(await warmUp(page).count(), 0); assert.equal(await page.evaluate(() => localStorage.getItem('tunotes:fingering-warm-up')), null);
          await page.context().close();
        },
      ];
      if (engine === 'firefox') { for (const check of checks) await check(); }
      else await Promise.all(checks.map(run => run()));
    }),
    scene('placement evidence on a shared violin range', async () => {
      const preset = normalizePreset({ id:'custom-shared', name:'F', clef:'treble', instrument:'violin',
        range:['F4','F4'], content:'lines-and-spaces', exactRange:true, accidentals:'key-only',
        key:{tonic:{letter:'C',accidental:0,octave:4},fifths:0,mode:'major'} });
      const url = await activityUrl(new URL('/notes/',host.url).href,notesAdapter,{
        mode:'practice', ranges:[captureRange(preset,false,true)], pace:'instant', intro:false, rules:defaultTimed, format:'turns',
      });
      const page = await open({url,stored:{'tunotes:fingering-tip-dismissed':'true'}});
      await pick(page,'violin'); await start(page); await playing(page);
      const demo = page.locator('dialog.string-discovery');
      await demo.waitFor();
      await page.keyboard.press('k');
      assert.match(await counts(page),/0 attempts/);
      const pad = await demo.locator('.string-stop[data-finger="2"]').boundingBox();
      await page.mouse.move(pad.x+pad.width/2,pad.y+pad.height/2);
      await page.mouse.down();
      await page.mouse.move(pad.x+pad.width/2,pad.y+2,{steps:5});
      await page.mouse.up();
      await demo.getByText('That’s low 2!').waitFor();
      await demo.getByRole('button',{name:'Continue'}).click();
      assert.match(await counts(page),/0 attempts/);
      assert.equal(await page.evaluate(() => localStorage.getItem('tunotes:string-gesture:violin')), 'done');
      const attack = async key => {
        await page.keyboard.down(key); await page.keyboard.press('k'); await page.keyboard.up(key);
      };
      for (const n of [0,1]) {
        await attack('d'); await page.locator('.string-correction:visible').waitFor();
        assert.match(await counts(page),new RegExp(n+' attempts'));
        const oldNote = await page.locator('.practice-play .staff-panel > svg').first().elementHandle();
        await attack('c');
        await page.waitForFunction(n => document.querySelector('#practice-counts').textContent.includes(n+' correct'),n+1);
        await page.locator('.string-correction:visible').waitFor({state:'hidden'});
        await oldNote.waitForElementState('hidden');
      }
      await button(page,'Finish').click();
      await page.locator('.practice-results:visible .practice-result-details summary').click();
      assert.match(await page.locator('.practice-results:visible .practice-result-details').innerText(),/Low 2 on D.*2 reminders.*twice/);
      await page.context().close();
    }),
    scene('changing input in the middle of a round', async () => {
      const page = await open(); await choosePreset(page, 'trumpet-bb-starter'); await start(page); await toPractice(page);
      const note = answerName(await printedNote(page)); await button(page, note).first().click();
      await page.waitForFunction(() => /1 correct \/ 1 attempts/.test(document.querySelector('#practice-counts').textContent));
      const before = await printedNote(page);
      await openMethods(page); await page.getByRole('button', { name: /^Choose instrument/ }).click(); await page.locator('.instrument-picker [data-instrument="trumpet-bb"]').click();
      await warmUp(page).waitFor(); await playAll(page, warmUpLesson('trumpet-bb'));
      await button(page, 'Back to Practice').click(); await toPractice(page);
      assert.match(await counts(page), /1 correct \/ 1 attempts/);
      const after = await printedNote(page);
      if (['C4', 'G4'].includes(before)) assert.match(after, /^[DEF]4$/, 'begin the new hand sequence on valves');
      else assert.equal(after, before, 'keep a playable prompt');
      assert.equal(await page.locator('.practice-pause:visible').count(), 0); assert.equal(await handStep(page).count(), 0);
      await page.keyboard.down('j'); await page.waitForTimeout(450); await page.keyboard.up('j'); assert.match(await counts(page), /\/ 2 attempts/, 'the round goes on');
      await page.context().close();
    }),
    scene('Uno’s invitation', async () => {
      const page = await open(); await choosePreset(page, 'trumpet-bb-starter'); await start(page); await toPractice(page);
      for (let i = 0; i < 20; i++) { await button(page, answerName(await printedNote(page))).first().click(); await page.waitForFunction(n => document.querySelector('#practice-counts').textContent.includes(`/ ${n} attempts`), i + 1); }
      await button(page, 'Finish').click();
      const outro = page.locator('.tug-outro[open]');
      if (await outro.isVisible()) {
        await outro.locator('.outro-goal.is-low .outro-goal-main').click();
        assert.match(await outro.locator('.outro-next').innerText(), /fingerings/i);
        await practiceResult(page, 'Retry').click();
      } else await page.locator('[data-invitation="fingering"]').click();
      await warmUp(page).waitFor(); assert.equal(await outro.count(), 0);
      assert.equal(await page.locator('.practice-results').isVisible(), false);
      await button(page, 'Skip').click(); await toPractice(page); assert.equal(await method(page), 'fingering');
      await page.context().close();
    }),
    scene('Try fingerings from Input', async () => {
      const page = await open();
      // Choosing Fingering is a choice. Only what comes after it must leave no trace.
      await tryFingerings(page); await page.keyboard.press('Escape');
      const stored = () => page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([key]) => key !== 'tunotes:fingering-warm-up' && !key.startsWith('tunotes:hand-step:')).sort()));
      const notes = () => page.locator('#preset-summary').textContent(), before = [await stored(), await notes()];
      const ask = async name => { await tryFingerings(page); await page.getByRole('dialog', { name: 'What do you play?' }).getByRole('button', { name, exact: true }).click(); await warmUp(page).waitFor(); };
      await tryFingerings(page); await reviewScreenshot(page, { path: `${output}/ask-chromebook.png` }); await page.keyboard.press('Escape');
      await ask('Cello'); await page.locator('.string-fit').getByText('Skip').click(); await button(page, 'Skip').click();
      assert.deepEqual([await stored(), await notes()], before, 'looking changes nothing'); assert.match(await page.getByRole('button', { name: /^Input method/ }).getAttribute('aria-label'), /Piano/);
      // Treble lines and spaces do not fit cello fingerings: offer, never replace.
      await ask('Cello'); await playAll(page, warmUpLesson('cello'));
      assert.match(await page.locator('.warm-up-other').innerText(), /don’t all fit Cello fingerings/);
      await reviewScreenshot(page, { path: `${output}/offer-chromebook.png` });
      await button(page, 'Keep my notes').click(); assert.deepEqual([await stored(), await notes()], before, 'kept');
      await ask('Cello'); await playAll(page, warmUpLesson('cello')); await button(page, 'Practice Big 5: D').click(); await toPractice(page);
      assert.match(await page.locator('.practice-play-header h2').textContent(), /Cello — Big 5: D/); assert.equal(await method(page), 'fingering');
      // Leaving for another view closes it. Notes for an instrument without fingerings do not offer it.
      await button(page, 'Finish').click(); await practiceResult(page, 'Edit setup').click(); await tryFingerings(page); await warmUp(page).waitFor(); await button(page, 'Skip').click();
      await choosePreset(page, 'flute-starter', false, {commit:false}); assert.equal(await page.locator('.try-fingerings').isVisible(), false);
      await page.context().close();
    }),
    ...['euphonium-4', 'violin', 'tuba-4'].map(value => scene(`every size on ${value}`, async () => {
      const lesson = warmUpLesson(value);
      const page = await open({ touch: engine === 'chromium' }); await choosePreset(page, lesson.starter.id);
      await reviewScreenshot(page, { path: `${output}/setup-chromebook.png` });
      await tryFingerings(page);
      const four = page.getByRole('dialog', { name: 'What do you play?' }).locator(`[data-instrument="${value}"]`);
      await page.locator('.warm-up, .warm-up-ask').first().waitFor(); if (await four.isVisible()) await four.click();
      await warmUp(page).waitFor();
      if (lesson.chart.placements) {
        await page.locator('.string-fit').getByText('Skip').click();
        for (const {id, viewport} of viewportProfiles) {
          await page.setViewportSize(viewport);
          await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
          const pads = await warmUp(page).locator('.string-stop, .string-attack').evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect().toJSON()));
          assert.equal(pads.length, lesson.chart.placements.filter(p => p.length === 1).length + 4);
          for (const [i, a] of pads.entries()) {
            assert.ok(a.left >= 0 && a.top >= 0 && a.right <= viewport.width + 1 && a.bottom <= viewport.height + 1 && a.width >= 47.5 && a.height >= 47.5, id);
            for (const b of pads.slice(i + 1)) assert.ok(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top, id);
          }
          await reviewScreenshot(page, { path: `${output}/${value}-hold-${id}.png` });
        }
        await playAll(page, lesson); await page.context().close(); return;
      }
      const h = await hand(page, lesson);
      const look = async state => { for (const { id, viewport } of viewportProfiles) {
        await page.setViewportSize(viewport); await page.evaluate(() => { scrollTo(0, 0); return new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))); });
        // Another way up asks for the hand again, with every spot reachable, and the lesson waits where it was.
        if (await page.locator('.hand-stage[data-phase="rest"]').count()) {
          assert.deepEqual(await page.locator('.hand-first button, .hand-words').evaluateAll(nodes => nodes.filter(node => node.checkVisibility({ visibilityProperty: true })).map(node => node.getBoundingClientRect()).filter(b => b.left < -1 || b.top < -1 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1)), [], `${value} ${state} ${id}: resting again fits`);
          await button(page, 'Place them for me').click(); await page.waitForTimeout(500);
        }
        const layout = await page.evaluate(() => {
          const box = node => { const { left, top, right, bottom, width, height } = node.getBoundingClientRect(); return { left, top, right, bottom, width, height, name: node.textContent }; };
          const shown = selector => [...document.querySelectorAll(selector)].filter(node => node.checkVisibility({ visibilityProperty: true })).map(box);
          const parts = shown('.warm-up-head h2, .warm-up button, .hand-prompt, .warm-up-paper, .warm-up-which, .warm-up-other');
          return { wide: document.documentElement.scrollWidth - innerWidth, bottom: Math.max(...parts.map(part => part.bottom)) - innerHeight, pads: shown('.warm-up .hand-valve'), controls: shown('.warm-up button'),
            outside: parts.filter(part => part.left < -1 || part.right > innerWidth + 1).map(part => part.name), paper: shown('.warm-up-paper')[0].height,
            overlap: parts.flatMap((a, i) => parts.slice(i + 1).filter(b => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1).map(b => `${a.name} / ${b.name}`)) };
        });
        await reviewScreenshot(page, { path: `${output}/${value}-${state}-${id}.png` });
        if (process.env.MEASURE) { console.log(value, state, id, JSON.stringify({ ...layout, pads: layout.pads.length, controls: layout.controls.length })); continue; }
        const context = `${value} ${state} ${id}`;
        assert.ok(layout.wide <= 0, `${context}: no sideways scrolling`);
        assert.deepEqual([layout.outside, layout.overlap], [[], []], context);
        for (const pad of layout.pads) assert.ok(pad.width >= 48 && pad.height >= 48, `${context}: pad size`);
        for (const control of layout.controls) assert.ok(control.height >= 47.5, `${context}: ${control.name} is ${control.height}`);
        assert.ok(layout.paper >= 110, `${context}: the staff keeps room (${layout.paper})`);
        if ([...primaryViewports.map(profile => profile.id), 'phone-landscape', 'phone-small'].includes(id)) assert.ok(layout.bottom <= 1, `${context}: fits without scrolling (${layout.bottom})`);
      } };
      // The pads settle in their first places again before a finger looks for them.
      const back = async () => { await page.setViewportSize({ width: 1366, height: 650 }); await page.waitForTimeout(500); };
      await look('hold'); await back();
      await h.down(...lesson.notes[0].hold); await h.lands(1); await look('change'); await back();
      // Turning the screen lets go of everything, as a real hand does. Take the new note whole.
      await h.up(...lesson.notes[0].hold); await h.down(...lesson.notes[1].hold); await h.lands(2); await look('lift'); await back();
      await h.up(...lesson.notes[1].hold); await h.lands(3);
      await h.down(...lesson.notes[3].hold); await h.lands(4); await h.up(...lesson.notes[3].hold); await look('done');
      await page.context().close();
    })),
  ];
  // Firefox contexts can take focus mid-slide or during the transition to Practice.
  // Keep real blur cancellation enabled and give each scene the foreground.
  await Promise.all(Array.from({ length: engine === 'firefox' ? 1 : 4 }, async () => { while (scenes.length) await scenes.shift()(); }));
  assert.deepEqual(errors, []);
  if (failures.length) throw failures[0];
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally { await browser.close(); await host.close(); }
