import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { chromaticTug, names } from './built-brand.mjs';
import { answerName, choosePreset, notesMode, printedNote } from './notes-setup-helpers.mjs';
import { waitNotesSaved } from './notes-storage-helpers.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';
import { activityUrl } from '../src/shared/sharing/activity-link.ts';
import { captureRange, notesAdapter } from '../src/apps/tunotes/sharing.ts';
import { defaultTimed } from '../src/apps/tunotes/engine/challenge.ts';
import { presets } from '../src/apps/tunotes/domain/presets.ts';

const engine = process.env.TUNO_BROWSER || 'chromium';
const browser = await ({ chromium, firefox })[engine].launch();
const host = await hostBuild();
const output = `dist/validation/invitation-${engine}`;
await mkdir(output, { recursive: true });
const errors = [];
const button = (page, name) => page.getByRole('button', { name, exact: true });
const invitations = page => page.locator('.result-invitation-choices > [data-invitation]:visible').evaluateAll(nodes => nodes.map(node => node.dataset.invitation));
const message = page => page.locator('#recommendation').innerText();
const heading = page => page.locator('.practice-play-header h2').textContent();
const playing = page => page.locator('.practice-view[data-screen="playing"] .practice-play').waitFor();

async function open({ url = '/notes/', viewport = { width: 390, height: 844 }, theme } = {}) {
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const page = await context.newPage(); page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(theme => {
    if (theme) localStorage.setItem('tuno.theme.v1', theme);
    window.micTest = { asked: 0 };
    Object.defineProperty(navigator, 'mediaDevices', { value: { async getUserMedia() {
      window.micTest.asked++;
      if (window.micTest.wait) await new Promise(resolve => { window.micTest.allow = resolve; });
      if (window.micTest.deny) throw new DOMException('Denied', 'NotAllowedError');
      return new AudioContext().createMediaStreamDestination().stream;
    } } });
  }, theme);
  await page.goto(new URL(url, host.url).href);
  return page;
}
/** Start or Continue, then past the beginner preview. */
async function begin(page, start = page.locator('#notes-practice .start-split-main')) {
  await start.click();
  await page.locator('.practice-play:visible, .preview-start:visible').first().waitFor();
  if (await page.locator('.preview-start').isVisible()) await page.locator('.preview-start').click();
  await playing(page);
}
/** Reads the staff and answers with the visible names or piano keys. The first `wrong` answers are misses. */
async function answer(page, count, wrong = 0, piano = false) {
  for (let i = 0; i < count; i++) {
    const name = answerName(await printedNote(page));
    const right = piano ? page.locator('.keyboard-answers button:enabled').and(page.getByRole('button', { name: new RegExp(`^Answer ${name}( \\d)?$`) })) : button(page, name);
    if (i < wrong) await button(page, name === 'C' ? 'D' : 'C').click(); else await right.first().click();
    await page.waitForFunction(n => document.querySelector('#practice-counts').textContent.includes(`/ ${n} attempts`), i + 1);
  }
}
const finish = async page => {
  await button(page, 'Finish').click(); await page.locator('.practice-results').waitFor();
  // The pointer would otherwise rest on a choice and show its hover paint.
  await page.mouse.move(0, 0); await page.evaluate(() => Promise.all(document.getAnimations().filter(a => a instanceof CSSTransition).map(a => a.finished.catch(() => {}))));
};

