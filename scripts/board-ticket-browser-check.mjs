// Entry Ticket: setup, a turn at the door, every size and shape, full screen, saving and leaving. Run on a build:
//   node scripts/board-ticket-browser-check.mjs [scenario ...]
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { verifySurface } from './board-geometry.mjs';
import { isTrayAction, pressInTray, pressTool } from './board-press.mjs';
import { buddyInk } from './buddy-ink.mjs';
import { hostBuild } from './test-host.mjs';
import { shard } from './shard.mjs';
import { chromium, firefox } from './test-browsers.mjs';
import { primaryViewports, secondaryViewports } from './viewport-profiles.mjs';
import { reviewScreenshot } from './verification-screenshots.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium', out = process.env.BOARD_CAPTURE || `dist/validation/board-ticket-${engine}`;
await mkdir(out, { recursive: true });
const community = JSON.parse(await readFile('dist/release.json', 'utf8')).edition === 'community';
const host = await hostBuild(), only = process.argv.slice(2), scenarios = [];
const { parts, mine } = shard();
const scenario = (id, run, options = {}) => { if ((!only.length || only.includes(id)) && mine()) scenarios.push([id, run, options]); };
const approved = {
  flute: 'B♭4–B♭5', oboe: 'B♭4–B♭5', bassoon: 'B♭2–B♭3', 'clarinet-bb': 'C4–C5', 'alto-sax': 'G4–G5', 'tenor-sax': 'C4–C5',
  'trumpet-bb': 'C4–C5', 'horn-f': 'F3–F4', trombone: 'B♭2–B♭3', euphonium: 'B♭2–B♭3', tuba: 'B♭1–B♭2', keyboards: 'B♭3–B♭4',
};

async function perform(browser, [id, run, { theme = 'sunny', clock = false, who, ...options }]) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce', hasTouch: true, acceptDownloads: true, ...options });
  const page = await context.newPage(), errors = [];
  page.setDefaultTimeout(9000);
  page.on('pageerror', error => errors.push(error.message));
  if (who) await page.addInitScript(who => localStorage.setItem('tuno.buddy.v1', who), who);
  if (clock) await page.clock.install({ time: new Date(2026, 8, 8, 10, 0, 0) });
  const make = (ticket = page.locator('[data-kind=ticket]')) => {
    const button = name => ticket.getByRole('button', { name, exact: true });
    return {
      ticket, button, card: ticket.locator('.ticket-card:not(.ticket-pass)'), pass: ticket.locator('.ticket-pass'), said: ticket.locator('.ticket-said'),
      press: name => button(name).click(),
      control: async name => { await ticket.hover({ position: { x: 40, y: 12 } }); await button(name).click(); },
      async setUp(group = 'Whole band') { await button(group).click(); await button('Set the range').click(); await button('Match the others').click(); await button('Good to go').click(); await button('Start here').click(); },
      // Chromatic Tug, in its window over the board.
      tug: page.locator('.ticket-notes-window'),
      async notes({ size, key, start } = {}, open = 'Change notes') {
        await button(open).click(); await this.tug.waitFor();
        if (start) await this.tug.getByLabel('Starting pitch', { exact: true }).selectOption({ label: start });
        if (key) { await this.tug.getByRole('button', { name: 'Major key', exact: true }).click(); await this.tug.locator('.tug-keys').getByRole('button', { name: key + ' major', exact: true }).click(); }
        if (size) { const field = this.tug.getByLabel('Range size'); await field.fill(String(size)); await field.press('Enter'); }
      },
      async apply() { await this.tug.getByRole('button', { name: 'Apply', exact: true }).click(); await this.tug.waitFor({ state: 'detached' }); },
      play: part => ticket.locator(`.ticket-player[data-part=${part}]`).click(),
      note: () => ticket.locator('.ticket-staff .staff').getAttribute('aria-label'),
      // The page never says the answer, so work it out from where the note is printed and the key signature.
      answer: () => ticket.locator('.ticket-staff .staff').evaluate(staff => {
        const label = staff.getAttribute('aria-label'), names = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
        const bottom = { treble: 2, bass: 4, alto: 3, tenor: 1, 'treble-8': 2 }[label.split(' ')[0]];
        const y = Number(/translate\([\d.]+ (-?[\d.]+)/.exec(staff.querySelector('.notehead').getAttribute('transform'))[1]);
        const letter = names[(bottom + (140 - y) / 10 + 70) % 7], key = /, ([A-G])( flat| sharp)? major/.exec(label);
        const fifths = 'FCGDAEB'.indexOf(key[1]) - 1 + (key[2] === ' flat' ? -7 : key[2] === ' sharp' ? 7 : 0);
        const flat = fifths < 0 && 'BEADGCF'.indexOf(letter) < -fifths, sharp = fifths > 0 && 'FCGDAEB'.indexOf(letter) < fifths;
        return { letter, accidental: flat ? -1 : sharp ? 1 : 0 };
      }),
      key: ({ letter, accidental }) => ticket.locator(`.answer[data-letter=${letter}][data-accidental="${accidental}"]:visible`).first(),
      async right() { await this.key(await this.answer()).click(); },
      // Every other guess has a sharp or flat, so the sizes below see the widest names.
      async wrong(accidental = 1) {
        const { letter } = await this.answer();
        await ticket.locator(`.answer:not([data-letter=${letter}])[data-accidental="${accidental}"]:visible`).first().click();
      },
      /** What the board shows about each answer. It must be the same whatever the key is. */
      board: () => ticket.locator('.answers').evaluate(grid => {
        const box = grid.getBoundingClientRect(), all = [...grid.querySelectorAll('.answer')];
        return all.map(b => {
          const r = b.getBoundingClientRect(), style = getComputedStyle(b), bone = getComputedStyle(b.querySelector('path'));
          return {
            name: b.dataset.letter + b.dataset.accidental, label: b.ariaLabel, text: b.textContent, classes: b.className, title: b.title,
            disabled: b.disabled, ariaDisabled: b.ariaDisabled, tab: b.tabIndex, keys: b.getAttribute('aria-keyshortcuts'),
            place: [r.left - box.left, r.top - box.top, r.width, r.height].map(Math.round).join(),
            look: [style.opacity, style.color, style.backgroundColor, style.boxShadow, style.border, style.filter, style.fontSize, style.fontWeight, style.cursor, style.animationName, bone.fill, bone.stroke, bone.strokeWidth, bone.strokeDasharray].join(' | '),
          };
        });
      }),
    };
  };
  const h = {
    page, make, ...make(),
    ready: async () => { await page.locator('main:not([inert]) .dock').waitFor(); await page.evaluate(() => document.fonts.ready); },
    dock: name => pressTool(page, name),
    size: (w, ht, node = h.ticket) => node.evaluate((node, [w, ht]) => { Object.assign(node.style, { left: 0, top: 0, width: w + 'px', height: ht + 'px' }); return new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))); }, [w, ht]),
    shot: (name, node = page, options = { path: `${out}/${name}.png` }) => /^fail/i.test(name) ? node.screenshot(options) : reviewScreenshot(node, options),
    saved: () => page.waitForTimeout(700),
  };
  try {
    await page.goto(new URL('/board/?theme=' + theme, host.url).href);
    await h.ready();
    await h.dock('Entry Ticket');
    await run(h);
    assert.deepEqual(errors, []);
    console.log(engine, id, 'passed');
  } catch (error) {
    await h.shot('failed-' + id).catch(() => {});
    error.message = id + ': ' + error.message;
    throw error;
  } finally { await context.close(); }
}

