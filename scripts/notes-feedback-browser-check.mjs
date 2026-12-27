import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import { positivePhrases } from '../src/apps/tunotes/ui/answer-feedback.ts';
import assert from 'node:assert/strict';
import { chromium, firefox } from './test-browsers.mjs';
import { mkdir } from 'node:fs/promises';
import { emptySnapshot } from '../src/apps/tunotes/persistence/store.ts';
import { keySignature } from '../src/apps/tunotes/domain/notation.ts';
import { hostBuild } from './test-host.mjs';

const name = process.env.TUNO_BROWSER || 'chromium';
const browser = await ({ chromium, firefox })[name].launch();
const host = await hostBuild();
const errors = [];
try {
  for (const [width, pace, reducedMotion, pitch] of [[360, 'instant', 'no-preference', 'B4'], [1280, 'instant', 'no-preference', 'E5'], [768, 'correct', 'reduce', 'C6'], [360, 'correct', 'no-preference', 'C4'], [1280, 'instant', 'no-preference', 'F#4']]) {
    const data = emptySnapshot();
    const preset = { id: 'feedback-fixture', name: 'Feedback fixture', clef: 'treble', range: [pitch, pitch], content: 'lines-and-spaces', key: keySignature(pitch.includes('#') ? 'G' : 'C'), accidentals: 'key-only', exactRange: true };
    data.customPresets.push(preset);
    data.profiles.push({ id: 'student', name: 'Student', defaultPresetId: preset.id, preview: false, contexts: [], results: [] });
    Object.assign(data.configuration, { presetId: preset.id, profileId: 'student', continueAfter: pace });
    const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(data => localStorage.setItem('tunotes:data:v1', JSON.stringify(data)), data);
    await page.goto(new URL('/notes/', host.url).href);
    await page.getByRole('button', { name: 'Start Practice', exact: true }).click();
    const staff = page.locator('.practice-play .staff');
    const answers = page.locator('.practice-play .answer-input');
    // The first animation frame fits the play surface after setup closes.
    await page.locator('.practice-view.play-stage .practice-play .staff').waitFor();
    const before = { staff: await staff.boundingBox(), answers: await answers.boundingBox() };
    const answer = async () => {
      if (pitch.includes('#')) await page.keyboard.down('ArrowUp');
      await page.keyboard.press(pitch[0].toLowerCase());
      if (pitch.includes('#')) await page.keyboard.up('ArrowUp');
    };
    await answer();
    await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('.answer-feedback')).opacity) > 0.6);
    assert.ok(positivePhrases.includes(await page.locator('.answer-feedback').textContent()));
    assert.equal(await page.locator('.answer-feedback-announcement').textContent(), await page.locator('.answer-feedback').textContent());
    assert.equal(await page.locator('#feedback > span').textContent(), '');
    assert.deepEqual(await staff.boundingBox(), before.staff);
    assert.deepEqual(await answers.boundingBox(), before.answers);
    // A prompt change moves feedback to a new staff. Resolve both in one browser task.
    const placement = async () => page.evaluate(() => {
      const svg = document.querySelector('.practice-play .staff');
      const text = svg.querySelector('.answer-feedback');
      const bounds = text.getBoundingClientRect();
      const notes = [...svg.querySelectorAll('.notehead, .note-accidental, .ledger')].map(note => note.getBoundingClientRect());
      const overlaps = notes.some(note => bounds.left < note.right && bounds.right > note.left && bounds.top < note.bottom && bounds.bottom > note.top);
      const frame = svg.getBoundingClientRect();
      return { overlaps, contained: bounds.left >= frame.left && bounds.right <= frame.right && bounds.top >= frame.top && bounds.bottom <= frame.bottom,
        x: Number(text.getAttribute('x')), y: Number(text.getAttribute('y')), angle: Number(/rotate\(([^ ]+)/.exec(text.getAttribute('transform'))[1]), opacity: Number(getComputedStyle(text).opacity), center: svg.viewBox.baseVal.width / 2 };
    });
    const firstPhrase = await page.locator('.answer-feedback').textContent();
    const first = await placement();
    assert.equal(first.overlaps, false, 'Feedback clears the note, accidental and ledger lines');
    assert.equal(first.contained, true, 'Feedback fits inside the staff viewport');
    assert.ok(Math.abs(first.x - first.center) <= 8 || first.x === first.center + 48, 'Feedback stays centered or beside the clef');
    assert.ok(first.opacity === 1, 'Settled feedback is opaque');
    await mkdir('dist/validation', { recursive: true });
    await reviewScreenshot(page, { path: `dist/validation/notes-feedback-${name}-${width}-${pace}-${pitch.replace('#', 'sharp')}.png` });
    await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('.answer-feedback')).opacity) === 0);
    // Advancing the prompt must not cut off the one-second animation.
    assert.ok(await page.locator('.answer-feedback').evaluate(text => text.getAnimations()[0].currentTime >= 1000));
    await answer();
    assert.match(await page.locator('#practice-counts').textContent(), /2 correct \/ 2 attempts/);
    await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('.answer-feedback')).opacity) > 0.6);
    assert.notEqual(await page.locator('.answer-feedback').textContent(), firstPhrase, 'Positive phrases do not repeat consecutively');
    const second = await placement();
    assert.equal(second.overlaps, false);
    if (reducedMotion !== 'reduce' && second.x !== second.center + 48) assert.notEqual(second.x, first.x, 'Placement varies on each answer');
    if (reducedMotion !== 'reduce') assert.notEqual(second.angle, first.angle, 'Angle varies on each answer');
    else assert.equal(second.angle, 0, 'Reduced motion keeps the text level');
    assert.match(await page.locator('#practice-counts').textContent(), /2 correct \/ 2 attempts/);
    await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('.answer-feedback')).opacity) === 0);
    await page.keyboard.press('a');
    assert.match(await page.locator('#practice-counts').textContent(), /2 correct \/ 2 attempts/);
    await page.getByRole('button', { name: 'Pause', exact: true }).click();
    assert.equal(await page.locator('.answer-feedback').textContent(), '');
    if (reducedMotion === 'reduce') {
      await page.getByRole('button', { name: 'Resume', exact: true }).click();
      await page.waitForFunction(() => document.querySelector('.practice-play .answer:not(:disabled)').getAttribute('aria-disabled') !== 'true');
      for (let correct = 3; correct <= 10; correct++) {
        await answer();
        if (correct === 5) assert.match(await page.locator('.answer-feedback').textContent(), /5 in a row/);
        if (correct < 10) await page.waitForFunction(() => document.querySelector('.practice-play .answer:not(:disabled)').getAttribute('aria-disabled') !== 'true');
      }
      assert.equal(await page.locator('.answer-feedback').textContent(), 'A treat for Uno!');
      assert.equal(await page.locator('.encouragement, #expansion-announcement').count(), 0);
      await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('.answer-feedback')).opacity) > 0.6);
      assert.equal((await placement()).overlaps, false);
      assert.equal((await placement()).contained, true);
      await reviewScreenshot(page, { path: `dist/validation/notes-feedback-${name}-treat.png` });
    }
    assert.deepEqual(errors, []);
    await context.close();
  }
  // Keep the anchor through a pitch change unless a new mark needs that space.
  {
    const data = emptySnapshot();
    const preset = { id: 'moving-staff', name: 'Moving staff fixture', clef: 'treble', range: ['C4', 'C6'], content: 'lines-and-spaces', key: keySignature('C'), accidentals: 'key-only', exactRange: true };
    data.customPresets.push(preset);
    data.profiles.push({ id: 'student', name: 'Student', defaultPresetId: preset.id, preview: false, contexts: [], results: [] });
    Object.assign(data.configuration, { presetId: preset.id, profileId: 'student', continueAfter: 'correct' });
    const context = await browser.newContext({ viewport: { width: 360, height: 900 } });
    const page = await context.newPage(); page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(data => { localStorage.setItem('tunotes:data:v1', JSON.stringify(data)); Math.random = () => 0.5; }, data);
    await page.goto(new URL('/notes/', host.url).href);
    await page.getByRole('button', { name: 'Start Practice', exact: true }).click();
    const viewBoxes = new Set();
    const bounds = () => page.locator('.answer-feedback').boundingBox();
    const assertFixed = (before, after) => {
      for (const key of ['x', 'y', 'width', 'height']) assert.ok(Math.abs(before[key] - after[key]) < 0.5, `Feedback ${key} stays fixed through the fade: ${before[key]} vs ${after[key]}`);
    };
    for (let index = 0; index < 4; index++) {
      const transform = await page.locator('.practice-play .staff .notehead').getAttribute('transform');
      const y = Number(/translate\([^ ]+ ([^)]+)\)/.exec(transform)[1]);
      const letter = 'CDEFGAB'[(30 + (140 - y) / 10 + 70) % 7].toLowerCase();
      await page.keyboard.press(letter);
      await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('.answer-feedback')).opacity) > 0.6);
      const before = await bounds();
      viewBoxes.add(await page.locator('.practice-play .staff').getAttribute('viewBox'));
      await page.waitForFunction(previous => document.querySelector('.practice-play .staff .notehead').getAttribute('transform') !== previous, transform);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      viewBoxes.add(await page.locator('.practice-play .staff').getAttribute('viewBox'));
      const settled = await bounds();
      const clear = box => page.locator('.practice-play .staff').evaluate((svg,b) =>
        [...svg.children].filter(n => !n.classList.contains('answer-feedback-layer')).every(n => {
          const m = n.getBoundingClientRect();
          return b.x+b.width+2 <= m.left || b.x-2 >= m.right || b.y+b.height+2 <= m.top || b.y-2 >= m.bottom;
        }), box);
      if (await clear(before)) assertFixed(before,settled);
      assert.ok(await clear(settled), 'Praise clears the new notation, including ledger notes');
      const overlay = await page.locator('.answer-feedback').evaluate(text => {
        const root = text.closest('.answer-feedback-layer');
        return {
          topmost: root === root.parentElement.lastElementChild,
          masked: !!root.querySelector('mask, [mask]'),
          stroke: getComputedStyle(text).stroke,
        };
      });
      assert.deepEqual(overlay, { topmost: true, masked: false, stroke: 'none' }, 'Changing notes cannot cut rectangular holes in feedback or paint a background outline');
      // This part of the fade lasts under 50 ms. Hold the real animation there instead of racing it.
      const faded = await page.locator('.answer-feedback').evaluate(text => {
        const [fade] = text.getAnimations();
        fade.pause(); fade.currentTime = 960;
        return Number(getComputedStyle(text).opacity);
      });
      assert.ok(faded > 0 && faded < 0.4, `Feedback is fading out at 960 ms: ${faded}`);
      assertFixed(settled, await bounds());
      await page.locator('.answer-feedback').evaluate(text => text.getAnimations()[0].play());
      await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('.answer-feedback')).opacity) === 0);
    }
    assert.ok(viewBoxes.size > 1, 'Regression covers changing staff viewBoxes');
    assert.deepEqual(errors, []);
    await context.close();
  }
  console.log(`${name}: feedback stays clear of notation and expires after one second across pacing modes, repeats, preserves layout, supports reduced motion and clears on pause.`);
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally { await browser.close(); await host.close(); }
