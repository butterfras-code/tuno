import assert from 'node:assert/strict';
import { middle, place, point, target, trumpet } from './rhythm-craft-melody-driver.mjs';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { captureFailure } from './verification-screenshots.mjs';
import { primaryViewports } from './viewport-profiles.mjs';

// Rhythm Craft's optional Listen First setting. The same seed makes the same puzzle, so an ordinary page gives the
// answer key, and a second page plays that puzzle by ear and shows what is hidden, what each Submit pays, and what the staff and the report say about it.
const engine = process.env.TUNO_BROWSER || 'chromium';
const browser = await ({ chromium, firefox })[engine].launch();
const host = await hostBuild();
const url = new URL('/rhythm/?game=rhythm-craft&theme=sunny', host.url).href;

async function open({ width = 1366, height = 650, touch = false, melodic = true, listen = true, preset = 'uno-1', motion = 'reduce', enter = true } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, reducedMotion: motion });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.errors = [];
  page.on('pageerror', error => page.errors.push(String(error)));
  await page.addInitScript(([range, melodicOn, listenOn, presetId]) => {
    let seed = 777;
    Math.random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    window.tones = [];
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (when) { window.tones.push(this.frequency.value); return start.call(this, when); };
    if (localStorage.getItem('tuno:rhythm-craft:entry')) return;
    localStorage.setItem('tuno:rhythm-craft:entry', JSON.stringify({ presetId, buildGoal: 'house', walkthroughDismissed: true }));
    localStorage.setItem('tunotes:class-personal-range', JSON.stringify(range));
    if (melodicOn) localStorage.setItem('tuno:rhythm-craft:melody', JSON.stringify({ enabled: true }));
    if (listenOn) localStorage.setItem('tuno:rhythm-craft:listen', JSON.stringify({ enabled: true }));
  }, [trumpet, melodic, listen, preset]);
  await page.goto(url);
  if (melodic) await page.waitForSelector('.rc-melody-change:not([disabled])');
  if (enter) {
    await page.locator('.rc-start-btn').click();
    await page.waitForSelector(melodic ? '.rc-melody-staff' : '.rc-notation-svg');
  }
  return page;
}
const reveal = page => page.locator('.rc-reveal');
/** One press opens one layer, so a check that opens two has to pause as a person would. */
const openLayer = async page => { await page.waitForTimeout(720); await reveal(page).click(); };
const submit = page => page.locator('.rc-submit-btn').click();
const says = page => page.locator('.rc-foreman-speech').textContent();
const bank = page => page.evaluate(() => {
  const saved = JSON.parse(localStorage.getItem('tuno:rhythm-craft:materials') ?? '{}');
  return ['structure', 'detail', 'connectors', 'decor'].reduce((sum, id) => sum + (saved[id] ?? 0), 0);
});
/** Materials are saved a moment after they are earned. */
async function banked(page, amount) {
  for (let tries = 0; tries < 20 && await bank(page) !== amount; tries++) await page.waitForTimeout(50);
  assert.equal(await bank(page), amount);
}
const stageOf = page => page.locator('.rc-stage').getAttribute('data-listen');
const report = page => page.evaluate(() => document.querySelector('.rc-report').innerText.replace(/\s+/g, ' ').trim());
const label = (page, index) => page.locator('.rc-placed-body').nth(index).getAttribute('aria-label');
/** The lasting gold on each of the student's pieces, in order. */
const gold = page => page.evaluate(() => [...document.querySelectorAll('.rc-placed')].map(card => ['bar', 'gem'].flatMap(kind => {
  const mark = card.querySelector(`.rc-right .rc-right-${kind}`);
  return !mark ? [] : kind === 'bar' ? ['bar'] : [mark.classList.contains('is-given') ? 'given' : 'pitch'];
}).join(' ')));
const geometry = page => page.evaluate(() => [...document.querySelectorAll('[data-bp-kind]')]
  .map(g => [g.dataset.bpKind, g.dataset.bpMeasure, g.dataset.bpX, g.dataset.bpW].join()).join(';'));