// What must hold at any size: nothing outside the frame, nothing cut off, and every target big enough and uncovered.
const audit = (node, least = 44) => node.evaluate((widget, least) => {
  const issues = [], slack = 1.1;
  const scrollers = [...widget.querySelectorAll('.ticket-setup-main,.ticket-band')].filter(n => n.checkVisibility());
  const targets = [...widget.querySelectorAll('.ticket-player,.answer,.ticket-setup button,.ticket-setup select,.ticket-ready button')].filter(n => n.checkVisibility() && !n.closest('[inert]'));
  for (const target of targets) {
    // A small screen scrolls the whole board to reach the rest of a tool.
    target.scrollIntoView({ block: 'nearest' });
    const r = target.getBoundingClientRect(), frame = widget.getBoundingClientRect(), name = target.ariaLabel || target.textContent;
    if (r.width < least - .1 || r.height < least - .1) issues.push(`${name} is ${r.width.toFixed(1)}x${r.height.toFixed(1)}`);
    if (r.left < frame.left - slack || r.right > frame.right + slack || r.top < frame.top - slack || r.bottom > frame.bottom + slack) issues.push(name + ' is outside');
    if (target.scrollWidth > target.clientWidth + 1) issues.push(name + ' is cut off');
    const letters = document.createRange();
    for (const label of target.querySelectorAll('.answer-name,.answer-also')) { letters.selectNodeContents(label); if (letters.getBoundingClientRect().width > r.width - 2) issues.push(name + ' outgrows its button'); }
    if (target.disabled) continue;
    for (const [x, y] of [[.5, .5], [.12, .2], [.88, .8]]) {
      const hit = document.elementFromPoint(r.left + r.width * x, r.top + r.height * y);
      if (!target.contains(hit)) { issues.push(`${name} is covered by ${hit?.className || hit?.tagName}`); break; }
    }
  }
  for (const n of scrollers) if (n.scrollWidth > n.clientWidth + 1) issues.push(n.className + ' scrolls sideways');
  for (const n of widget.querySelectorAll('.widget-head,.widget-body,.ticket-card,.ticket-ready,.ticket-setup,.ticket-setup-foot,.ticket-said,.ticket-welcome'))
    if (n.checkVisibility() && (n.scrollWidth > n.clientWidth + 1 || n.scrollHeight > n.clientHeight + 2)) issues.push(`${n.className} overflows ${n.scrollWidth}x${n.scrollHeight} in ${n.clientWidth}x${n.clientHeight}`);
  const staff = widget.querySelector('.ticket-staff .staff');
  if (staff?.checkVisibility()) {
    const box = staff.getBoundingClientRect(), view = staff.viewBox.baseVal, scale = Math.min(box.width / view.width, box.height / view.height);
    // One staff space is 20 units.
    if (20 * scale < 9) issues.push(`staff spaces are ${(20 * scale).toFixed(1)}px`);
    const guess = staff.querySelector('.ticket-theirs text'), lines = [...staff.children].filter(n => n.tagName === 'line' && n.getAttribute('x1') === '24');
    if (guess && guess.getBoundingClientRect().left < lines[0].getBoundingClientRect().right) issues.push('staff lines cross the guess');
    for (const part of staff.querySelectorAll('.notehead,.ticket-theirs,.ticket-theirs text')) {
      const r = part.getBoundingClientRect();
      if (part.matches('text') && r.height < 14) issues.push(`the guess is ${r.height.toFixed(1)}px tall`);
      if (r.left < box.left - 1 || r.right > box.right + 1 || r.top < box.top - 1 || r.bottom > box.bottom + 1) issues.push('a note leaves the staff');
    }
  }
  return issues;
}, least);

scenario('setup', async h => {
  await h.button('Whole band').click();
  assert.equal(await h.ticket.locator('.ticket-part[aria-pressed=true]').count(), 12);
  await h.shot('setup-parts');
  await h.press('Set the range');
  await h.ticket.getByText('Flute reads B♭4–B♭5.').waitFor();
  await h.shot('setup-range');
  await h.press('Match the others');
  await h.ticket.getByText('Matched to Flute in concert B♭').waitFor();
  for (const [part, range] of Object.entries(approved)) {
    const card = h.ticket.locator(`[data-part=${part}]`), octave = card.locator('select');
    const text = await octave.count() ? await octave.evaluate(s => s.selectedOptions[0].textContent) : await card.locator('.ticket-only').textContent();
    assert.equal(text, range, part);
  }
  await h.shot('setup-check');
  // A different octave is the teacher's to choose, and Setup remembers it.
  await h.ticket.getByLabel('Horn octave').selectOption({ label: 'F4–F5 · higher' });
  await h.press('Good to go'); await h.press('Start here');
  await h.ticket.getByText('Tap your instrument').waitFor();
  assert.equal(await h.ticket.locator('.ticket-player').count(), 12);
  await h.shot('picker');
  await h.saved(); await h.page.reload(); await h.ready();
  assert.equal(await h.ticket.locator('.ticket-player').count(), 12);
  await h.control('Change parts and range');
  await h.press('Match the others');
  assert.equal(await h.ticket.getByLabel('Horn octave').evaluate(s => s.selectedOptions[0].textContent), 'F4–F5 · higher');
  // Setup again goes back without changing anything.
  await h.press('Back'); await h.notes({ key: 'E♭' }); await h.apply(); await h.control('Change parts and range');
  await h.play('horn-f');
  assert.match(await h.note(), /F major/);
});

scenario('own-range', async h => {
  // Two octaves do not fit every part. The ticket waits for a decision instead of changing one.
  await h.press('Choir'); await h.press('Set the range');
  await h.notes({ size: 15 });
  assert(await h.tug.getByRole('button', { name: 'Apply' }).isDisabled(), 'the first part has to fit');
  await h.tug.getByText('This part reads C4–F5. Move or shorten the range.').waitFor();
  await h.shot('setup-too-wide');
  await h.tug.getByRole('button', { name: 'Cancel' }).click();
  await h.press('Back'); await h.ticket.locator('[data-at=flute]').click();
  await h.press('Set the range');
  await h.ticket.getByLabel('Part to set first').selectOption('flute');
  await h.notes({ start: 'B♭4', size: 15 }); await h.apply();
  await h.press('Match the others');
  assert(await h.button('Good to go').isDisabled());
  assert.equal(await h.ticket.locator('.ticket-match.stuck').count(), 4);
  await h.ticket.getByText('4 parts need a choice').waitFor();
  await h.shot('setup-stuck');
  for (const part of ['soprano', 'alto', 'tenor']) await h.ticket.locator(`[data-part=${part}]`).getByRole('button', { name: /^Use / }).click();
  await h.ticket.locator('[data-part=bass]').getByRole('button', { name: 'Leave out' }).click();
  await h.press('Good to go'); await h.press('Start here');
  assert.equal(await h.ticket.locator('.ticket-player').count(), 4);
  await h.control('Change parts and range'); await h.press('Match the others');
  assert.equal(await h.ticket.getByText('Same key, their own range').count(), 3, 'Setup remembers the exceptions');
});

