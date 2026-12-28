import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { held, perform, prepare, readMusic, tapped } from './rhythm-craft-perform-driver.mjs';
import { place, target, trumpet } from './rhythm-craft-melody-driver.mjs';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import { primaryViewports, secondaryViewports } from './viewport-profiles.mjs';

// Rhythm Craft's Perform screen, played in real time. The same seed makes the same puzzle, so one page can show
// the music and another has to keep it to itself.
const engine = process.env.TUNO_BROWSER || 'chromium';
const launch = () => ({ chromium, firefox })[engine].launch(engine === 'chromium'
  ? { args: ['--autoplay-policy=no-user-gesture-required'] } : { firefoxUserPrefs: { 'media.autoplay.default': 0 } });
// With several pages in one Firefox, a click meant for one can reach another and stop its take. There, each page gets a browser of its own.
const shared = engine === 'chromium' ? await launch() : null, browsers = new Set(shared ? [shared] : []);
const host = await hostBuild();
const output = `dist/validation/rhythm-craft-perform-${engine}`;
await mkdir(output, { recursive: true });
const errors = [];

async function open({ width = 1366, height = 650, touch = false, listen = false, melody = false, preset = 'uno-3', seed = 4, theme = 'sunny' } = {}) {
  const browser = shared ?? await launch();
  browsers.add(browser);
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, reducedMotion: 'reduce' });
  if (!shared) context.once('close', () => { browsers.delete(browser); void browser.close(); });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(prepare, [preset, listen, melody, trumpet, seed]);
  await page.goto(new URL(`/rhythm/?game=rhythm-craft&theme=${theme}`, host.url).href);
  if (melody) await page.waitForSelector('.rc-melody-change:not([disabled])');
  await page.locator('.rc-start-btn').click();
  await page.locator('.rc-notation-svg').first().waitFor();
  return page;
}
const btn = (page, name) => page.locator('.rc-perform').getByRole('button', { name, exact: true });
const enter = page => page.locator('.rc-perform-btn').click();
const back = page => btn(page, 'Back to building').click();
const submit = page => page.locator('.rc-submit-btn').click();
const says = page => page.locator('.rc-foreman-speech').textContent();
const results = page => page.locator('.rc-results').innerText().then(text => text.replace(/\s+/g, ' '));
/** Materials to spend. Deposits are saved in turn under this lock, so waiting for it lets every earlier one land. */
const bank = page => page.evaluate(() => {
  const key = 'tuno:rhythm-craft:materials';
  return navigator.locks.request(key, () => {
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}');
    return ['structure', 'detail', 'connectors', 'decor'].reduce((sum, id) => sum + (saved[id] ?? 0), 0);
  });
});
const banked = async (page, amount) => assert.equal(await bank(page), amount);
/** What the finished blueprint says the building itself paid. */
const buildingPay = page => page.evaluate(() => [...document.querySelectorAll('.rc-blueprint-material:not([hidden]) strong')]
  .reduce((sum, node) => sum + Number(node.textContent), 0));
const waiting = async page => Number((await page.locator('.rc-waiting').textContent()).match(/\d+/)?.[0] ?? 0);
/** Materials named in the results, all together. */
const earned = page => page.locator('.rc-earned-material strong').allTextContents().then(list => list.reduce((sum, text) => sum + Number(text), 0));
/** Everything placed, and what is selected, as the workbench shows it. */
const bench = page => page.evaluate(() => [...document.querySelectorAll('.rc-placed-body')].map(node => node.getAttribute('aria-label')).join(' | ')
  + ` / ${document.querySelector('[data-piece-key][aria-pressed="true"]')?.dataset.pieceKey ?? ''}`);
async function tapIn(page, item) {
  const piece = page.locator(`[data-piece-key="${item.kind}:${item.type}"]`);
  if (await piece.getAttribute('aria-pressed') !== 'true') await piece.click();
  await page.locator(`[data-drop-slot][data-measure="${item.measure}"]`).evaluateAll((slots, at) => {
    slots.find(slot => slot.dataset.startNum / slot.dataset.startDen * 16 === at).click();
  }, item.start);
}
/** Build the whole answer with the palette, dots and ties included. */
async function build(page, music) {
  for (const item of music.events) await tapIn(page, item);
  for (const [i, item] of music.events.entries()) {
    if (item.dots) { await page.locator('[data-piece-key="mod:dot"]').click(); await page.locator('.rc-placed-body').nth(i).click(); }
    if (item.tied) { await page.locator('[data-piece-key="mod:tie"]').click(); await page.locator('.rc-placed-body').nth(i).click(); }
  }
}
async function tempo(page, bpm) {
  while (Number((await page.locator('.rc-tempo-now').textContent()).match(/\d+/)[0]) < bpm) await btn(page, 'Faster').click();
}