try {
  async function unchangedResults() { // A shared link keeps its results, and so does Challenge.
    const range = captureRange(presets.find(p => p.id === 'trumpet-bb-starter'), false, false);
    const base = { mode: 'practice', ranges: [range], pace: 'instant', intro: false, rules: defaultTimed, format: 'turns' };
    const link = await activityUrl(new URL('/notes/', host.url).href, notesAdapter, base);
    const page = await open({ url: link });
    await button(page, 'Start Practice').click(); await playing(page); await answer(page, 20);
    // Otherwise the lack of an invitation could just be a score below the threshold.
    assert.match(await page.locator('#practice-counts').textContent(), /20 correct \/ 20 attempts/);
    await finish(page);
    assert.deepEqual(await invitations(page), []);
    assert.equal(await message(page), 'Ready for more? Try a broader preset next time.');
    await page.context().close();
    const challenge = await open();
    await notesMode(challenge, 'Challenge');
    await button(challenge, 'Start Challenge').click(); await button(challenge, 'Finish').click();
    await challenge.locator('#challenge-result').waitFor();
    assert.equal(await challenge.locator('.result-invitation').isVisible(), false);
    await challenge.context().close();
    console.log(`${engine}: shared link and Challenge unchanged.`);
  }
  await unchangedResults();
  // Personal invitations have different thresholds, targets and permission
  // handling on the rope. Exercise that screen's complete scenario set.
  if (chromaticTug) await import('./round-outro-rehearsal.mjs');
  else await Promise.all([
  async () => { // Below the bar on either side, nothing is offered.
    const page = await open();
    await choosePreset(page, 'trumpet-bb-starter');
    for (const [count, wrong] of [[19, 0], [20, 3]]) {
      await begin(page); await answer(page, count, wrong); await finish(page);
      assert.deepEqual(await invitations(page), [], `${count} answers with ${wrong} wrong offers nothing`);
      assert.equal(await button(page, 'Not now').isVisible(), false);
      assert.match(await message(page), /at your own pace/);
      await button(page, 'Edit setup').click();
    }

    // At the bar, three equal choices.
    await begin(page); await answer(page, 20, 2);
    const notes = await heading(page);
    await finish(page);
    assert.deepEqual(await invitations(page), ['fingering', 'instrument', 'notes']);
    assert.equal(await message(page), `Great round! Want to try something new with ${names.character}?`);
    assert.doesNotMatch(await page.locator('.practice-results').innerText(), /broader preset/);
    const look = await page.locator('.result-invitation-choices > [data-invitation]').evaluateAll(nodes => nodes.map(node => {
      const style = getComputedStyle(node), box = node.getBoundingClientRect();
      return JSON.stringify([style.backgroundColor, style.color, style.borderColor, style.boxShadow, style.fontWeight, Math.round(box.width), Math.round(box.height)]);
    }));
    assert.equal(new Set(look).size, 1, 'every choice has the same size and paint');
    // One announcement: focus lands on the heading, which carries the message. No live region repeats it.
    const spoken = await page.evaluate(() => {
      const node = document.activeElement;
      return [node.textContent, document.getElementById(node.getAttribute('aria-describedby'))?.textContent, !!document.querySelector('.result-invitation').closest('[aria-live],[role="status"]')];
    });
    assert.deepEqual(spoken, ['Practice results', await message(page), false]);
    for (const kind of ['fingering', 'instrument', 'notes']) {
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => document.activeElement.dataset.invitation), kind, 'keyboard order');
    }

    // One tap starts the same notes on fingerings, past the beginner preview. The first time, the warm-up comes first.
    await page.locator('[data-invitation="fingering"]').focus(); await page.keyboard.press('Enter');
    await page.locator('.warm-up').waitFor();
    await button(page, 'Skip').click();
    await playing(page);
    assert.equal(await heading(page), notes, 'the same notes');
    assert.equal(await page.locator('.note-entry').getAttribute('data-input-method'), 'fingering');
    assert.equal(await page.evaluate(() => localStorage.getItem('tunotes:input-method')), 'instrument');
    await page.context().close();
    console.log(`${engine}: the bar, equal choices, announcement and fingerings passed.`);
  },
  async () => { // Piano keys, then the instrument. Never back to names. Then the microphone stands alone.
    const page = await open();
    await choosePreset(page, 'flute-starter');
    await begin(page); await answer(page, 20); await finish(page);
    await button(page, 'Try piano keys Same notes').click();
    await playing(page);
    assert.equal(await page.locator('.note-entry').getAttribute('data-input-method'), 'keyboard');
    await answer(page, 20, 0, true); await finish(page);
    assert.deepEqual(await invitations(page), ['instrument', 'notes']);

    // The round waits for the browser's permission question.
    await page.evaluate(() => { window.micTest.wait = true; });
    await page.locator('[data-invitation="instrument"]').click();
    await page.waitForFunction(() => window.micTest.allow);
    assert.equal(await message(page), 'Allow microphone access to begin.');
    assert.equal(await page.locator('.practice-results').isVisible(), true, 'no round runs behind the permission prompt');
    await page.evaluate(() => { window.micTest.wait = false; window.micTest.allow(); });
    await playing(page);
    assert.equal(await page.evaluate(() => window.micTest.asked), 1);
    await button(page, 'Stop mic').waitFor();
    await button(page, 'Note Names').click(); await answer(page, 20);
    await button(page, 'Mic').click(); await finish(page);
    assert.deepEqual(await invitations(page), ['notes'], 'one choice stands alone');

    // More notes: the next built-in set is ready to start.
    await page.locator('[data-invitation="notes"]').click();
    await button(page, 'Start Practice').waitFor();
    assert.match(await page.locator('#preset-summary').textContent(), /F4–F5/);
    assert.equal(await page.evaluate(() => document.activeElement.textContent.includes('Start Practice')), true);
    await waitNotesSaved(page);
    await page.context().close();
    console.log(`${engine}: piano keys, microphone and more notes passed.`);
  },
  async () => { // Denied microphone: the round opens with its usual help and other answers. No next set: the picker opens.
    const page = await open();
    await choosePreset(page, 'violin-starter');
    await begin(page); await answer(page, 20); await finish(page);
    await page.evaluate(() => { window.micTest.deny = true; });
    await page.locator('[data-invitation="instrument"]').click();
    await playing(page);
    await page.getByText('Microphone permission denied.', { exact: false }).first().waitFor();
    await button(page, 'Note Names').click(); await answer(page, 20); await finish(page);
    await page.locator('[data-invitation="notes"]').click();
    await page.locator('.range-picker-dialog[open]').waitFor();
    await page.keyboard.press('Escape');

    // Not now is quiet for the visit, even after another strong round.
    await begin(page); await answer(page, 20); await finish(page);
    const stored = await page.evaluate(() => JSON.stringify(localStorage));
    await button(page, 'Not now').click();
    assert.deepEqual(await invitations(page), []);
    assert.equal(await message(page), 'No problem. Play again any time.');
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Practice results', 'focus stays in the results');
    assert.equal(await page.evaluate(() => JSON.stringify(localStorage)), stored, 'declining saves nothing');
    await begin(page, button(page, 'Retry')); await answer(page, 20); await finish(page);
    assert.deepEqual(await invitations(page), []);
    assert.equal(await message(page), 'Great round! Play again any time.');
    await page.context().close();
    console.log(`${engine}: denied microphone, note picker and Not now passed.`);
  },
  async () => { // Retry while the browser is still asking starts its own round. The late permission must not restart it.
    const page = await open();
    await choosePreset(page, 'trumpet-bb-starter');
    await begin(page); await answer(page, 20); await finish(page);
    await page.evaluate(() => { window.micTest.wait = true; });
    await page.locator('[data-invitation="instrument"]').click();
    await page.waitForFunction(() => window.micTest.allow);
    await begin(page, button(page, 'Retry'));
    await button(page, 'Note Names').click(); await answer(page, 3);
    await page.evaluate(() => window.micTest.allow());
    await page.waitForTimeout(500);
    assert.match(await page.locator('#practice-counts').textContent(), /3 correct \/ 3 attempts/);
    assert.equal(await page.locator('.note-entry').getAttribute('data-input-method'), 'names');
    await page.context().close();
    console.log(`${engine}: a late permission leaves the current round alone.`);
  },
  async () => { // Every profile, with three choices, two choices and one.
    const page = await open();
    await choosePreset(page, 'trumpet-bb-starter');
    for (const [state, method] of [['three'], ['two', 'Piano'], ['one', 'Mic']]) {
      if (state === 'three') await begin(page);
      else { await begin(page, button(page, 'Retry')); await button(page, 'Note Names').click(); }
      await answer(page, 20);
      if (method === 'Mic') await button(page, 'Mic').click();
      if (method === 'Piano') { await page.getByRole('button', { name: /^Choose instrument/ }).click(); await page.locator('.instrument-picker [data-instrument="piano"]').click(); }
      await finish(page);
      for (const { id, viewport } of viewportProfiles) {
        await page.setViewportSize(viewport);
        await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
        const layout = await page.evaluate(() => {
          const shown = [...document.querySelectorAll('.practice-results :is(h2,button,strong,small,summary,.result-uno,#recommendation)')].filter(node => node.getClientRects().length);
          const boxes = shown.map(node => ({ node, box: node.getBoundingClientRect() }));
          const controls = boxes.filter(({ node }) => node.matches('button,summary,#recommendation'));
          return {
            wide: document.documentElement.scrollWidth - innerWidth, tall: document.documentElement.scrollHeight - innerHeight,
            outside: boxes.filter(({ box }) => box.left < -1 || box.right > innerWidth + 1 || box.top < -1 || box.bottom + scrollY > document.documentElement.scrollHeight + 1).map(({ node }) => node.textContent || node.className),
            overlap: controls.flatMap(({ node, box }, i) => controls.slice(i + 1).filter(({ node: other, box: b }) => !node.contains(other) && box.left < b.right - 1 && b.left < box.right - 1 && box.top < b.bottom - 1 && b.top < box.bottom - 1).map(({ node: other }) => `${node.textContent} / ${other.textContent}`)),
            clipped: [...document.querySelectorAll('.result-invitation-choices > button')].filter(node => node.scrollWidth > node.clientWidth + 1 || node.scrollHeight > node.clientHeight + 1).map(node => node.textContent),
            short: controls.filter(({ node, box }) => node.matches('.result-invitation button') && box.height < 47.5).map(({ node }) => node.textContent),
          };
        });
        await reviewScreenshot(page, { path: `${output}/${state}-${id}.png` });
        if (process.env.MEASURE) { console.log(state, id, JSON.stringify(layout)); continue; }
        assert.ok(layout.wide <= 0, `${state} ${id}: no sideways scrolling`);
        for (const key of ['outside', 'overlap', 'clipped', 'short']) assert.deepEqual(layout[key], [], `${state} ${id}: ${key}`);
        // Short screens may scroll to the details below, as results do elsewhere. Phone and cover profiles fit whole.
        if (['phone', 'fold8-cover'].includes(id)) assert.ok(layout.tall <= 0, `${state} ${id}: fits without scrolling (${layout.tall})`);
      }
      await page.setViewportSize({ width: 390, height: 844 });
    }
    await page.context().close();
    console.log(`${engine}: ${viewportProfiles.length} viewports passed.`);
  },
  ].map(scene => scene()));
  assert.deepEqual(errors, []);
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally { await browser.close(); await host.close(); }