// The range picker is Chromatic Tug, over the board and on its own store (Justin, 2026-12-30).
scenario('tug', async h => {
  const asked = [];
  h.page.on('request', r => { if (/ticket-tug/.test(r.url())) asked.push(r.url()); });
  await h.page.evaluate(() => localStorage.setItem('probe', 'kept'));
  const stored = () => h.page.evaluate(async () => JSON.stringify([Object.entries(localStorage).filter(([k]) => /notes/i.test(k)), (await indexedDB.databases()).map(d => d.name).filter(n => /notes/i.test(n))]));
  const before = await stored();
  await h.press('Whole band'); await h.press('Set the range');
  assert.equal(asked.length, 0, 'the board waits for the teacher before it loads Tug');
  const focus = () => h.page.evaluate(() => document.activeElement.textContent);
  const button = name => h.tug.getByRole('button', { name, exact: true });
  const reads = text => h.ticket.locator('.ticket-see').getByText(text).waitFor();
  // The part being edited, with its own notes, and nothing here for another part or a saved range.
  await h.notes();
  assert.equal(asked.length, 1);
  assert.equal(await focus(), 'Flute notes');
  assert.equal(await h.tug.getByLabel('Starting pitch', { exact: true }).evaluate(s => s.selectedOptions[0].textContent), 'B♭4');
  assert.equal(await h.tug.getByLabel('Range size').inputValue(), '8');
  for (const name of ['Presets and Custom', 'Save…', 'On notes']) assert.equal(await button(name).count(), 0, name);
  assert.equal(await h.tug.getByRole('combobox', { name: 'Part', exact: true }).count(), 0);
  // Cancel and Escape change nothing, and the focus goes back.
  await h.tug.locator('.tug-handle').focus(); await h.page.keyboard.press('ArrowRight');
  assert.equal(await h.tug.getByLabel('Range size').inputValue(), '9');
  await button('Cancel').click(); await h.tug.waitFor({ state: 'detached' });
  assert.equal(await focus(), 'Change notes'); await reads('Flute reads B♭4–B♭5.');
  await h.notes({ start: 'C5' }); await h.tug.locator('.tug-handle').focus();
  await h.page.keyboard.press('Escape'); await h.tug.waitFor({ state: 'detached' });
  assert.equal(await focus(), 'Change notes'); await reads('Flute reads B♭4–B♭5.');
  // What the ticket cannot ask is refused here, with the reason.
  await h.notes({ size: 22 }); await h.tug.getByText('This part reads B3–C7. Move or shorten the range.').waitFor(); assert(await button('Apply').isDisabled());
  await h.shot('tug-refused');
  await h.tug.getByLabel('Range size').fill('8'); await h.tug.getByLabel('Range size').press('Enter'); assert(await button('Apply').isEnabled());
  // Single notes, and how the others get them.
  await button('Edit notes').click();
  const grid = h.tug.locator('.tug-grid');
  await grid.getByRole('button', { name: 'F♯', exact: true }).click();
  await grid.getByRole('button', { name: 'E♭', exact: true }).click();
  await h.shot('tug-edited');
  await h.apply(); await reads('Added F♯. Left out E♭.');
  await h.press('Match the others');
  const card = part => h.ticket.locator(`.ticket-match[data-part=${part}]`);
  assert.equal(await card('trumpet-bb').locator('.ticket-single').textContent(), 'Added G♯. Left out F.');
  assert.equal(await card('alto-sax').locator('.ticket-single').textContent(), 'Added D♯. Left out C.');
  // One part on its own, then back to matching.
  await h.notes({ size: 5 }, 'Change notes for Tuba');
  assert.equal(await h.tug.locator('#ticket-notes-title').textContent(), 'Tuba notes');
  await h.apply();
  assert.equal(await h.page.evaluate(() => document.activeElement.ariaLabel), 'Change notes for Tuba');
  await card('tuba').getByText('Set on its own').waitFor();
  await h.press('Match Tuba again'); assert.equal(await card('tuba').getByText('Set on its own').count(), 0);
  await h.notes({ size: 5 }, 'Change notes for Tuba'); await h.apply();
  await h.shot('tug-check');
  await h.press('Good to go'); await h.press('Start here');
  // Every note can be answered, and an added one points at its own sign.
  await h.page.evaluate(() => { const real = Math.random; Math.random = () => window.pick ?? real(); window.pick = 4.5 / 8; });
  await h.play('flute');
  assert.match(await h.note(), /B flat major/);
  assert.equal(await h.ticket.locator('.ticket-staff .note-accidental').count(), 1, 'the F sharp carries its sign');
  await h.key({ letter: 'F', accidental: 0 }).click();
  assert.equal(await h.said.textContent(), 'Right letter. Now check the sign beside the note.');
  await h.key({ letter: 'F', accidental: 1 }).click(); await h.pass.getByText('Yes, F♯!').waitFor();
  // The board keeps it, and Setup reopens on it.
  await h.saved(); await h.page.reload(); await h.ready();
  await h.control('Change parts and range'); await reads('Added F♯. Left out E♭.');
  await h.press('Match the others'); await card('tuba').getByText('Set on its own').waitFor();
  assert.equal(await stored(), before, 'the range in tuNotes is not touched');
});
for (const { id, viewport, hasTouch } of [...primaryViewports, ...secondaryViewports]) scenario('tug-' + id, async h => {
  const problems = [];
  await h.press('Whole band'); await h.press('Set the range'); await h.notes();
  const look = async step => {
    problems.push(...(await h.tug.evaluate((win, step) => {
      const issues = [], frame = win.getBoundingClientRect(), body = win.querySelector('.ticket-notes-body'), foot = win.querySelector('.ticket-notes-actions').getBoundingClientRect();
      if (frame.left < 0 || frame.top < 0 || frame.right > innerWidth + 1 || frame.bottom > innerHeight + 1) issues.push('the window leaves the page');
      if (body.scrollWidth > body.clientWidth + 1) issues.push('it scrolls sideways');
      if (foot.bottom > frame.bottom + 1) issues.push('Apply is out of reach');
      for (const b of win.querySelectorAll('.ticket-notes-actions button')) if (b.getBoundingClientRect().height < 44) issues.push(b.textContent + ' is too low');
      return issues.map(issue => step + ': ' + issue);
    }, step)));
    await h.shot(`tug-${id}-${step}`);
  };
  await look('open');
  const rope = h.tug.locator('.tug-handle'); await rope.scrollIntoViewIfNeeded();
  const box = await rope.boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2;
  const size = () => h.tug.getByLabel('Range size').inputValue(), was = await size();
  await h.page.mouse.move(x, y); await h.page.mouse.down(); await h.page.mouse.move(x - 60, y, { steps: 5 }); await h.page.mouse.up();
  assert.notEqual(await size(), was, 'the rope can be pulled');
  await h.tug.getByRole('button', { name: 'Edit notes' }).click(); await look('edit');
  await h.tug.getByRole('button', { name: 'Apply' }).click(); await h.tug.waitFor({ state: 'detached' });
  assert.deepEqual(problems, []);
}, { viewport, hasTouch });