const scenarios = {
  'perform first, with nothing built, then build and collect': async () => {
    // Seed 7 of Uno1 is short: four notes and a rest.
    const page = await open({ preset: 'uno-1', seed: 7 }), music = await readMusic(page);
    await page.locator('[data-piece-key]').first().click();
    const before = await bench(page);
    await enter(page);
    assert.equal(await page.locator('.rc-workspace-shell').isVisible(), false, 'the workshop is put away');
    assert.equal(await page.evaluate(() => document.activeElement.className), 'rc-pad');
    await perform(page, music, tapped(music), { start: 'space' });
    assert.equal(await page.evaluate(() => window.sounds.filter(s => s.frequency < 200).length), music.sounds.length, 'one audible attack per tap');
    assert.match(await results(page), /You can play it! In time 4 of 4 Quiet rests 1 of 1 .*Finish building to collect them\. Can you write it\?/);
    const saved = await earned(page);
    assert.ok(saved >= 3);
    assert.equal(await bank(page), 0, 'not to spend yet');
    // The same take again earns nothing, and may be played as often as anyone likes.
    await perform(page, music, tapped(music), { start: 'Try again' });
    assert.equal(await earned(page), 0);
    assert.doesNotMatch(await results(page), /You can play it!/);
    // Tap + Hold adds only what Tap could not hear.
    await btn(page, 'Use Tap + Hold').click();
    await perform(page, music, held(music));
    const more = await earned(page);
    assert.ok(more > 0);
    assert.match(await results(page), /Held 4 of 4/);
    await btn(page, 'Back to building').click();
    assert.equal(await bench(page), before, 'nothing was built or chosen for the student');
    assert.equal(await waiting(page), saved + more);
    await submit(page);
    assert.equal(await bank(page), 0, 'an empty Submit delivers nothing');
    await build(page, music);
    await submit(page);
    assert.match(await says(page), new RegExp(`${saved + more} from performing are here too`));
    const paid = await buildingPay(page);
    await banked(page, paid + saved + more);
    assert.equal(await waiting(page), 0);
    await submit(page);
    await page.waitForTimeout(200);
    await banked(page, paid + saved + more);
    await page.context().close();
  },
  'perform after building: invited, paid at once, never required': async () => {
    const page = await open({ preset: 'uno-1', seed: 7 }), music = await readMusic(page);
    await build(page, music);
    await submit(page);
    assert.match(await says(page), /Blueprint matched!.*Can you play it\?/);
    assert.equal(await page.locator('.rc-perform-btn.is-invited').count(), 1);
    assert.equal(await page.locator('.rc-next-btn').isEnabled(), true);
    const paid = await buildingPay(page);
    assert.ok(paid > 0);
    await banked(page, paid);
    await enter(page);
    assert.equal(await btn(page, 'Notation').getAttribute('aria-pressed'), 'true', 'a finished piece is read as music');
    await btn(page, 'Tap + Hold').click();
    await perform(page, music, held(music));
    assert.match(await results(page), /Added to your materials/);
    await banked(page, paid + await earned(page));
    await btn(page, 'Next puzzle').click();
    await page.locator('.rc-workspace-shell:visible').waitFor();
    assert.equal(await page.locator('.rc-placed-body').count(), 0);
    await page.context().close();
  },
  'Listen First keeps its rhythm hidden, and the ear is worth more': async () => {
    const answer = await open({ listen: true });
    await answer.locator('.rc-reveal').click();
    const music = await readMusic(answer);
    await answer.context().close();
    const page = await open({ listen: true });
    await enter(page);
    /** Everything the screen says or draws about the music. */
    const seen = () => page.evaluate(() => {
      const host = document.querySelector('.rc-perform');
      return { drawn: host.querySelectorAll('[data-bp-kind], [data-event-id], .rc-take-want, .rc-take-sign').length,
        words: [...host.querySelectorAll(':not(dialog, dialog *)')].flatMap(e => [e.getAttribute('aria-label'), e.getAttribute('title'), ...[...e.childNodes].filter(n => n.nodeType === 3).map(n => n.data)]).filter(Boolean).join(' | ') };
    });
    const secret = /half|quarter|eighth|sixteenth|dotted note|tied to|missed|skipped|came (late|early)|◂|▸|○|×/i;
    let now = await seen();
    assert.equal(now.drawn, 0);
    assert.doesNotMatch(now.words, secret);
    assert.equal(await page.locator('.rc-perform-views').isVisible(), false, 'there is only one thing to look at');
    await btn(page, 'Tap + Hold').click();
    // One note late and one left out: the lane shows the student's own presses and no more.
    const uneven = held(music).map(([down, up], i) => i === 1 ? [down + 0.32, up] : [down, up]).filter((_, i) => i !== 4);
    await perform(page, music, uneven);
    now = await seen();
    assert.equal(now.drawn, 0);
    assert.doesNotMatch(now.words, secret);
    assert.match(await results(page), /Held \d (?!of)/, 'how many notes are long stays unsaid');
    await reviewScreenshot(page, { path: `${output}/listen-hidden.png` });
    await perform(page, music, held(music), { start: 'Try again' });
    assert.match(await results(page), /You can play it!.*by ear/);
    const byEar = await page.locator('.rc-earned-where').textContent().then(text => Number(text.match(/\d+/)[0]));
    await back(page);
    assert.equal(await page.locator('.rc-stage').getAttribute('data-listen'), 'sound', 'playing it reveals nothing');
    assert.equal(await page.locator('.rc-placed-body').count(), 0);
    await page.context().close();

    // Reading it first is worth the same as an ordinary puzzle.
    const read = await open({ listen: true });
    await read.locator('.rc-reveal').click();
    await enter(read);
    await btn(read, 'Tap + Hold').click();
    await perform(read, music, held(music));
    assert.doesNotMatch(await results(read), /by ear/);
    assert.ok(byEar > await earned(read));
    // Hiding it again is practice. What was seen was seen.
    await back(read);
    await read.locator('.rc-roll-up').click();
    await enter(read);
    await perform(read, music, held(music));
    assert.equal(await earned(read), 0);
    await read.context().close();
  },
  'the workbench comes back as it was, and Undo still knows its past': async () => {
    const page = await open({ width: 390, height: 844, touch: true }), music = await readMusic(page);
    for (const item of music.events.slice(0, 2)) await tapIn(page, item);
    await page.evaluate(() => window.scrollTo(0, 60));
    const before = await bench(page), top = await page.evaluate(() => scrollY);
    await enter(page);
    assert.deepEqual(await page.locator('.rc-perform-views button').allTextContents(), ['Memory', 'My notes', 'Blueprint']);
    await btn(page, 'My notes').click();
    assert.equal(await page.locator('.rc-score [data-placed-type], .rc-score .rc-notation-svg').count() > 0, true);
    await page.locator('.rc-pad').tap();
    await page.locator('.rc-stop').tap();
    assert.match(await page.locator('.rc-perform-speech').textContent(), /Stopped/);
    await back(page);
    await page.waitForFunction(at => Math.abs(scrollY - at) < 3, top);
    assert.equal(await bench(page), before);
    await page.locator('.rc-undo-btn').click();
    assert.equal(await page.locator('.rc-placed-body').count(), 1);
    await page.keyboard.press('Control+Shift+z');
    assert.equal(await page.locator('.rc-placed-body').count(), 2);
    await page.context().close();
  },
  'one measure alone is practice': async () => {
    const page = await open(), music = await readMusic(page), { beats } = music;
    await enter(page);
    await tempo(page, 120);
    await btn(page, 'Measure 2').click();
    // Measure 2 begins with the end of a tied sound. Alone, it starts with a press.
    const alone = { ...music, sounds: music.sounds.filter(sound => sound.until > beats).map(({ at, until }) => ({ at: Math.max(0, at - beats), until: until - beats })) };
    for (let round = 0; round < 2; round++) {
      await perform(page, alone, tapped(alone), { bpm: 120, ...(round ? { start: 'Try again' } : {}) });
      assert.match(await results(page), /You played measure 2!.*Whole takes earn materials/);
      assert.equal(await page.locator('.rc-earned-material').count(), 0);
    }
    await btn(page, 'Whole piece').first().click();
    assert.equal(await page.locator('.rc-pad:visible').count(), 1);
    await back(page);
    assert.equal(await waiting(page), 0);
    await page.context().close();
  },
  'count-in, metronome, restart, and hearing the take': async () => {
    const page = await open(), music = await readMusic(page), beat = 60 / 80;
    await enter(page);
    await btn(page, 'Tap + Hold').click();
    // With the metronome off only the count-in sounds, and the ruler leaves the beat to the student.
    await btn(page, 'Metronome').click();
    await page.keyboard.press('Space');
    await page.waitForFunction(() => window.take);
    assert.equal(await page.evaluate(() => window.sounds.length), music.countIn);
    await page.locator('.rc-count-beat.is-lit').waitFor();
    await btn(page, 'Restart').click();
    await page.locator('.rc-count-beat.is-lit').waitFor();
    assert.equal(await page.evaluate(() => window.sounds.length), 2 * music.countIn, 'a restart counts in again');
    await btn(page, 'Stop').click();
    await btn(page, 'Metronome').click();
    const played = held(music).map(([down, up], i) => i === 1 ? [down + 0.2, up + 0.15] : [down, up]);
    await perform(page, music, played);
    const live = await page.evaluate(() => window.sounds.map(({ frequency, start, stop }) => ({ frequency, start, stop })));
    assert.equal(live.filter(s => s.frequency > 900).length, music.countIn + 2 * music.beats);
    assert.equal(live.length, music.countIn + 2 * music.beats + 2 * played.length);
    const attacks = live.filter(s => s.frequency < 200);
    assert.equal(attacks.length, played.length);
    attacks.forEach(({ start, stop }, i) => {
      assert.ok(Math.abs(start - live[0].start - (music.countIn + played[i][0]) * beat) < 0.06);
      assert.ok(Math.abs(stop - start - 0.09) < 0.001);
    });
    // Listening back: every press where it fell, and nothing pulled onto the beat.
    await page.evaluate(() => { window.sounds = []; });
    await btn(page, 'Hear you, your last take').click();
    await page.waitForFunction(count => window.sounds.length >= count, 2 * music.beats + 2 * played.length, { timeout: 2000 }).catch(async () => { throw Error(JSON.stringify(await page.evaluate(() => [window.sounds.map(s => [s.frequency, s.start]), document.querySelector('.rc-perform-tools').innerText]))); });
    const heard = await page.evaluate(() => {
      const tones = window.sounds.filter(sound => sound.frequency < 200), clicks = window.sounds.filter(sound => sound.frequency > 900);
      return { first: clicks[0].start, tones: tones.map(tone => [tone.start, tone.stop]) };
    });
    assert.equal(heard.tones.length, played.length);
    // The browser delivers a press a few milliseconds after it is asked to.
    heard.tones.forEach(([from, until], i) => {
      assert.ok(Math.abs(from - heard.first - played[i][0] * beat) < 0.06, `press ${i} at ${from - heard.first}, played ${played[i][0] * beat}`);
      assert.ok(Math.abs(until - heard.first - played[i][1] * beat) < 0.06, `release ${i}`);
    });
    await btn(page, 'Stop You').click();
    await page.evaluate(() => { window.sounds = []; });
    await btn(page, 'Hear both, the target and then you').click();
    await page.waitForFunction(count => window.sounds.filter(sound => sound.frequency < 200).length >= count, music.sounds.length + played.length);
    const both = await page.evaluate(() => window.sounds.filter(sound => sound.frequency < 200).map(tone => tone.start));
    assert.ok(both[music.sounds.length] - both[0] > 2 * music.beats * beat, 'the target ends before the take begins');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.rc-hear.is-playing').count(), 0);
    await page.context().close();
  },
  'nothing waiting is thrown away without asking': async () => {
    const page = await open({ preset: 'uno-1', seed: 7 }), music = await readMusic(page);
    await enter(page);
    await perform(page, music, tapped(music));
    await back(page);
    const count = await waiting(page), shape = await page.locator('.rc-blueprint-host').innerHTML();
    await page.locator('.rc-next-btn').click();
    const dialog = page.getByRole('dialog');
    assert.match(await dialog.innerText(), new RegExp(`${count} materials are waiting for you[^]*press Submit to collect`));
    await dialog.getByRole('button', { name: 'Keep building' }).click();
    assert.equal(await page.locator('.rc-blueprint-host').innerHTML(), shape);
    assert.equal(await waiting(page), count);
    let asked = false;
    page.on('dialog', box => { asked = box.type() === 'beforeunload'; void box.accept(); });
    await page.locator('.rc-next-btn').click();
    await dialog.getByRole('button', { name: 'Leave them and start fresh' }).click();
    assert.notEqual(await page.locator('.rc-blueprint-host').innerHTML(), shape);
    assert.equal(await waiting(page), 0);
    await page.reload();
    assert.equal(asked, false, 'with nothing waiting, leaving is quiet');
    await page.context().close();
  },
  'a melody is tapped without its pitches': async () => {
    const plain = await open({ melody: true, preset: 'uno-1', seed: 777 }), tune = await target(plain);
    // The rhythm of the melody, from where its blocks stand.
    const beats = tune[0].bar / 4, sounds = tune.filter(item => item.kind === 'note').map(item => ({ at: item.measure * beats + item.start / 4 }));
    await enter(plain);
    assert.deepEqual(await plain.locator('.rc-perform-views button').allTextContents(), ['Memory', 'Rhythm', 'Blueprint']);
    await btn(plain, 'Rhythm').click();
    assert.equal(await plain.locator('.rc-score [data-bp-y]').count(), 0);
    await btn(plain, 'Memory').click();
    // Clef, key, meter and the given first pitch.
    assert.equal(await plain.locator('.rc-score .rc-staff-start').count(), 1);
    assert.equal(await plain.locator('.rc-score [data-event-id]').count(), 0);
    await perform(plain, { sounds, countIn: Math.ceil(4 / beats) * beats }, sounds.map(({ at }) => [at, at + 0.1]));
    assert.match(await results(plain), /You can play it!/);
    await btn(plain, 'Write it').click();
    for (const item of tune) await place(plain, item);
    await submit(plain);
    assert.match(await says(plain), /from performing/);
    await plain.context().close();
  },
  'every state fits its screen': async () => {
    const check = async ({ id, viewport, hasTouch }, theme) => {
      const page = await open({ ...viewport, touch: hasTouch, theme, melody: id === 'classroom' }), box = selector => page.locator(selector).boundingBox();
      await enter(page);
      const fits = async state => {
        const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert.ok(wide <= 0, `${id} ${state}: ${wide}px too wide`);
        const small = await page.evaluate(() => [...document.querySelectorAll('.rc-perform button')].filter(node => node.offsetParent && !node.closest('dialog'))
          .map(node => [node.textContent, node.getBoundingClientRect()]).filter(([, r]) => r.height < 43.5 || r.width < 40).map(([text]) => text));
        assert.deepEqual(small, [], `${id} ${state}: small targets`);
        await reviewScreenshot(page, { path: `${output}/${id}-${theme}-${state}.png`, fullPage: true });
      };
      await fits('ready');
      const pad = await box('.rc-pad');
      if (viewport.height >= 600) assert.ok(pad.y + 60 <= viewport.height, `${id}: the pad starts on the first screen`);
      if (hasTouch) await page.locator('.rc-pad').tap(); else await page.locator('.rc-pad').click();
      await page.locator('.rc-count-beat.is-lit').waitFor();
      const playing = await box('.rc-pad'), scrolled = await page.evaluate(() => scrollY);
      if (viewport.height >= 600) assert.ok(playing.y + playing.height <= viewport.height + 1 && playing.y >= 0, `${id}: the whole pad is in view while playing (${playing.y} + ${playing.height}, scrolled ${scrolled})`);
      await fits('playing');
      await page.locator('.rc-stop').click();
      await page.context().close();
    };
    await Promise.all(primaryViewports.map(profile => check(profile, profile.id === 'fold8-cover' || profile.id === 'classroom' ? 'under' : 'sunny')));
    for (let i = 0; i < secondaryViewports.length; i += 4) await Promise.all(secondaryViewports.slice(i, i + 4).map(profile => check(profile, 'sunny')));
  },
};

// Takes are played in real time. A few at once keep the check short without crowding the clock.
const only = process.argv[2], queue = Object.entries(scenarios).filter(([name]) => !only || name.includes(only));
try {
  await Promise.all(Array.from({ length: 3 }, async () => {
    for (let next; (next = queue.shift());) {
      const [name, run] = next;
      try { await run(); } catch (error) { queue.length = 0; error.message = `${name}: ${error.message}`; throw error; }
    }
  }));
  assert.deepEqual(errors, []);
  console.log(`${engine}: Rhythm Craft Perform before and after building, hidden rhythms, saved materials, practice measures, playback of a take and ${primaryViewports.length + secondaryViewports.length} viewports passed.`);
} catch (error) {
  await captureFailure({ contexts: () => [...browsers].flatMap(browser => browser.contexts()) }, error);
  throw error;
} finally {
  await Promise.all([...browsers].map(browser => browser.close()));
  await host.close();
}
