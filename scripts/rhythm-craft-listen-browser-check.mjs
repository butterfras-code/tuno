import assert from 'node:assert/strict';
import { middle, place, point, target, trumpet } from './rhythm-craft-melody-driver.mjs';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { captureFailure } from './verification-screenshots.mjs';
import { primaryViewports } from './viewport-profiles.mjs';

// Rhythm Craft's optional Listen First setting. The same seed makes the same puzzle, so an ordinary page gives the
// answer key, and a second page plays that puzzle by ear and shows what each layer hides, keeps and pays.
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
  assert.equal(await plain.locator('.rc-found').count(), 0);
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

  // Melody, one layer at a time. Nothing hidden is in the page, and the student's work never moves.
  const layers = async () => {
    const page = await open();
    await page.waitForFunction(() => window.tones.filter(f => f < 2000).length > 0);
    let seen = await panel(page);
    assert.equal(seen.blocks, 0);
    assert.doesNotMatch(seen.words, /[A-G][♯♭]?\d\b|half note|quarter note|eighth|\brest/i);
    assert.equal(await page.locator('.rc-labels-btn:visible, .rc-key-trigger:visible').count(), 0);
    assert.equal(await page.locator('.rc-melody-staff .rc-staff-start').count(), 1, 'the dashed first pitch stays');
    const staffTop = async () => Math.round((await page.locator('.rc-workspace-track').boundingBox()).y), top = await staffTop();
    // Two notes right, a third with the right rhythm and a wrong pitch.
    const wrong = { ...notes[2], step: notes[2].step < 3 ? notes[2].step + 1 : notes[2].step - 1 };
    for (const item of [notes[0], notes[1], wrong]) await place(page, item);
    const built = await page.locator('.rc-placed-body').evaluateAll(all => all.map(b => b.getAttribute('aria-label')));
    // Submit on an unfinished build judges nothing and pays nothing.
    await submit(page);
    assert.match(await says(page), /still in the palette/);
    assert.equal(await page.locator('.is-mismatch, .rc-found').count(), 0);
    assert.equal(await bank(page), 0);
    assert.match(await reveal(page).textContent(), /Reveal rhythm/);
    await reveal(page).dblclick();
    assert.match(await says(page), /^You found 3 rhythms and 1 pitch by ear!/, 'a double click opens one layer');
    // Three rhythms, one pitch that was not given, and the ordinary reward for the two pieces that match.
    await banked(page, 3 + 1 + 2);
    assert.equal(await page.locator('.rc-found').count(), 3);
    assert.equal(await page.locator('.rc-found-spark').count(), 1, 'only the pitch that was found gets a spark');
    seen = await panel(page);
    assert.equal(seen.blocks > 0, true);
    assert.equal(await geometry(page), tuneShape, 'the same puzzle');
    assert.doesNotMatch(seen.words, /[A-G][♯♭]?\d\b|higher|lower|written/i);
    assert.equal(seen.pitched, 0);
    assert.equal(await staffTop(), top);
    assert.deepEqual(await page.locator('.rc-placed-body').evaluateAll(all => all.map(b => b.getAttribute('aria-label'))), built);
    // Undo and redo what is already secured, then open the melody. Only new pitches pay.
    await page.locator('.rc-undo-btn').click();
    await place(page, notes[2]);
    await openLayer(page);
    assert.match(await says(page), /^You found 1 pitch by ear!/);
    await banked(page, 6 + 1 + 1);
    assert.equal(await reveal(page).count(), 0);
    assert.equal(await staffTop(), top);
    assert.equal(await page.locator('.rc-labels-btn').getAttribute('aria-pressed'), 'false');
    for (const item of tune.filter(item => !notes.slice(0, 3).includes(item))) await place(page, item);
    await submit(page);
    await page.getByText(/Blueprint matched!/).first().waitFor();
    await banked(page, tune.length + 3 + 2);
    await submit(page);
    await page.waitForTimeout(150);
    assert.equal(await bank(page), tune.length + 5, 'a second Submit pays nothing');
    // The next puzzle starts rolled up again. Asking for help before trying costs nothing and says nothing about it.
    await page.getByRole('button', { name: 'Next puzzle' }).click();
    assert.match(await reveal(page).textContent(), /Reveal rhythm/);
    await openLayer(page);
    assert.equal(await says(page), 'Here’s the rhythm. The melody is still yours to find.');
    await openLayer(page);
    assert.equal(await says(page), 'Here’s the melody. Tap a block to hear it.');
    assert.equal(await bank(page), tune.length + 5);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  };

  // All by ear, after a wrong guess and plenty of listening. The finished match opens the blueprint itself.
  const byEar = async () => {
    const ear = await open(), last = notes.at(-1), slip = { ...last, step: last.step < 3 ? last.step + 1 : last.step - 1 };
    for (const item of tune) await place(ear, item === last ? slip : item);
    await submit(ear);
    assert.match(await says(ear), /^The rhythm fits! Now listen for the pitches in Measure \d\./);
    assert.equal(await ear.locator('.is-mismatch').count(), 0);
    assert.equal(await bank(ear), 0);
    for (let i = 0; i < 6; i++) await ear.getByRole('button', { name: /^(Play|Stop) blueprint$/ }).click();
    await ear.locator('.rc-placed-body').nth(tune.indexOf(last)).focus();
    await ear.keyboard.press(slip.step > last.step ? 'ArrowDown' : 'ArrowUp');
    await submit(ear);
    await ear.locator('.rc-stage[data-listen="full"]').waitFor();
    assert.match(await says(ear), /by ear/);
    await banked(ear, tune.length + tune.length + notes.length - 1);
    assert.deepEqual(ear.errors, []);
    await ear.context().close();
  };

  // Rhythm only: one layer, worth twice.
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
    await tapIn(drum, beats[0]);
    await tapIn(drum, beats[1]);
    await reveal(drum).focus();
    await drum.keyboard.press('Enter');
    assert.match(await says(drum), /^You found 2 rhythms by ear! Here’s the blueprint\./);
    assert.equal(await drum.evaluate(() => document.activeElement?.getAttribute('aria-label')?.includes('blueprint')), true, 'focus moves to Target');
    await banked(drum, 4);
    assert.equal(await reveal(drum).count(), 0);
    for (const item of beats.slice(2)) await tapIn(drum, item);
    await submit(drum);
    await banked(drum, beats.length + 2);
    // The materials are real ones: the first house upgrade can be paid for with them.
    assert.equal(await drum.evaluate(() => JSON.parse(localStorage.getItem('tuno:rhythm-craft:materials')).structure > 0), true);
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

  // With motion on, the reveal is brief and never in the way.
  const motion = async () => {
    const moving = await open({ motion: 'no-preference' });
    await place(moving, notes[0]);
    await openLayer(moving);
    assert.equal(await moving.locator('.rc-blueprint-host.is-unrolling').count(), 1);
    await place(moving, notes[1]);
    assert.equal(await moving.locator('.rc-placed').count(), 2, 'the student can build while the gold is still showing');
    await moving.waitForFunction(() => !document.querySelector('.rc-found, .is-unrolling'), undefined, { timeout: 3000 });
    await moving.context().close();
  };

  const fits = async ({ id: name, viewport: { width, height }, hasTouch: touch }) => {
    const sized = await open({ width, height, touch });
    const wide = await sized.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(wide <= 0, `${name}: no sideways page scroll (${wide}px)`);
    for (const stage of ['sound', 'rhythm', 'full']) {
      assert.equal(await sized.locator('.rc-stage').getAttribute('data-listen'), stage);
      const staff = await sized.locator('.rc-workspace-track').boundingBox();
      assert.ok(staff.y >= 0 && staff.y + staff.height <= height, `${name}, ${stage}: the staff is in view without scrolling`);
      if (stage === 'full') break;
      const button = await reveal(sized).boundingBox(), at = await middle(reveal(sized));
      assert.ok(button.x >= 0 && button.x + button.width <= width, `${name}, ${stage}: the label is in view`);
      if (touch) assert.ok(button.height >= 44, `${name}, ${stage}: a finger-sized label (${button.height}px)`);
      assert.equal(await sized.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.className, at), 'rc-reveal');
      await openLayer(sized);
    }
    assert.deepEqual(sized.errors, []);
    await sized.context().close();
  };

  // In groups, so a slow machine is not asked to draw everything at once.
  await Promise.all([setting(), layers(), byEar()]);
  await Promise.all([rhythmOnly(), motion()]);
  await Promise.all(primaryViewports.map(fits));
  console.log(`${engine}: Rhythm Craft Listen First setting, layers, hidden answers, rewards at each layer, by-ear completion, rhythm-only play and ${primaryViewports.length} viewports passed.`);
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally {
  await browser.close();
  await host.close();
}