scenario('turn', async h => {
  await h.setUp();
  await h.play('trumpet-bb');
  const note = await h.note();
  await h.wrong();
  assert.match(await h.said.textContent(), /^[A-G][♯♭]? sits here\. Where is your note\?$/);
  const guess = (await h.said.textContent()).split(' ')[0];
  assert.equal(await h.ticket.locator('.ticket-theirs text').textContent(), guess, 'the dashed note carries the name they chose');
  assert.notEqual(await h.ticket.locator('.ticket-theirs ellipse').evaluate(n => getComputedStyle(n).strokeDasharray), 'none');
  assert.equal(await h.note(), note, 'a miss keeps the same note');
  await h.shot('miss');
  await h.wrong();
  assert.equal(await h.ticket.locator('.ticket-theirs').count(), 1, 'only the newest guess is shown');
  await h.right();
  await h.pass.getByText('Come on in!').waitFor();
  await h.shot('welcome');
  // The next student can start while the welcome clears.
  await h.page.clock.runFor(1300);
  await h.play('tuba');
  await h.page.clock.runFor(1600);
  assert.equal(await h.pass.count(), 0);
  // A second tap of the same finger does nothing, and a later tap moves on.
  await h.right();
  await h.pass.click();
  assert.equal(await h.ticket.locator('.ticket-pass.clearing').count(), 0);
  await h.page.clock.runFor(400);
  await h.pass.click();
  assert.equal(await h.ticket.locator('.ticket-pass.clearing').count(), 1);
  // Someone who walks away leaves a fresh ticket behind. Any touch starts the wait again.
  await h.page.clock.runFor(1600);
  await h.play('flute');
  await h.page.clock.runFor(15000);
  await h.wrong();
  await h.page.clock.runFor(15000);
  assert.equal(await h.ticket.locator('.ticket-player').count(), 0);
  await h.page.clock.runFor(5100);
  await h.ticket.getByText('Tap your instrument').waitFor();
  // Keyboard, start to finish.
  await h.ticket.locator('.ticket-player[data-part=oboe]').focus();
  await h.page.keyboard.press('Enter');
  await h.key(await h.answer()).focus();
  await h.page.keyboard.press('Enter');
  await h.pass.waitFor();
}, { clock: true });

// The key signature is the student's to read. Nothing on the board gives it away, and every answer can be tried (B09).
scenario('any-answer', async h => {
  await h.ticket.locator('[data-at=trumpet-bb]').click();
  const boards = [];
  for (const [key, name, letter, accidental, wrongs] of [['B♭', 'B flat', 'B', -1, [0, 1]], ['D', 'D', 'F', 1, [0, -1]]]) {
    if (boards.length) await h.control('Change parts and range');
    else await h.press('Set the range');
    await h.notes({ key }); await h.apply(); await h.press('Good to go'); await h.press('Start here');
    assert.match(await h.note(), new RegExp(`, ${name} major`));
    for (let tries = 0; (await h.answer()).letter !== letter; tries++) {
      assert(tries < 60, letter + ' comes up');
      await h.right(); await h.page.clock.runFor(3000);
    }
    assert.deepEqual(await h.answer(), { letter, accidental });
    // A resting pointer outlines the answer under it.
    await h.page.mouse.move(0, 0);
    const board = await h.board(), note = await h.note();
    assert.equal(new Set(board.map(b => b.name)).size, 17);
    for (const b of board) {
      assert(!b.disabled && b.ariaDisabled === 'false' && b.tab === 0, `${b.name} can be tapped`);
      assert(!/unavailable|default|added/.test(b.classes), b.classes);
    }
    for (const row of ['0', '1', '-1']) assert.equal(new Set(board.filter(b => b.name.slice(1) === row).map(b => b.look)).size, 1, 'one look in row ' + row);
    boards.push(board);
    const missed = async how => {
      assert.equal(await h.said.textContent(), 'Right letter. Now check the key signature.', how);
      assert.equal(await h.ticket.locator('.ticket-theirs').count(), 0, how + ' draws nothing');
      assert.equal(await h.note(), note, how + ' keeps the note');
    };
    const reset = async () => { await h.ticket.locator(`.answer[data-letter=${letter === 'B' ? 'C' : 'G'}][data-accidental="0"]:visible`).first().tap(); assert.equal(await h.ticket.locator('.ticket-theirs').count(), 1); };
    for (const wrong of wrongs) {
      const key = h.key({ letter, accidental: wrong });
      if (!await key.count()) continue;
      await key.tap(); await missed('a tap');
      if (wrong === 0) await h.shot('right-letter-' + letter);
      for (const press of ['Enter', 'Space']) { await reset(); await key.focus(); await h.page.keyboard.press(press); await missed(press); }
    }
    // Every other letter, with every accidental on the board, sits on its own line or space with its own name.
    for (const b of board.filter((b, i) => b.name[0] !== letter && board.findIndex(c => c.name === b.name) === i)) {
      const guess = b.name[0] + ({ 1: '♯', '-1': '♭', 0: '' })[b.name.slice(1)];
      await h.key({ letter: b.name[0], accidental: b.name.slice(1) }).tap();
      assert.equal(await h.said.textContent(), guess + ' sits here. Where is your note?');
      assert.equal(await h.ticket.locator('.ticket-theirs text').textContent(), guess);
      const place = await h.ticket.locator('.ticket-theirs ellipse').evaluate(n => ['C', 'D', 'E', 'F', 'G', 'A', 'B'][(2 + (140 - n.getAttribute('cy')) / 10 + 70) % 7]);
      assert.equal(place, b.name[0], guess + ' is on its own line or space');
      assert.deepEqual(await audit(h.ticket), []);
    }
    await h.shot('any-answer-' + letter);
    // Tab reaches the whole board, in the order it is drawn.
    await h.ticket.locator('.answer').first().focus();
    for (const b of board) {
      assert.equal(await h.page.evaluate(() => document.activeElement.dataset.letter + document.activeElement.dataset.accidental), b.name);
      await h.page.keyboard.press('Tab');
    }
    await h.right();
    await h.pass.getByText('Come on in!').waitFor();
    await h.page.clock.runFor(3000);
  }
  assert.deepEqual(boards[0], boards[1], 'a flat key and a sharp key show the same board');
}, { viewport: { width: 1920, height: 1080 }, clock: true });