/** What is drawn in the panel, and every word on it that a student or a screen reader can read. */
const panel = page => page.evaluate(() => {
  const host = document.querySelector('.rc-blueprint-section');
  return { blocks: host.querySelectorAll('[data-bp-kind], [data-bp-id]').length, pitched: host.querySelectorAll('[data-bp-y]').length, words: [...host.querySelectorAll('*')]
    .flatMap(e => [e.getAttribute('aria-label'), e.getAttribute('title'), ...[...e.childNodes].filter(n => n.nodeType === 3).map(n => n.data)]).filter(Boolean).join(' | ') };
});
/** Rhythm-only pieces go where they are tapped. */
async function tapIn(page, item) {
  const piece = page.locator(`[data-piece-key="${item.kind}:${item.type}"]`);
  if (await piece.getAttribute('aria-pressed') !== 'true') await piece.click();
  const at = await point(page, { ...item, step: 4 });
  await page.mouse.click(at.x, at.y);
}

try {
  // The answer keys, from ordinary play. Listen First is off, and nothing of it is on screen.
  const plain = await open({ listen: false });
  assert.equal(await plain.locator('.rc-roll, .rc-blank-sheet, .rc-compare-btn:visible, [data-listen]').count(), 0);
  assert.equal(await plain.evaluate(() => localStorage.getItem('tuno:rhythm-craft:listen')), null);
  const tune = await target(plain), tuneShape = await geometry(plain), notes = tune.filter(item => item.kind === 'note');
  for (const item of tune) await place(plain, item);
  await submit(plain);
  await plain.getByText(/Blueprint matched!/).first().waitFor();
  await banked(plain, tune.length);
  assert.equal(await plain.locator('.rc-found, .rc-right, .is-right, .rc-report:visible').count(), 0);
  await plain.context().close();

  // The setting is off, a press turns it on, and it is still on after a reload.
  const setting = async () => {
    const setup = await open({ listen: false, melodic: false, enter: false }), toggle = setup.getByRole('button', { name: 'Listen First' });
    assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
    await toggle.click();
    assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
    await setup.getByText('Build by ear first. Reveal clues whenever you need them.').waitFor();
    await setup.reload();
    assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
    await toggle.click();
    await setup.locator('.rc-start-btn').click();
    assert.equal(await setup.locator('.rc-roll').count(), 0);
    await setup.context().close();
  };

  // Several Submits on one melody of four notes and a rest. Each pays only what is new, and says and shows what was right.
  const submits = async () => {
    const page = await open();
    await page.waitForFunction(() => window.tones.filter(f => f < 2000).length > 0);
    let seen = await panel(page);
    assert.equal(seen.blocks, 0);
    assert.doesNotMatch(seen.words, /[A-G][♯♭]?\d\b|half note|quarter note|eighth|\brest/i);
    assert.match(seen.words, /Earn extra by ear/);
    assert.equal(await page.locator('.rc-labels-btn:visible, .rc-roll-up:visible').count(), 0);
    await page.locator('.rc-key-trigger').click();
    assert.match(await page.getByRole('dialog').innerText(), /Gold marks[^]*Diamond[^]*The pitch is right/);
    assert.equal(await page.getByRole('dialog').locator('svg').count(), 0, 'the key shows only the gold until something is open');
    await page.keyboard.press('Escape');
    assert.match(await report(page), /^Submit anytime\. Gold means right: rhythm pitch/);
    await submit(page);
    assert.equal(await says(page), 'Place what you hear, then Submit.');
    assert.equal(await bank(page), 0);
    const staffTop = async () => Math.round((await page.locator('.rc-workspace-track').boundingBox()).y), top = await staffTop();

    // An unfinished build: two notes right, a third with the right rhythm and a wrong pitch.
    const slip = notes[2].step < 3 ? 1 : -1, [away, back] = slip > 0 ? ['ArrowUp', 'ArrowDown'] : ['ArrowDown', 'ArrowUp'];
    for (const item of [notes[0], notes[1], { ...notes[2], step: notes[2].step + slip }]) await place(page, item);
    assert.deepEqual(await gold(page), ['', '', ''], 'nothing is judged before Submit');
    await submit(page);
    assert.equal(await says(page), 'You found 3 rhythms and 1 pitch by ear!');
    assert.match(await report(page), /^You got right 3 rhythms 1 pitch You earned \+\d.* 4 extra by ear Try next .*Measure \d\. Need help\? Reveal the rhythm\. You keep it all\./);
    // Three rhythms, one pitch that was not given, and the ordinary reward for the two pieces that match.
    await banked(page, 3 + 1 + 2);
    const partial = ['bar given', 'bar pitch', 'bar'];
    assert.deepEqual(await gold(page), partial);
    assert.equal(await page.locator('.rc-melody-staff .is-right').count(), 2);
    assert.equal(await page.locator('.is-mismatch').count(), 0);
    assert.match(await label(page, 1), /, rhythm is right, pitch is right/);
    assert.doesNotMatch(await label(page, 2), /pitch is/);
    assert.equal(await stageOf(page), 'sound', 'Submit opens nothing');
    assert.equal((await panel(page)).blocks, 0);

    // The same work again pays nothing and still says what is right.
    await submit(page);
    assert.equal(await says(page), 'You have 3 rhythms and 1 pitch right.');
    const steady = await report(page);
    assert.match(steady, /Earned so far 6 materials/);
    assert.equal(await page.locator('.rc-found').count(), 0);
    // Selecting and listening leave the report and the gold alone.
    await page.locator('.rc-placed-body').nth(2).focus();
    await page.locator('.rc-compare-btn').click();
    await page.getByRole('button', { name: /^(Play|Stop) blueprint$/ }).click();
    assert.equal(await report(page), steady);
    assert.deepEqual(await gold(page), partial);

    // One pitch corrected. It is not confirmed until Submit, and then it pays once.
    await page.locator('.rc-placed-body').nth(2).focus();
    await page.keyboard.press(back);
    assert.deepEqual(await gold(page), partial);
    await submit(page);
    assert.equal(await says(page), '1 more pitch by ear!');
    await banked(page, 6 + 1 + 1);
    const three = ['bar given', 'bar pitch', 'bar pitch'];
    assert.deepEqual(await gold(page), three);
    // Changing it clears only its pitch. Undo brings the gold back, and neither pays.
    await page.locator('.rc-placed-body').nth(2).focus();
    await page.keyboard.press(away);
    assert.deepEqual(await gold(page), partial);
    await submit(page);
    await page.locator('.rc-undo-btn').click();
    assert.deepEqual(await gold(page), three);
    await submit(page);
    await page.waitForTimeout(150);
    assert.equal(await bank(page), 8);

    // The rhythm opens. A double click opens one layer, nothing moves, and nothing that was earned is lost or paid again.
    const built = await page.locator('.rc-placed').count();
    await reveal(page).dblclick();
    assert.equal(await says(page), 'Here’s the rhythm. The melody is still yours to find.');
    assert.equal(await stageOf(page), 'rhythm');
    seen = await panel(page);
    assert.equal(await geometry(page), tuneShape, 'the same puzzle');
    assert.doesNotMatch(seen.words, /[A-G][♯♭]?\d\b|higher|lower|written/i);
    assert.equal(seen.pitched, 0);
    assert.equal(await staffTop(), top);
    assert.equal(await page.locator('.rc-placed').count(), built);
    assert.deepEqual(await gold(page), three);
    // A rhythm that was shown pays the ordinary reward only. Its pitch is still heard.
    await place(page, notes[3]);
    await submit(page);
    assert.equal(await says(page), '1 more pitch by ear!');
    assert.match(await report(page), /4 rhythms 3 pitches You earned \+2 .*1 extra by ear · 10 so far/);
    await banked(page, 8 + 1 + 1);
    // Rolling it back up hides it again for practice and restores no bonus.
    await page.locator('.rc-roll-up').click();
    assert.equal(await stageOf(page), 'sound');
    seen = await panel(page);
    assert.equal(seen.blocks, 0);
    assert.match(seen.words, /Practice by ear/);
    await place(page, tune.find(item => item.kind === 'rest'));
    await submit(page);
    await page.getByText(/Blueprint matched!/).first().waitFor();
    assert.equal(await stageOf(page), 'full', 'a match opens the rest as the proof');
    assert.match(await report(page), /You earned \+1 \S+ 11 so far/, 'and claims nothing extra for the rest, whose place was shown');
    await banked(page, tune.length + 3 + 3);
    await submit(page);
    await page.waitForTimeout(150);
    assert.equal(await bank(page), tune.length + 6, 'a second Submit pays nothing');

    // The next puzzle starts rolled up again. Asking for help before trying costs nothing and says nothing about it.
    await page.getByRole('button', { name: 'Next puzzle' }).click();
    assert.match(await reveal(page).textContent(), /Reveal rhythm/);
    assert.match(await report(page), /^Submit anytime/);
    await openLayer(page);
    assert.equal(await says(page), 'Here’s the rhythm. The melody is still yours to find.');
    await openLayer(page);
    assert.equal(await says(page), 'Here’s the melody. Tap a block to hear it.');
    assert.equal(await reveal(page).count(), 0);
    assert.equal(await page.locator('.rc-labels-btn').getAttribute('aria-pressed'), 'false');
    assert.equal(await bank(page), tune.length + 6);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  };

  // All by ear, in two Submits and after plenty of listening. The finished match opens the blueprint itself.
  const byEar = async () => {
    const ear = await open(), last = notes.at(-1), slip = { ...last, step: last.step < 3 ? last.step + 1 : last.step - 1 };
    const everything = tune.length + tune.length + notes.length - 1;
    for (const item of tune) await place(ear, item === last ? slip : item);
    await submit(ear);
    assert.match(await report(ear), /Listen to the pitches in Measure \d\./);
    await banked(ear, everything - 2);
    for (let i = 0; i < 6; i++) await ear.getByRole('button', { name: /^(Play|Stop) blueprint$/ }).click();
    await ear.locator('.rc-placed-body').nth(tune.indexOf(last)).focus();
    await ear.keyboard.press(slip.step > last.step ? 'ArrowDown' : 'ArrowUp');
    await submit(ear);
    await ear.locator('.rc-stage[data-listen="full"]').waitFor();
    assert.match(await says(ear), /by ear/);
    assert.match(await report(ear), /Play Yours, then press Next puzzle\./);
    await banked(ear, everything);
    assert.deepEqual(ear.errors, []);
    await ear.context().close();
  };

  // A right pitch with a wrong rhythm is a pitch found, and the staff shows only that.
  const pitchOnly = async () => {
    const page = await open(), long = notes.find((note, i) => i > 0 && note.type === 'half');
    await place(page, { ...long, type: 'quarter' });
    await submit(page);
    assert.equal(await says(page), 'You found 1 pitch by ear!');
    assert.deepEqual(await gold(page), ['pitch']);
    assert.match(await report(page), /1 pitch You earned \+1 .*Listen to the rhythm in Measure/);
    await banked(page, 1);
    await page.context().close();
  };

  // Rhythm only: one layer, worth twice, and bars without diamonds.
  const rhythmOnly = async () => {
    const key = await open({ melodic: false });
    await openLayer(key);
    const beats = await key.evaluate(() => {
      const [count, value] = document.querySelector('.rc-stage-meta').textContent.split(' ')[0].split('/').map(Number), bar = count * 16 / value;
      const names = { 16: 'whole', 8: 'half', 4: 'quarter', 2: 'eighth' };
      return [...document.querySelectorAll('[data-bp-kind]')].map(g => {
        const measure = +g.dataset.bpMeasure, from = (+g.dataset.bpX - 64 - measure * 436) / 420 * bar, start = Math.round(from);
        return { kind: g.dataset.bpKind, measure, bar, start, type: names[Math.round(from + +g.dataset.bpW / 420 * bar) - start] };
      });
    });
    await key.context().close();
    const drum = await open({ melodic: false });
    assert.equal((await panel(drum)).blocks, 0);
    assert.equal(await reveal(drum).textContent(), 'Reveal blueprint');
    assert.match(await report(drum), /^Submit anytime\. Gold means right: rhythm Target/);
    await tapIn(drum, beats[0]);
    await submit(drum);
    assert.equal(await says(drum), 'You found 1 rhythm by ear!');
    assert.deepEqual(await gold(drum), ['bar']);
    await banked(drum, 2);
    await tapIn(drum, beats[1]);
    await reveal(drum).focus();
    await drum.keyboard.press('Enter');
    assert.equal(await says(drum), '1 more rhythm by ear! Here’s the blueprint. Your pieces stay where you put them.');
    assert.deepEqual(await gold(drum), ['bar', 'bar'], 'opening a layer checks the work too');
    assert.equal(await drum.evaluate(() => document.activeElement?.getAttribute('aria-label')?.includes('blueprint')), true, 'focus moves to Target');
    await banked(drum, 4);
    assert.equal(await reveal(drum).count(), 0);
    for (const item of beats.slice(2)) await tapIn(drum, item);
    await submit(drum);
    await banked(drum, beats.length + 2);
    const before = await bank(drum), next = drum.getByRole('button', { name: 'Next puzzle' });
    await next.click();
    await next.click();
    await drum.waitForTimeout(150);
    assert.equal(await bank(drum), before, 'an empty staff earns nothing');
    assert.deepEqual(drum.errors, []);
    await drum.context().close();
    // Moving on keeps what was heard so far, and those materials build like any others.
    const mover = await open({ melodic: false });
    for (const item of beats.filter(item => item.kind === 'note').slice(0, 2)) await tapIn(mover, item);
    await mover.getByRole('button', { name: 'Next puzzle' }).click();
    assert.match(await says(mover), /^You found 2 rhythms by ear! Here’s a new one\./);
    await banked(mover, 4);
    await mover.getByRole('button', { name: /^Build / }).click();
    await mover.waitForFunction(() => JSON.parse(localStorage.getItem('tuno:rhythm-craft:materials')).levels.house === 1);
    assert.equal(await bank(mover), 0);
    await mover.context().close();
  };

  // With motion on, the celebration is brief and never in the way. What it said stays.
  const motion = async () => {
    const moving = await open({ motion: 'no-preference' });
    await place(moving, notes[0]);
    await submit(moving);
    assert.equal(await moving.locator('.rc-found').count(), 1);
    const said = await report(moving);
    await moving.waitForFunction(() => !document.querySelector('.rc-found'), undefined, { timeout: 3000 });
    assert.deepEqual(await gold(moving), ['bar given']);
    assert.equal(await report(moving), said);
    await openLayer(moving);
    assert.equal(await moving.locator('.rc-blueprint-host.is-unrolling').count(), 1);
    await place(moving, notes[1]);
    assert.equal(await moving.locator('.rc-placed').count(), 2, 'the student can build while it unrolls');
    // While a note is held, gold never says whether it has reached the right place.
    const at = await point(moving, notes[1]);
    await submit(moving);
    assert.deepEqual(await gold(moving), ['bar given', 'bar pitch']);
    await moving.mouse.move(at.x, at.y);
    await moving.mouse.down();
    await moving.mouse.move(at.x, at.y + 3 * at.step, { steps: 6 });
    assert.equal(await moving.locator('.rc-melody-staff.is-preview .is-right').count(), 1);
    await moving.mouse.up();
    assert.deepEqual(await gold(moving), ['bar given', 'bar'], 'the rhythm keeps its gold');
    await moving.context().close();
  };

  const fits = async ({ id: name, viewport: { width, height }, hasTouch: touch }) => {
    const sized = await open({ width, height, touch });
    const sideways = async when => {
      const wide = await sized.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(wide <= 0, `${name}, ${when}: no sideways page scroll (${wide}px)`);
    };
    await sideways('at first');
    await place(sized, notes[0]);
    await submit(sized);
    await sideways('after Submit');
    const staffBox = await sized.locator('.rc-workspace-track').boundingBox(), words = await sized.locator('.rc-report').boundingBox();
    assert.ok(words.y >= staffBox.y + staffBox.height, `${name}: the report is under the staff`);
    assert.ok(words.y + words.height <= height, `${name}: the report is in view`);
    const send = await sized.locator('.rc-submit-btn').boundingBox(), piece = await sized.locator('[data-piece-key]').first().boundingBox();
    assert.ok(send.y + send.height <= height, `${name}: Submit is in view`);
    assert.ok(piece.y + 44 <= height, `${name}: the palette can be reached`);
    if (touch) assert.ok((await sized.locator('.rc-compare-btn').boundingBox()).height >= 44, `${name}: a finger-sized comparison`);
    for (const stage of ['sound', 'rhythm', 'full']) {
      assert.equal(await stageOf(sized), stage);
      const staff = await sized.locator('.rc-workspace-track').boundingBox();
      assert.ok(staff.y >= 0 && staff.y + staff.height <= height, `${name}, ${stage}: the staff is in view without scrolling`);
      if (stage === 'full') break;
      const label = await reveal(sized).boundingBox(), at = await middle(reveal(sized));
      assert.ok(label.x >= 0 && label.x + label.width <= width, `${name}, ${stage}: the label is in view`);
      if (touch) assert.ok(label.height >= 44, `${name}, ${stage}: a finger-sized label (${label.height}px)`);
      assert.equal(await sized.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.className, at), 'rc-reveal');
      await openLayer(sized);
    }
    assert.deepEqual(sized.errors, []);
    await sized.context().close();
  };

  // In groups, so a slow machine is not asked to draw everything at once.
  await Promise.all([setting(), submits(), byEar()]);
  await Promise.all([rhythmOnly(), motion(), pitchOnly()]);
  await Promise.all(primaryViewports.map(fits));
  console.log(`${engine}: Rhythm Craft Listen First setting, hidden answers, credit and lasting gold on every Submit, rolling back up, by-ear completion, rhythm-only play and ${primaryViewports.length} viewports passed.`);
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally {
  await browser.close();
  await host.close();
}
