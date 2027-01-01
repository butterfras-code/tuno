import { reviewScreenshot } from '../scripts/verification-screenshots.mjs';
import { classroomButton } from './teacher-test-actions.mjs';
// Run with the local Worker serving the built Pages site.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from '../scripts/test-browsers.mjs';
import { viewportProfiles } from '../scripts/viewport-profiles.mjs';
const base = process.env.CLASSROOM_URL ?? 'http://localhost:8787';
const output = new URL('../screenshots/class-mode/', import.meta.url);
await mkdir(output, { recursive: true });
const browser = await chromium.launch();
const errors = [];
async function page() {
  const context = await browser.newContext({ viewport: { width: 1366, height: 650 } });
  await context.addInitScript(() => {
    const Native = WebSocket;
    window.WebSocket = class extends Native {
      constructor(...args) {
        super(...args);
        window.roomSocket = this;
        this.addEventListener('message', (e) => {
          const data = JSON.parse(e.data);
          if (data.role) window.roomView = data;
          if (data.error) window.rejected = (window.rejected ?? 0) + 1;
        });
      }
    };
  });
  const p = await context.newPage();
  p.setDefaultTimeout(9000);
  p.on('pageerror', (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  return p;
}
const button = (p, name) => p === teacherPage ? classroomButton(p, name) : p.getByRole('button', { name, exact: true });
let teacherPage;
const state = (p) => p.evaluate(() => window.roomView);
const wait = (p, fn, arg) => p.waitForFunction(fn, arg, { timeout: 9000 });
async function shot(p, name) {
  await reviewScreenshot(p, { path: new URL(name + '.png', output).pathname });
}
async function layout(p, selector, name) {
  for (const profile of viewportProfiles) {
    await p.setViewportSize(profile.viewport);
    await p.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    const box = await p.locator(selector).boundingBox();
    assert(
      box && box.width > 0 && box.x >= -1 && box.x + box.width <= profile.viewport.width + 1,
      profile.id + ' ' + selector + ' ' + JSON.stringify(box),
    );
    if (profile.id === 'chromebook') await shot(p, name);
  }
  await p.setViewportSize({ width: 1366, height: 650 });
}
async function reject(p, cmd) {
  const n = await p.evaluate((cmd) => {
    roomSocket.send(JSON.stringify({ round: roomView.round, ...cmd }));
    return window.rejected ?? 0;
  }, cmd);
  await wait(p, (n) => window.rejected > n, n);
}
try {
  const [teacher, projector, a, b] = await Promise.all(Array.from({ length: 4 }, page));
  teacherPage = teacher;
  await teacher.goto(base);
  await button(teacher, 'Start class').click();
  await teacher.locator('.suite-toolbar').waitFor();
  const join = await teacher.locator('.suite-menu-body a').getAttribute('href');
  const display = await teacher.getByRole('link', { name: /Open projector/ }).getAttribute('href');
  await teacher.locator('.class-qr:visible').evaluate((img) => img.decode());
  await layout(teacher, '.suite-toolbar', 'teacher-toolbar');
  await projector.goto(new URL(display, base).href);
  await projector.getByRole('heading', { name: 'Join class' }).waitFor();
  await a.addInitScript(() => localStorage.setItem('tuno.theme.v1', 'fireside'));
  await a.addInitScript(() => { if (!localStorage.getItem('tuno.buddy.v1')) localStorage.setItem('tuno.buddy.v1','Percy'); });
  await b.addInitScript(() => localStorage.setItem('tuno.theme.v1', 'sunny'));
  // Choose a real solo preset first, as a returning student's browser would.
  await a.goto(base + '/notes/?game=yard-guard');
  await button(a, 'Choose notes').click();
  await button(a, 'Band instruments').click();
  await button(a, 'B♭ Trumpet').click();
  await a.locator('[data-preset-id="trumpet-bb-starter"]:visible').click();
  await button(a, 'Keep this range').click();
  const soloPreference = await a.evaluate(() => localStorage.getItem('tunotes:yard-guard-settings'));
  await a.goto(base + '/join');
  await a.getByRole('textbox', { name: 'Room code' }).fill(new URL(join).searchParams.get('room'));
  await a.getByRole('dialog').getByRole('button', { name: 'Join class' }).click();
  await b.goto(join);
  await teacher.locator('.suite-menu > summary').click();
  await teacher.getByLabel('Practice notes in lobby').uncheck();
  await b.getByText('Your teacher’s activity will open here automatically.').waitFor();
  for (const p of [a, b]) {
    await wait(p, () => window.roomView?.classMode?.warmup === false);
    assert.equal(await p.locator('.lobby-practice').count(), 0);
  }
  const nickname = (await state(b)).name;
  await b.context().setOffline(true);
  await b.evaluate(() => roomSocket.close());
  await b.getByText(/^Disconnected from room /).waitFor();
  await b.context().setOffline(false);
  await b.getByText(/^Connected to room /).waitFor();
  assert.equal((await state(b)).name, nickname);
  await teacher.getByLabel('Practice notes in lobby').check();
  await teacher.locator('.suite-menu > summary').click();
  const names = [];
  const choose = p => p.getByRole('link', { name: /Choose my notes/ });
  const practice = p => p.getByRole('link', { name: 'Practice my notes' });
  const playing = (p) => p.locator('.practice-view[data-screen=playing]');
  for (const p of [a, b]) {
    await (p === a ? practice(p) : choose(p)).click();
    if (p === a) {
      await playing(p)
        .getByRole('heading', { name: /Trumpet/ })
        .waitFor();
      assert.equal(await p.locator('dialog[open]').count(), 0);
      await button(p, 'Change instrument or range').click();
      await p.getByRole('heading', { name: /Trumpet presets/ }).waitFor();
      await button(p, 'Close range selection').click();
      await button(p, 'Change instrument or range').click();
    } else {
      await p.getByRole('heading', { name: 'Choose an instrument' }).waitFor();
      await layout(p, 'dialog.range-picker-dialog[open]', 'warmup-range-picker');
      await button(p, 'Close range selection').click();
      await choose(p).waitFor();
      await p.evaluate(() => localStorage.setItem('tunotes:input-instrument', 'violin'));
      await choose(p).click();
      await p.getByRole('heading', { name: 'Violin presets' }).waitFor();
      await button(p, 'Back to instruments').click();
      await button(p, 'Flute').click();
    }
    await p.locator('dialog[open] [data-preset-id]:visible').first().click();
    await playing(p)
      .getByRole('heading', { name: p === a ? /Trumpet/ : /Flute/ })
      .waitFor();
    assert.equal(await playing(p).locator('.note-entry').getAttribute('data-input-method'), 'names');
    names.push((await state(p)).name);
  }
  // The next visit reuses the range chosen in the classroom picker.
  await b.goto(join);
  await practice(b).click();
  await playing(b).getByRole('heading', { name: /Flute/ }).waitFor();
  await teacher.goto(base + '/notes/');
  const toolbar = teacher.getByRole('navigation', { name: 'Class controls' });
  const send = button(teacher, 'Send to class');
  const startRound = button(teacher, 'Start round with class');
  await layout(teacher, '.suite-toolbar', 'send-activity');
  await button(teacher, 'Multi Player').click();
  assert.equal(await teacher.locator('.teacher-capability').count(), 1);
  await button(teacher, 'Options').click();
  assert.equal(await teacher.locator('.teacher-capability').count(), 1);
  await button(teacher, 'Practice').click();
  await button(teacher, 'Independent practice').click();
  await button(teacher, 'Correct Only').click();
  assert.equal((await state(a)).classMode.mode, 'lobby');
  await button(teacher, 'Choose Notes').click();
  const practiceChooser = teacher.locator('dialog.range-picker-dialog[open]');
  await button(practiceChooser, 'Orchestra instruments').click();
  await button(practiceChooser, 'Violin').click();
  await button(practiceChooser, 'Key Signature').click();
  await practiceChooser.locator('[data-preset-id="violin-starter"]').click();
  await button(practiceChooser, 'Keep this range').click();
  await teacher.getByRole('button', {name:'Independent practice', exact:true}).click();
  await teacher.getByLabel('Note range on student devices').selectOption('assigned');
  await send.click();
  await teacher.getByText('Sent to class (your range).', { exact: true }).waitFor();
  await a.getByRole('heading', { name: 'tuNotes Practice', exact: true }).waitFor();
  const sentPractice = (await state(a)).classMode.notes;
  assert.equal(sentPractice.mode, 'practice');
  assert.equal(sentPractice.pace, 'correct');
  assert.equal(sentPractice.ranges[0].source.name, 'Violin — Big 5: D');
  assert.equal(sentPractice.ranges[0].showKeySignature, true);
  assert.equal(await a.locator('.practice-view .preset-name:visible').textContent(), 'Violin — Big 5: D');
  assert((await a.locator('.practice-view .endpoint-staff .key-accidental').count()) > 0);
  assert.equal(await a.locator('.practice-mode-section button[aria-label="Correct Only"]:not(.challenge-correct-only)').getAttribute('aria-pressed'), 'true');
  await projector.getByRole('heading', {name:'tuNotes Practice',exact:true}).waitFor();
  assert.equal((await state(projector)).roster, undefined);
  await button(a, 'Begin').click();
  if (sentPractice.intro) await a.locator('.preview-start').click();
  await playing(a).getByRole('heading', { name: sentPractice.ranges[0].source.name, exact: true }).waitFor();
  // A personal choice must survive an assigned range and stay out of room state.
  const companion = playing(a).locator('.practice-companion .notes-dog');
  assert.equal(await companion.getAttribute('data-buddy'),'Percy');
  const round = (await state(a)).round;
  await companion.locator('.change-buddy').click();
  await a.locator('.buddy-picker [data-buddy=Daisy]').click();
  assert.equal(await companion.getAttribute('data-buddy'),'Daisy');
  assert.equal((await state(a)).round,round);
  assert.equal(await b.evaluate(()=>localStorage.getItem('tuno.buddy.v1')),null);
  assert(!JSON.stringify(sentPractice).includes('Percy'));
  await button(teacher, 'Eyes up').click();
  await a.getByRole('heading', { name: 'Eyes up!' }).waitFor();
  await button(teacher, 'Resume class').click();
  await a.locator('.eyes-up').waitFor({ state: 'hidden' });
  await button(teacher, 'Challenge').click();
  assert.equal(await teacher.getByLabel('Note range on student devices').inputValue(), 'assigned');
  await send.click();
  await teacher.getByText('Sent to class (your range).', { exact: true }).waitFor();
  await b.getByRole('heading', { name: 'tuNotes Challenge', exact: true }).waitFor();
  await button(b, 'Begin').waitFor();
  const personalName = await b.evaluate(
    () => JSON.parse(localStorage.getItem('tunotes:class-personal-range')).source.name,
  );
  assert.notEqual(personalName, 'Violin — Big 5: D');
  assert.equal(await b.locator('.practice-view .preset-name:visible').textContent(), 'Violin — Big 5: D');
  const assignedChallengeRound = (await state(teacher)).round;
  await teacher.getByRole('button', {name:'Independent practice', exact:true}).click();
  await teacher.getByLabel('Note range on student devices').selectOption('personal');
  await send.click();
  await teacher.getByText('Sent to class (student ranges).', { exact: true }).waitFor();
  await b.waitForURL((url) => url.pathname === '/notes/' && url.searchParams.get('launch') !== assignedChallengeRound);
  await b.getByRole('heading', { name: 'tuNotes Challenge', exact: true }).waitFor();
  await button(b, 'Begin').waitFor();
  assert.equal(await b.locator('.practice-view .preset-name:visible').textContent(), personalName);
  await teacher.goto(base + '/tune/');
  for (const [tool, label] of [
    ['tuner', 'Tuner'],
    ['tone', 'Reference tone'],
    ['metronome', 'Metronome'],
  ]) {
    await teacher
      .getByRole('navigation', { name: 'tUno tools' })
      .getByRole('link', { name: label, exact: true })
      .click();
    assert.equal(await teacher.getByLabel('Note range on student devices').isVisible(), false);
    if (tool === 'metronome') {
      await teacher.getByLabel('Tempo (BPM)', { exact: true }).fill('123');
      await teacher.getByLabel('Tempo (BPM)', { exact: true }).press('Enter');
    }
    await send.click();
    await wait(b, (tool) => window.roomView?.classMode.mode === tool, tool);
    await b.waitForURL(
      (url) => url.pathname === new URL(teacher.url()).pathname && url.searchParams.has('launch'),
    );
    await wait(b, (tool) => window.roomView?.classMode.tools?.focus === tool, tool);
    if (tool === 'metronome')
      assert.equal(await b.getByLabel('Tempo (BPM)', { exact: true }).inputValue(), '123');
    await wait(projector, tool => window.roomView?.classMode.tools?.focus === tool, tool);
    if (tool === 'metronome') assert.equal(await projector.getByLabel('Tempo (BPM)', {exact:true}).inputValue(), '123');
  }
  for (const [id,title,ranged] of [
    ['memory','Uno Says',true], ['hot-dog','Hot Dog',true],
    ['mutt-merge','Mutt Merge',false], ['yard-sweeper','Yard Sweeper',false],
  ]) {
    await teacher.goto(base + '/notes/?game=' + id);
    await teacher.getByRole('button', {name:'Independent practice', exact:true}).click();
    await send.waitFor();
    assert.equal(await teacher.getByLabel('Note range on student devices').isVisible(),ranged);
    if (ranged) await teacher.getByLabel('Note range on student devices').selectOption('assigned');
    if (id === 'mutt-merge') await button(teacher,'4×4').click();
    if (id === 'hot-dog') await teacher.getByLabel('Players',{exact:true}).selectOption('3');
    if (id === 'yard-sweeper') await teacher.getByLabel('Difficulty').selectOption('Hard');
    await send.click();
    await projector.getByRole('heading',{name:title,exact:true}).waitFor();
    assert.equal((await state(projector)).roster,undefined);
    for (const p of [a,b]) {
      await p.waitForURL(url => url.searchParams.get('game') === id && url.searchParams.has('launch'));
      await p.getByRole('heading',{name:title,exact:true}).waitFor();
      if (id === 'hot-dog') assert.equal(await p.getByLabel('Players',{exact:true}).inputValue(),'3');
      if (id === 'mutt-merge') assert.equal(await button(p,'4×4').getAttribute('aria-pressed'),'true');
      if (id === 'yard-sweeper') assert.equal(await p.getByLabel('Difficulty').inputValue(),'Hard');
    }
    if (ranged) {
      const before = (await state(teacher)).round;
      await teacher.getByRole('button', {name:'Independent practice', exact:true}).click();
      await teacher.getByLabel('Note range on student devices').selectOption('personal');
      await send.click();
      await a.waitForURL(url => url.searchParams.get('game') === id && url.searchParams.get('launch') !== before);
      const selector = id === 'memory' ? '#memory-preset-name' : '.relay-selection';
      for (const p of [a,b]) {
        const own = await p.evaluate(()=>JSON.parse(localStorage.getItem('tunotes:class-personal-range')).source.name);
        await p.waitForFunction(([sel,name])=>document.querySelector(sel)?.textContent.includes(name),[selector,own]);
      }
    }
    let progress;
    if (id === 'memory') {
      await button(a,'Start game').click();
      await a.locator('.memory-view[data-phase="response"]').waitFor();
      progress = a.locator('.memory-time');
    } else if (id === 'hot-dog') {
      await button(a,'Start Relay').click();
      await a.locator('.relay-play .relay-beats').filter({hasText:/[1-4]/}).waitFor();
      progress = a.locator('.relay-beats');
    } else if (id === 'yard-sweeper') {
      await a.getByRole('gridcell').first().click();
      progress = a.getByRole('timer',{includeHidden:true});
    }
    await button(teacher,'Eyes up').click();
    await a.getByRole('heading',{name:'Eyes up!'}).waitFor();
    if (progress) {
      const frozen = await progress.textContent();
      await a.waitForTimeout(1250);
      assert.equal(await progress.textContent(),frozen,id+' stays paused');
      await button(teacher,'Resume class').click();
      await a.waitForFunction(([sel,value])=>document.querySelector(sel)?.textContent !== value,
        [{memory:'.memory-time','hot-dog':'.relay-beats','yard-sweeper':'[role="timer"]'}[id],frozen]);
    } else {
      await button(teacher,'Resume class').click();
    }
    await a.locator('.eyes-up').waitFor({state:'hidden'});
  }
  await teacher.goto(base + '/notes/?game=yard-guard');
  await button(teacher,'Choose notes').click();
  const chooser = teacher.locator('dialog.range-picker-dialog[open]');
  await button(chooser,'Vocal').click();
  await button(chooser,'Alto').click();
  await chooser.locator('[data-preset-id="vocal-alto-uil-1-f"]').click();
  await teacher.getByRole('button',{name:/^Input method:/}).click();
  const inputDialog = teacher.getByRole('dialog',{name:'Answer with'});
  await button(inputDialog,'Solfège').click();
  await button(inputDialog,'Movable Do').click();
  await button(inputDialog,'Close input options').click();
  const share = button(teacher, 'Share activity');
  await teacher.locator('.suite-menu > summary').click();
  await teacher.locator('.teacher-share summary').click();
  await share.click();
  await wait(teacher, () => document.querySelector('.activity-share-url')?.value);
  const url = await teacher.getByRole('textbox', { name: 'Activity link', includeHidden: true }).inputValue();
  await button(teacher, 'Close').click();
  await teacher.locator('.suite-menu > summary').click();
  const solo = await page();
  await solo.goto(url);
  await button(solo, 'Input method: Solfège, Movable Do').waitFor();
  await button(solo, 'Start game').click();
  await solo.close();
  const own = await Promise.all(
    [a, b].map((p) =>
      p.evaluate(() => JSON.parse(localStorage.getItem('tunotes:class-personal-range')).source.name),
    ),
  );
  assert.notEqual(...own);
  let lastRound = (await state(teacher)).round;
  for (const policy of ['personal', 'assigned', 'personal']) {
    await teacher.getByRole('button', {name:'Independent practice', exact:true}).click();
    await teacher.getByLabel('Note range on student devices').selectOption(policy);
    await button(teacher, 'Send to class').click();
    await wait(teacher, (id) => roomView.round !== id, lastRound);
    const current = await state(teacher);
    lastRound = current.round;
    for (const [i, p] of [a, b].entries()) {
      await p.waitForURL('**/notes/?game=yard-guard&launch=' + lastRound);
      if (policy === 'assigned') {
        await button(p,'Input method: Solfège, Movable Do').waitFor();
        assert.equal(current.classMode.yard.range.source.id,'vocal-alto-uil-1-f');
      }
      const title = p.locator('#yard-guard-preset-name');
      await title.waitFor();
      assert.equal(
        await title.innerText(),
        policy === 'assigned' ? current.classMode.yard.range.source.name : own[i],
      );
      await button(p, 'Start game').click();
    }
  }
  await projector.getByRole('heading', { name: 'Yard Guard' }).waitFor();
  const documentId = await a.evaluate(() => {
    window.marker = crypto.randomUUID();
    roomSocket.close();
    return window.marker;
  });
  await wait(a, () => roomSocket.readyState === WebSocket.OPEN);
  assert.equal(await a.evaluate(() => window.marker), documentId);
  assert.equal((await state(a)).name, names[0]);
  await button(teacher, 'Eyes up').click();
  await a.getByRole('dialog', { name: 'Eyes up!' }).waitFor();
  const yardTime = await a.locator('.yard-hud-timer').textContent();
  const prompt = 'Look at your teacher';
  await a.getByRole('dialog', { name: 'Eyes up!' }).getByText(prompt, { exact: true }).waitFor();
  const displayPause = projector.getByRole('dialog', { name: 'Eyes up!' });
  await displayPause.waitFor();
  assert.equal(await displayPause.getByText(prompt, { exact: true }).count(), 0);
  const displayArt = await displayPause.locator('img').getAttribute('src');
  assert.equal(await a.locator('.eyes-up img').getAttribute('src'), displayArt + '#look-up');
  await layout(a, '.eyes-up', 'student-eyes-up');
  await layout(projector, '.eyes-up', 'projector-eyes-up');
  await new Promise((r) => setTimeout(r, 1200));
  assert.equal(await a.locator('.yard-hud-timer').textContent(), yardTime);
  const late = await page();
  await late.goto(base);
  await late.evaluate(() => {
    localStorage.setItem('tunotes:input-instrument', 'violin');
    localStorage.setItem('tuno.theme.v1', 'wonderland');
  });
  await late.goto(join);
  await late.getByRole('heading', { name: 'Eyes up!' }).waitFor();
  assert.equal(await late.locator('.yard-guard-view,.range-picker-dialog').count(), 0);
  const costume = (p) => p.locator('.eyes-up-portrait').evaluate(
    (portrait) => getComputedStyle(portrait, '::after').backgroundImage,
  );
  assert.equal(await late.locator('html').getAttribute('data-theme'), 'wonderland');
  // The legacy fireside preference resolves to Christmas Blanket.
  assert.equal(await a.locator('html').getAttribute('data-theme'), 'wonderland');
  const [fireside, wonderland, sunny] = await Promise.all([costume(a), costume(late), costume(b)]);
  assert.notEqual(wonderland, 'none');
  assert.equal(fireside, wonderland);
  assert.equal(sunny, 'none');
  await reject(b, { action: 'resume' });
  await reject(projector, { action: 'launch', activity: 'rhythm' });
  assert.equal((await state(b)).roster, undefined);
  assert.equal((await state(projector)).name, undefined);
  await button(teacher, 'Resume class').click();
  await a.locator('.eyes-up').waitFor({ state: 'hidden' });
  assert.equal(await a.evaluate(() => window.marker), documentId);
  await button(late, 'Choose range').click();
  await late.getByRole('heading', { name: 'Violin presets' }).waitFor();
  await button(teacher, 'Eyes up').click();
  await teacher.getByRole('link', { name: 'tUno home', exact: true }).first().click();
  await teacher.getByRole('link', { name: /Uno234.*Counting Practice/ }).click();
  await button(teacher, 'Start round with class').click();
  await teacher.getByText('0 of 3 submitted', { exact: true }).waitFor();
  for (const [i, p] of [a, b].entries()) {
    await p.locator('.count-slot').first().click();
    await p.keyboard.press(String(i + 1));
    await button(p, 'Submit').click();
    await p.getByText('Received by teacher', { exact: true }).waitFor();
  }
  await button(teacher, names[0] + ' · × Incorrect').click();
  await button(teacher, 'Show on projector').click();
  await wait(projector, () => roomView.projected.kind === 'answer');
  const published = (await state(projector)).projected;
  await button(teacher, names[1] + ' · × Incorrect').click();
  await wait(teacher, (n) => roomView.preview.name === n, names[1]);
  assert.deepEqual((await state(projector)).projected, published);
  await layout(teacher, '.teacher-toolbar', 'uno234-teacher');
  await teacher.locator('summary').filter({ hasText: 'Timer' }).click();
  await button(teacher, '30 sec').click();
  await a.locator('.count-slot').first().click();
  await a.keyboard.press('3');
  await button(teacher, 'Eyes up').click();
  await wait(teacher, () => roomView.classMode.remainingMs > 0);
  const remaining = (await state(teacher)).classMode.remainingMs;
  await a.reload();
  await a.getByRole('heading', { name: 'Eyes up!' }).waitFor();
  await new Promise((r) => setTimeout(r, 1250));
  await button(teacher, 'Resume class').click();
  await wait(a, () => roomView.deadline && document.querySelector('.count-slot')?.textContent === '3');
  const resumed = await state(a);
  assert(Math.abs(resumed.deadline - resumed.now - remaining) < 200);
  assert.equal(resumed.name, names[0]);
  await button(teacher, 'Close submissions').click();
  await button(teacher, 'Start next round').click();
  await button(teacher.getByRole('dialog'), 'Start next round').click();
  await teacher.getByText('0 of 3 submitted', { exact: true }).waitFor();
  // Sending a replacement from another suite page needs explicit closure while work is open.
  await teacher.goto(base + '/notes/?game=yard-guard');
  await teacher.getByRole('button', {name:'Independent practice', exact:true}).click();
  await teacher.getByLabel('Note range on student devices').selectOption('assigned');
  await teacher.getByRole('button', {name:'Independent practice', exact:true}).click();
  await teacher.getByRole('button', {name:'Send to class', exact:true}).click();
  await button(teacher, 'Cancel').click();
  assert.equal((await state(a)).open, true);
  await button(teacher, 'Send to class').click();
  await button(teacher, 'Send activity').click();
  await button(late, 'Start game').click();
  assert.equal(await late.evaluate(() => localStorage.getItem('tunotes:class-personal-range')), null);
  await reject(teacher, {
    action: 'launch',
    activity: 'challenge',
    rangePolicy: 'assigned',
    settings: sentPractice,
  });
  await reject(teacher, { action: 'launch', activity: 'unknown' });
  await reject(teacher, { action: 'launch', activity: 'yard-guard', rangePolicy: 'assigned', settings: {} });
  await teacher.locator('.suite-menu > summary').click();
  await teacher.getByLabel('Practice notes in lobby').uncheck();
  await wait(teacher, () => roomView.classMode.warmup === false);
  await button(teacher, 'End class').click();
  await teacher.getByRole('dialog', {name:'End this class?'}).getByRole('button',{name:'End class'}).click();
  await a.getByText('Class has ended. You can finish your current activity.', { exact: true }).waitFor();
  assert.equal(await a.evaluate(() => localStorage.getItem('tunotes:yard-guard-settings')), soloPreference);
  await teacher.goto(base + '/class');
  await button(teacher, 'Start class').click();
  await teacher.locator('.suite-toolbar').waitFor();
  assert.equal((await state(teacher)).classMode.warmup, false);
  await button(teacher, 'End class').click();
  await teacher.getByRole('dialog', {name:'End this class?'}).getByRole('button',{name:'End class'}).click();
  await teacher.getByText('Class has ended', { exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log(
    'Class rehearsal passed: lobby, personal/assigned/personal, pause, late join, reconnect, frozen countdown, private preview, projection, next rhythm and end.',
  );
} finally {
  await browser.close();
}