// A visitor thought the first student screen was more setup. Now a card for the teacher stands between the two.
const card = h => ({
  node: h.ticket.locator('.ticket-ready'), title: h.ticket.getByRole('heading', { name: 'Ready for students' }),
  focus: () => h.page.evaluate(() => document.activeElement.textContent),
});
scenario('hand-off', async h => {
  const { node, title, focus } = card(h);
  const student = async why => { await h.ticket.getByText('Tap your instrument').waitFor(); assert(await node.isHidden(), why); };
  await h.press('Whole band'); await h.press('Set the range'); await h.press('Match the others');
  await h.ticket.getByLabel('Horn octave').selectOption({ label: 'F4–F5 · higher' });
  await h.button('Good to go').focus(); await h.page.keyboard.press('Enter');
  await title.waitFor();
  assert.equal(await h.ticket.locator('.ticket-player').count(), 0, 'no student screen until the teacher starts it');
  // Focus on the title reads it once with the line that explains it. No live region says it again.
  assert.equal(await focus(), 'Ready for students');
  assert.equal(await title.evaluate(n => document.getElementById(n.getAttribute('aria-describedby')).textContent), 'Each student taps their instrument, then names one note.');
  assert.equal(await node.locator('[role=status],[aria-live]').count(), 0);
  assert.equal(await h.button('Full screen ticket').count(), 0, 'one way to full screen');
  await h.shot('hand-off');
  // Setup comes back as it was left, from the card or the title bar, and its own button returns to the student screen.
  const higher = () => h.ticket.getByLabel('Horn octave').evaluate(s => s.selectedOptions[0].textContent);
  await h.press('Back to setup'); assert.equal(await higher(), 'F4–F5 · higher');
  assert.equal(await focus(), 'Matched to Flute in concert B♭');
  await h.press('Good to go'); await h.control('Change parts and range'); assert.equal(await higher(), 'F4–F5 · higher');
  await h.control('Change parts and range'); await student('closing Setup');
  await h.control('Change parts and range'); await h.press('Match the others'); await h.press('Good to go');
  // By keyboard: the main button comes first, and it opens the ticket itself.
  await h.page.keyboard.press('Tab'); assert.equal(await focus(), 'Full screen');
  await h.page.keyboard.press('Enter');
  await h.button('Exit full screen ticket').waitFor(); await student('full screen');
  await h.page.waitForFunction(() => document.fullscreenElement);
  assert.equal(await focus(), 'Tap your instrument', 'a stray key does not press Exit');
  // No student turn leads back to the card.
  await h.play('flute');
  assert.equal(await h.said.textContent(), 'What note is this? Tap its name.');
  await h.right(); await h.pass.waitFor(); await h.page.clock.runFor(3000); await student('a finished ticket');
  await h.play('flute'); await h.page.clock.fastForward(20100); await student('the 20 second reset');
  await h.press('Exit full screen ticket'); await h.page.locator('.dock').waitFor(); await student('leaving full screen');
  // Neither does the board: a card that was never answered is gone after hiding or a reload.
  const again = async () => { await h.control('Change parts and range'); await h.press('Match the others'); await h.press('Good to go'); await title.waitFor(); };
  await again(); await h.dock('Entry Ticket'); await h.ticket.waitFor({ state: 'hidden' }); await h.dock('Entry Ticket'); await student('hidden and shown');
  await again(); await h.page.clock.runFor(700); await h.page.waitForTimeout(300); await h.page.reload(); await h.ready(); await student('a reload');
}, { clock: true });
scenario('hand-off-one', async h => {
  await h.ticket.locator('[data-at=violin]').click(); await h.press('Set the range'); await h.press('Good to go');
  await h.ticket.getByText('Each student names one note.').waitFor();
  await h.press('Start here');
  assert.equal(await h.said.textContent(), 'What note is this? Tap its name.');
  assert(await h.page.evaluate(() => document.activeElement.matches('.answer')), 'the keyboard is at the answers');
  await h.control('Change parts and range'); await h.press('Back');
  await h.press('Choir'); await h.press('Set the range'); await h.notes({ size: 5 }); await h.apply(); await h.press('Match the others');
  for (const use of await h.ticket.getByRole('button', { name: /^Use / }).all()) await use.click();
  await h.press('Good to go');
  await h.ticket.getByText('Each student taps their voice part, then names one note.').waitFor();
  await h.press('Start here');
  await h.ticket.getByText('Tap your voice part').waitFor();
});
for (const theme of ['sunny', 'under']) scenario('hand-off-sizes-' + theme, async h => {
  const problems = [];
  await h.press('Whole band'); await h.press('Set the range'); await h.press('Match the others'); await h.press('Good to go');
  for (const [name, [w, ht]] of Object.entries(shapes)) {
    await h.size(w, ht);
    problems.push(...(await audit(h.ticket)).map(issue => `${name}: ${issue}`));
    if (['smallest', 'large'].includes(name)) await h.shot(`hand-off-${theme}-${name}`, h.ticket);
  }
  assert.deepEqual(problems, []);
}, { theme, viewport: { width: 1920, height: 1080 } });

scenario('one-part', async h => {
  await h.ticket.locator('[data-at=violin]').click();
  await h.press('Set the range');
  await h.ticket.getByText('Violin reads D4–A4.').waitFor();
  assert.equal(await h.ticket.getByLabel('Part to set first').count(), 0);
  await h.press('Good to go'); await h.press('Start here');
  assert.equal(await h.ticket.locator('.ticket-player').count(), 0, 'one part needs no picker');
  const first = await h.note();
  await h.page.clock.fastForward(60000);
  assert.equal(await h.note(), first, 'an untouched note waits all day');
  await h.wrong();
  await h.page.clock.fastForward(20100);
  assert.equal(await h.ticket.locator('.ticket-theirs').count(), 0);
  assert.notEqual(await h.note(), first, 'the next student gets another note');
}, { clock: true });

const shapes = { smallest: [322, 340], small: [420, 400], tall: [340, 900], 'tall-wide': [600, 860], wide: [1200, 345], 'wide-short': [640, 340], medium: [760, 560], large: [1300, 800], projector: [1900, 1000] };
scenario('sizes-setup', async h => {
  const problems = [];
  const all = async step => { for (const [name, [w, ht]] of Object.entries(shapes)) {
    await h.size(w, ht);
    problems.push(...(await audit(h.ticket)).map(issue => `${step} ${name}: ${issue}`));
    if (['smallest', 'tall', 'wide', 'large'].includes(name)) await h.shot(`size-${step}-${name}`, h.ticket);
  } };
  await h.press('Whole band'); await all('parts');
  await h.press('Set the range'); await all('range');
  await h.press('Match the others'); await all('check');
  assert.deepEqual(problems, []);
  // A resize never starts the setup over.
  await h.ticket.getByText('Matched to Flute in concert B♭').waitFor();
  assert.equal(await h.ticket.locator('.ticket-match').count(), 12);
}, { viewport: { width: 1920, height: 1080 } });
scenario('sizes-turn', async h => {
  // Concert A gives alto sax six sharps, with an E♯ that shows second names on the board.
  await h.press('Whole band'); await h.press('Set the range'); await h.notes({ key: 'A' }); await h.apply(); await h.press('Match the others');
  await h.press('Good to go'); await h.press('Start here');
  const problems = [];
  const all = async step => { for (const [name, [w, ht]] of Object.entries(shapes)) {
    await h.size(w, ht);
    problems.push(...(await audit(h.ticket)).map(issue => `${step} ${name}: ${issue}`));
    await h.shot(`size-${step}-${name}`, h.ticket);
  } };
  await all('picker');
  for (let tries = 0; ; tries++) {
    await h.play('alto-sax');
    if ((await h.answer()).letter === 'E') break;
    assert(tries < 60, 'E♯ comes up');
    await h.right(); await h.page.clock.runFor(3000);
  }
  assert(await h.ticket.locator('.answer-also').count() > 0);
  const note = await h.note();
  await all('question');
  await h.wrong(); await all('miss');
  await h.key({ letter: 'E', accidental: 0 }).tap();
  await h.ticket.getByText('Right letter. Now check the key signature.').waitFor();
  await all('accidental');
  assert.equal(await h.note(), note, 'a resize never changes the question');
  // B08: the everyday name of the same sound is right too.
  await h.ticket.locator('.answer[data-letter=F][data-accidental="0"]:visible').first().click();
  await h.pass.getByText('Yes, E♯! It sounds like F.').waitFor();
  await all('welcome');
  await h.page.clock.runFor(3000);
  await h.play('tuba');
  await all('low');
  assert.deepEqual(problems, []);
}, { viewport: { width: 1920, height: 1080 }, clock: true });

for (const { id, viewport, hasTouch } of [...primaryViewports, ...secondaryViewports]) scenario('screen-' + id, async h => {
  const problems = [], least = id === 'narrow' ? 41 : 44;
  const look = async (step, full = false) => {
    problems.push(...(await audit(h.ticket, least)).map(issue => `${step}: ${issue}`));
    await h.shot(`${id}-${step}`);
    if (!full) await verifySurface(h.page, id + ' ' + step);
  };
  await h.press('Whole band'); await look('parts');
  await h.press('Set the range'); await look('range');
  await h.press('Match the others'); await look('check');
  await h.press('Good to go'); await look('ready'); await h.press('Start here'); await look('picker');
  await h.control('Full screen ticket');
  await h.button('Exit full screen ticket').waitFor();
  await look('full-picker', true);
  if (id === 'chromebook-short') {
    // At 1280 × 600, F3 and a C♯3 guess need the most room after leaving full screen.
    await h.ticket.locator('.ticket-player[data-part=horn-f]').evaluate(horn => {
      const random = Math.random;
      try { Math.random = () => 0; horn.click(); } finally { Math.random = random; }
    });
    assert.match(await h.note(), /6 half-space steps below staff/);
  } else await h.play('horn-f');
  await h.wrong(); await look('full-miss', true);
  const note = await h.note();
  await h.press('Exit full screen ticket');
  assert.equal(await h.note(), note);
  await look('miss');
  assert.deepEqual(problems, []);
}, { viewport, hasTouch });

// The checks above draw notes by chance. The staff is smallest when a note at the end of a range meets a guess further out,
// such as C for a horn's low F, so here every part shows its lowest and highest note with every other letter.
for (const [id, size] of [['', 0], ['-smallest', [322, 340]], ['-below-wide', [600, 340]]]) scenario('outer-notes' + id, async h => {
  await h.setUp();
  await h.page.evaluate(() => { const real = Math.random; Math.random = () => window.pick ?? real(); });
  const problems = [], seen = new Set(), places = new Set();
  if (size) await h.size(...size);
  for (const part of Object.keys(approved)) for (const pick of [0, .999]) {
    await h.page.evaluate(pick => { window.pick = pick; }, pick);
    await h.play(part);
    const { letter, accidental } = await h.answer();
    seen.add(part + letter + (pick ? ' high' : ' low'));
    const place = () => h.ticket.locator('.answers').evaluate(n => Math.round(n.getBoundingClientRect().top));
    places.add(await place());
    for (const guess of 'CDEFGAB'.replace(letter, '')) {
      await h.key({ letter: guess, accidental: 0 }).dispatchEvent('click');
      assert.equal(await h.ticket.locator('.ticket-theirs text').textContent(), guess);
      places.add(await place());
      problems.push(...(await audit(h.ticket)).map(issue => `${part} ${pick ? 'high' : 'low'} ${letter}, guess ${guess}: ${issue}`));
    }
    await h.key({ letter, accidental: accidental ? 0 : letter === 'B' || letter === 'E' ? -1 : 1 }).dispatchEvent('click');
    assert.equal(await h.said.textContent(), 'Right letter. Now check the key signature.');
    places.add(await place());
    // The turn scenario exercises the actual idle timer and its reset. Here
    // cross that deadline once, without animating 1,250 unrelated frames.
    await h.page.clock.fastForward(20100);
    await h.ticket.getByText('Tap your instrument').waitFor();
  }
  assert(seen.has('horn-fF low'), 'the horn starts on its low F');
  assert.deepEqual(problems, []);
  assert.equal(places.size, 1, 'no reply moves the answers');
}, { viewport: size ? { width: 1920, height: 1080 } : secondaryViewports.find(({ id }) => id === 'chromebook-short').viewport, clock: true });

// Whenever there is room for the buddy, all of them shows, and no word, staff or button is under them.
const everything = '.ticket-top > *, .ticket-card h3, .ticket-card p, .ticket-player, .ticket-staff, .answer, .widget-head button, .ticket-setup button';
const buddies = community ? ['Uno'] : ['Uno', 'Percy', 'Trooper', 'Daisy', 'Ollie', 'Squirrels'];
for (const who of buddies) scenario('buddy-' + who, async h => {
  const problems = [], seen = new Set(), node = h.ticket.locator('.ticket-friend .uno');
  const look = async step => {
    if (!(await node.isVisible())) return;
    await h.page.waitForTimeout(350);
    const { cut, covered, empty, words } = await buddyInk(h.page, node, { labels: everything });
    seen.add(step.split(' ')[0]);
    if (empty || !words) problems.push(step + ': nothing to measure');
    for (const [side, by] of Object.entries(cut)) problems.push(`${step}: ${by}px cut off at the ${side}`);
    if (covered.length) problems.push(`${step}: covers ${covered.join(', ')}`);
  };
  // Along with the usual sizes, the edges where the buddy joins, beside the ticket and under it.
  const all = { ...shapes, 'just-wide': [824, 524], 'wide-tall': [824, 960], 'just-tall': [444, 824], 'tall-column': [810, 1000] };
  await h.setUp();
  for (const [name, [w, ht]] of Object.entries(all)) {
    await h.size(w, ht);
    await look(name + ' picker');
    await h.play('flute'); await h.wrong(); await look(name + ' miss');
    await h.right(); await h.pass.waitFor();
    if (await node.isVisible()) {
      assert.equal(await node.getAttribute('data-pose'), 'happy');
      await h.page.waitForTimeout(150);
      const { cut, covered } = await buddyInk(h.page, node, { labels: everything });
      if (Object.keys(cut).length || covered.length) problems.push(`${name} welcome: ${JSON.stringify(cut)} ${covered}`);
      await h.shot(`buddy-${who}-${name}`, h.ticket);
    }
    // Sent to the welcome itself. A real click could arrive late and pick the part behind it.
    await h.pass.dispatchEvent('pointerdown', {}, { timeout: 500 }).catch(() => {});
    await h.pass.waitFor({ state: 'detached' });
  }
  // A press that arrives while the welcome is already fading does not keep it there.
  await h.play('flute'); await h.right(); await h.pass.waitFor();
  await h.page.locator('.ticket-pass.clearing').dispatchEvent('pointerdown');
  await h.pass.waitFor({ state: 'detached' });
  // Filling the page gives these exact sizes. A test browser's own full screen has a size of its own.
  await h.page.evaluate(() => { document.documentElement.requestFullscreen = async () => { throw new TypeError('denied'); }; });
  for (const { id, viewport } of primaryViewports) {
    await h.page.setViewportSize(viewport);
    await h.control('Full screen ticket');
    await look(id + ' full screen');
    await h.shot(`buddy-${who}-full-${id}`);
    await h.press('Exit full screen ticket');
  }
  assert.deepEqual([...seen].sort(), ['chromebook', 'classroom', 'just-tall', 'just-wide', 'large', 'projector', 'tall-column', 'tall-wide', 'wide-tall']);
  assert.deepEqual(problems, []);
}, { who, viewport: { width: 1920, height: 1080 }, reducedMotion: 'no-preference' });

scenario('full-screen', async h => {
  await h.setUp();
  const full = () => h.page.evaluate(() => !!document.fullscreenElement);
  const until = want => h.page.waitForFunction(want => !!document.fullscreenElement === want, want);
  const box = () => h.ticket.evaluate(n => ['left', 'top', 'width', 'height'].map(k => n.style[k]).join());
  const before = await box();
  const covers = async () => assert.deepEqual(await h.ticket.evaluate(n => { const r = n.getBoundingClientRect(); return [r.x, r.y, Math.round(r.width - innerWidth), Math.round(r.height - innerHeight)]; }), [0, 0, 0, 0]);
  const back = async () => { await h.page.locator('.dock').waitFor(); await h.page.locator('.app-header').waitFor(); assert.equal(await h.page.locator('.at-door').count(), 0); await h.page.waitForFunction(want => { const s = document.querySelector('[data-kind=ticket]').style; return [s.left, s.top, s.width, s.height].join() === want; }, before); };
  await h.play('flute');
  const note = await h.note();
  // Exit.
  await h.control('Full screen ticket'); await until(true); await covers();
  assert(await h.page.evaluate(() => document.fullscreenElement === document.documentElement), 'alarms and notices stay visible');
  assert(await h.page.locator('.dock').isHidden());
  await h.shot('full-question');
  await h.press('Exit full screen ticket'); await until(false); await back();
  assert.equal(await h.note(), note);
  // The browser's own way out, which is also where Escape goes.
  await h.control('Full screen ticket'); await until(true);
  await h.page.evaluate(() => document.exitFullscreen()); await until(false); await back();
  // A teacher's own full screen stays.
  await pressInTray(h.page, 'Full screen');
  // The board fits itself to the new page over the next few frames.
  await h.page.waitForTimeout(400);
  const wide = await box();
  await h.control('Full screen ticket'); await covers();
  await h.press('Exit full screen ticket');
  await h.page.locator('.dock').waitFor(); assert(await full());
  await h.page.waitForFunction(want => { const s = document.querySelector('[data-kind=ticket]').style; return [s.left, s.top, s.width, s.height].join() === want; }, wide);
  await h.page.evaluate(() => document.exitFullscreen()); await until(false); await back();
  // A browser that refuses still gives the ticket the whole page, and Escape brings the board back.
  await h.page.evaluate(() => { document.documentElement.requestFullscreen = async () => { throw new TypeError('denied'); }; });
  await h.control('Full screen ticket'); await covers(); assert.equal(await full(), false);
  await h.page.keyboard.press('Escape'); await back();
  assert.equal(await h.note(), note, 'none of it restarts the question');
});

// At the door a student can answer and leave, and change nothing (Justin, 2026-12-27).
scenario('only-exit', async h => {
  const start = h.button('Full screen ticket'), setup = h.button('Change parts and range'), face = h.ticket.locator('.choose-buddy');
  // Setup comes first. A new ticket has no full screen until it is ready.
  assert.equal(await start.count(), 0);
  await h.press('Whole band'); await h.press('Set the range'); assert.equal(await start.count(), 0);
  await h.press('Match the others'); assert.equal(await start.count(), 0);
  await h.press('Good to go'); await h.press('Start here');
  const place = () => h.ticket.evaluate(n => ['left', 'top', 'width', 'height'].map(k => n.style[k]).join());
  const before = await place();
  const only = async () => {
    const names = await h.page.getByRole('button').evaluateAll(list => list.filter(n => !n.matches('.ticket-player,.answer')).map(n => n.ariaLabel || n.textContent));
    assert.deepEqual(names, ['Exit full screen ticket']);
    assert.equal(await h.page.getByRole('group', { name: /Buddy|controls/ }).count(), 0);
    const corner = await h.button('Exit full screen ticket').evaluate(n => { const r = n.getBoundingClientRect(); return [innerWidth - r.right, r.top, r.height]; });
    assert(corner[0] < 24 && corner[1] < 12 && corner[2] >= 38, 'Exit keeps its corner: ' + corner);
    // Tab all the way around, both ways.
    const reached = new Set();
    for (const key of ['Tab', 'Shift+Tab']) for (let i = 0; i < 24; i++) {
      await h.page.keyboard.press(key);
      reached.add(await h.page.evaluate(() => { const n = document.activeElement; return n === document.body || n === document.documentElement ? '' : n.matches('.ticket-player') ? 'part' : n.matches('.answer') ? 'answer' : n.ariaLabel || n.textContent || n.className; }));
    }
    reached.delete('');
    return [...reached].sort();
  };
  const back = async () => {
    await h.page.locator('.dock').waitFor();
    await h.page.waitForFunction(want => { const s = document.querySelector('[data-kind=ticket]').style; return [s.left, s.top, s.width, s.height].join() === want; }, before);
    await h.ticket.hover({ position: { x: 40, y: 12 } });
    assert(await setup.isVisible());
    assert.equal(await face.isVisible(), !community);
  };
  await h.control('Full screen ticket');
  assert.deepEqual(await only(), ['Exit full screen ticket', 'part']);
  await h.shot('only-exit');
  await h.play('horn-f'); await h.wrong();
  const note = await h.note(), said = await h.said.innerText();
  assert.deepEqual(await only(), ['Exit full screen ticket', 'answer']);
  await h.press('Exit full screen ticket'); await back();
  assert.deepEqual([await h.note(), await h.said.innerText()], [note, said], 'the turn goes on where it was');
  // An open row of buddies closes on the way in, and does not come back.
  if (!community) {
    await h.control(await face.getAttribute('aria-label'));
    await h.ticket.locator('.faces').waitFor();
    await start.press('Enter');
    assert.deepEqual(await only(), ['Exit full screen ticket', 'answer']);
    await h.press('Exit full screen ticket'); await back();
    assert(await h.ticket.locator('.faces').isHidden());
  }
  // With Setup open there is no full screen, and Setup itself is the way back.
  await h.control('Change parts and range');
  assert.equal(await start.count(), 0);
  await h.press('Back'); assert.equal(await start.count(), 0);
  await h.control('Change parts and range');
  await h.ticket.getByText('Tap your instrument').waitFor();
  await h.control('Full screen ticket');
  assert.deepEqual(await only(), ['Exit full screen ticket', 'part']);
  await h.press('Exit full screen ticket'); await back();
});

scenario('alarm', async h => {
  await h.setUp();
  await h.dock('Clock & timer');
  const timer = h.page.locator('[data-kind=timer]'), alert = h.page.locator('.alarm-alert');
  await timer.getByRole('button', { name: '1 min', exact: true }).click();
  const ring = async () => {
    await timer.getByRole('button', { name: /^(Start|Restart)$/ }).click();
    await h.control('Full screen ticket');
    await h.play('flute');
    await h.page.clock.fastForward(60200);
    await alert.waitFor();
    // The minute also ended that turn.
    await h.shot('full-alarm');
  };
  const door = () => h.page.locator('.at-door').count();
  await ring();
  // The press that leaves the browser's full screen was for the alarm. The ticket stays at the door.
  await h.page.waitForFunction(() => document.fullscreenElement);
  await h.page.evaluate(() => document.exitFullscreen());
  await alert.waitFor({ state: 'detached' });
  assert.equal(await door(), 1);
  await h.page.keyboard.press('Escape');
  assert.equal(await door(), 0);
  // Where the browser refused full screen, Escape reaches the page. It ends the alarm first, then the ticket.
  await h.page.evaluate(() => { document.documentElement.requestFullscreen = async () => { throw new TypeError('denied'); }; });
  await ring();
  await h.page.keyboard.press('Escape');
  await alert.waitFor({ state: 'detached' });
  assert.equal(await door(), 1);
  await h.page.keyboard.press('Escape');
  assert.equal(await door(), 0);
  // A tap answers the alarm and leaves the ticket alone.
  await ring();
  await alert.click();
  await alert.waitFor({ state: 'detached' });
  assert.equal(await door(), 1);
}, { clock: true });

// A timer that ran out unseen long ago waits for its own answer, on top of a ticket that fills the screen.
scenario('missed', async h => {
  await h.page.evaluate(() => {
    let away = false;
    Object.defineProperty(document, 'hidden', { get: () => away });
    Object.defineProperty(document, 'visibilityState', { get: () => (away ? 'hidden' : 'visible') });
    window.away = value => { away = value; document.dispatchEvent(new Event('visibilitychange')); };
  });
  await h.setUp();
  await h.dock('Clock & timer');
  const timer = h.page.locator('[data-kind=timer]'), alert = h.page.locator('.alarm-alert'), offer = h.page.getByRole('button', { name: 'Continue', exact: true });
  const door = () => h.page.locator('.at-door').count(), title = alert.locator('h2');
  await timer.hover({ position: { x: 90, y: 60 } });
  await timer.getByLabel('Alarm sound').selectOption('Chime');
  await timer.getByRole('button', { name: '1 min', exact: true }).click();
  const miss = async (left = false) => {
    await timer.getByRole('button', { name: /^(Start|Restart)$/ }).click();
    await h.control('Full screen ticket');
    await h.play('flute');
    if (left) await h.page.evaluate(() => window.away(true));
    await h.page.clock.fastForward(2 * 3600000);
    if (left) await h.page.evaluate(() => window.away(false));
    await alert.getByRole('button', { name: 'Dismiss', exact: true }).waitFor();
    assert.match(await title.innerText(), /^Time’s up! · \d+:\d\d [AP]M · \w{3}, \w{3} \d+$/);
    assert.deepEqual(await alert.evaluate(n => { const r = n.getBoundingClientRect(); return [r.x, r.y, Math.round(r.width - innerWidth), Math.round(r.height - innerHeight), n.contains(document.elementFromPoint(innerWidth / 2, innerHeight / 2))]; }), [0, 0, 0, 0, true], 'the notice covers the ticket');
    assert.equal(await door(), 1);
  };
  const fresh = async () => { assert.equal(await door(), 1); await h.ticket.getByText('Tap your instrument').waitFor(); await h.play('oboe'); assert.equal(await h.ticket.locator('.ticket-staff').count(), 1); await h.page.clock.fastForward(21000); await h.ticket.getByText('Tap your instrument').waitFor(); };
  // The browser spends the first Escape on its full screen. The notice still waits, and so does the ticket under it.
  await miss();
  await h.shot('full-missed');
  await h.page.waitForFunction(() => document.fullscreenElement);
  const words = await title.innerText();
  // The browser reports the change a moment after it happens, sooner than anyone can press again.
  await h.page.evaluate(() => new Promise(done => { document.addEventListener('fullscreenchange', () => done(), { once: true }); void document.exitFullscreen(); }));
  assert.equal(await title.innerText(), words);
  // The next one answers the notice, and only the one after that leaves the ticket.
  await h.page.keyboard.press('Escape');
  await alert.waitFor({ state: 'detached' });
  await fresh();
  await h.page.keyboard.press('Escape');
  assert.equal(await door(), 0);
  // Dismiss leaves the browser's full screen alone.
  await miss();
  await h.page.waitForFunction(() => document.fullscreenElement);
  await alert.locator('.control--primary').click();
  await alert.waitFor({ state: 'detached' });
  assert(await h.page.evaluate(() => !!document.fullscreenElement));
  await fresh();
  await h.press('Exit full screen ticket');
  // Coming back to the tab also offers the next class. The notice comes first and the ticket is still there after both.
  await miss(true);
  await alert.locator('.control--primary').click();
  await alert.waitFor({ state: 'detached' });
  await offer.click();
  await fresh();
}, { clock: true });

scenario('board', async h => {
  await h.setUp();
  if (!community) {
    await h.ticket.hover({ position: { x: 40, y: 12 } });
    await h.ticket.locator('.choose-buddy').click();
    await h.shot('buddies');
    await h.ticket.locator('.pick[data-id=Percy]').click();
    assert.equal(await h.ticket.locator('.ticket-friend .uno').getAttribute('data-buddy'), 'Percy');
  }
  // Hiding the ticket ends the turn. So does the next class.
  await h.play('flute');
  await h.dock('Entry Ticket'); await h.ticket.waitFor({ state: 'hidden' });
  await h.dock('Entry Ticket');
  await h.ticket.getByText('Tap your instrument').waitFor();
  await h.play('flute');
  const press = (name, scope = h.page) => isTrayAction(name) ? pressInTray(h.page, name) : scope.getByRole('button', { name, exact: true }).click();
  await press('Board menu'); await press('Next class'); await press('Reset for next class');
  await h.ticket.getByText('Tap your instrument').waitFor();
  // A locked layout keeps its place and still takes answers.
  await press('Lock layout');
  await h.play('oboe'); await h.right(); await h.pass.waitFor();
  assert(await h.ticket.locator('.resize').isHidden());
  await h.pass.waitFor({ state: 'detached' });
  await press('Unlock layout');
  // A second ticket is a separate one.
  await press('All tools'); await press('Add another Entry Ticket');
  const [one, two] = [h.make(h.ticket.nth(0)), h.make(h.ticket.nth(1))];
  await two.setUp('Strings');
  await one.play('tuba'); await two.play('cello'); await one.wrong();
  assert.equal(await two.ticket.locator('.ticket-theirs').count(), 0);
  assert.equal(await one.ticket.locator('.ticket-theirs').count(), 1);
  assert.deepEqual(await h.page.evaluate(() => { const ids = [...document.querySelectorAll('[data-kind=ticket] [id]')].map(n => n.id); return ids.filter((id, i) => ids.indexOf(id) !== i); }), [], 'two tickets share no IDs');
  await press('Arrange');
  await verifySurface(h.page, 'two tickets arranged');
  await h.shot('two-tickets');
  assert.equal(await one.ticket.locator('.ticket-theirs').count(), 1, 'Arrange keeps both turns');
  // Downloads carry the setup and nothing about a student.
  await h.saved();
  const download = async () => {
    await press('Board menu'); await press('Files & backup'); await press('Download board');
    const wait = h.page.waitForEvent('download');
    await press('Download');
    return JSON.parse(await readFile(await (await wait).path(), 'utf8'));
  };
  const setups = file => file.items.map(item => item.data).sort((a, b) => b.parts.length - a.parts.length);
  const file = await download(), tickets = setups(file);
  assert.deepEqual(tickets.map(data => Object.keys(data).sort()), [community ? ['kind', 'parts'] : ['buddy', 'kind', 'parts'], ['kind', 'parts']]);
  assert.deepEqual(tickets[0].parts[0], { id: 'flute', range: ['Bb4', 'Bb5'], key: 'Bb' });
  // The same tickets come back, ready for a new student, after a reload, in a copy and from a file.
  const same = async () => { await h.ready(); assert.equal(await h.ticket.getByText('Tap your instrument').count(), 2); assert.equal(await h.page.locator('.ticket-theirs').count(), 0); assert.deepEqual(setups(await download()), tickets); };
  await h.page.reload(); await same();
  await press('Board menu'); await h.page.locator('.board-card[aria-current] .copy').click(); await press('Save name'); await h.page.locator('.board-card:has(.rename:focus) .card-open').click({ position: { x: 12, y: 12 } }); await same();
  await press('Board menu');
  await h.page.locator('input[type=file]').setInputFiles({ name: 'door.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
  await press('Import board'); await same();
});

try {
  if (only.length && parts === 1) assert.equal(scenarios.length, new Set(only).size, 'Unknown scenario');
  const failures = [];
  await Promise.all([0, 1, 2, 3].map(async () => {
    const browser = await { chromium, firefox }[engine].launch();
    for (let next; (next = scenarios.shift()); ) await perform(browser, next).catch(error => failures.push(error));
    await browser.close();
  }));
  for (const error of failures) console.error(error.message.slice(0, 3000), '\n', error.stack.split('\n').filter(line => line.includes('board-ticket')).slice(0, 3).join('\n'));
  if (failures.length) process.exitCode = 1;
} finally { await host.close(); }
