// Local multi-window rehearsal and pixel specimens. No classroom server.
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { viewportProfiles } from '../scripts/viewport-profiles.mjs';
import { spelling } from '../src/apps/tunotes/domain/notation.ts';
import { setup, round, seek, hybridScenes } from './scenes.ts';
import { replayParallel } from './parallel.ts';
import { serve } from './serve.mjs';
const output = process.argv[2] || 'lab/results/studio';
for (const d of ['screens', 'sessions', 'themes', 'devices', 'transitions'])
  mkdirSync(output + '/' + d, { recursive: true });
const server = await serve(0),
  browser = await chromium.launch(),
  context = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' });
const url = 'http://127.0.0.1:' + server.address().port,
  errors = [];
context.setDefaultTimeout(6500);
context.on('request', (r) => {
  if (new URL(r.url()).origin !== url) errors.push(r.url());
});
context.on('page', (p) =>
  p.on('pageerror', (e) => {
    errors.push(e.message);
    console.error(e.stack);
  }),
);
await context.addInitScript(() => {
  window.audioCount = 0;
  window.AudioContext = class extends AudioContext {
    constructor(...args) {
      super(...args);
      window.audioCount++;
    }
  };
});
const p = await context.newPage(),
  select = (id, v) => p.selectOption('#' + id, v),
  click = (id) => p.click('#' + id);
async function pop(role) {
  await p.getByRole('button', { name: role, exact: true }).click();
  const [q] = await Promise.all([p.waitForEvent('popup'), click('popup')]);
  await q.waitForSelector('.studio-stage');
  await q.setViewportSize({ width: 1920, height: 1080 });
  return q;
}
async function shot(q, path) {
  await q.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(Array.from(document.images, (i) => i.decode()));
  });
  await q.screenshot({ path: output + '/' + path + '.png', animations: 'disabled' });
}
async function fit(q, label) {
  const info = await q.evaluate(() => {
    const rect = (e) => {
      const { x, y, width, height } = e.getBoundingClientRect();
      return { x, y, width, height };
    };
    const targets = [
      ...document.querySelectorAll('.answer,.fingering-valve,#chart svg,.fingering-open'),
    ].filter((e) => e.checkVisibility());
    const boxes = targets.map(rect);
    const bad = boxes.filter(
      (r) =>
        r.x < -0.5 ||
        r.y < -0.5 ||
        r.x + r.width > innerWidth + 0.5 ||
        r.y + r.height > innerHeight + 0.5 ||
        r.height < 30,
    );
    return {
      width: innerWidth,
      height: innerHeight,
      n: targets.length,
      staff: rect(document.querySelector('#chart svg')).height,
      bad,
    };
  });
  if (info.n < 4 || info.bad.length || info.staff < 72) errors.push({ label, info });
  console.log(
    label,
    info.width + '×' + info.height,
    info.n,
    'targets, staff',
    Math.floor(info.staff),
    'px',
    info.bad.length ? 'FAIL' : 'OK',
  );
}
try {
  await p.goto(url + '/studio');
  const student = await pop('Student'),
    board = await pop('Projector'),
    desk = await pop('Teacher');
  await shot(desk, 'screens/Teacher-setup');
  await desk.selectOption('#count', '4');
  assert.equal(await board.locator('.lane').count(), 4);
  await desk.selectOption('#count', '6');
  await desk.click('#shuffle');
  await desk.click('#balance');
  assert.equal(await desk.inputValue('#method'), 'Proficiency');
  await desk.selectOption('#method', 'Preference');
  await student.click('#pick2');
  assert.match(await student.innerText('.identity'), /Trooper/);
  await student.click('#pick1');
  assert.equal(await student.getAttribute('.pitch-dog', 'data-buddy'), 'Daisy');
  await p.reload();
  await p.waitForSelector('iframe');
  await Promise.all([student, desk, board].map((q) => (q.isClosed() ? undefined : q.close())));
  const s = await pop('Student'),
    wall = await pop('Projector'),
    t = await pop('Teacher');
  await p.getByRole('button', { name: 'Student', exact: true }).click();
  await shot(p, 'screens/Workbench');
  await select('design', 'mix');
  await s.waitForSelector('.team-device.A');
  await wall.waitForSelector('.wall.C');
  await select('design', 'A');
  for (const format of ['Relay', 'Hybrid']) {
    await select('format', format);
    const model = round({ ...setup, format });
    seek(model, 'Your turn');
    const answer = spelling(model.human.p.range.pool[model.attempts.find((a) => a.human).index]);
    await t.click('#go');
    await s.waitForSelector('.soon');
    await t.click('#go');
    assert.equal(await p.innerText('#play'), 'Resume');
    await t.click('#go');
    await s.waitForSelector('.onair');
    await s
      .locator('button[aria-label="' + answer + '"]:visible')
      .first()
      .click();
    await s.getByText('Correct!', { exact: true }).last().waitFor();
    await click('play');
    assert.equal(await s.innerText('.beatstrip .hit'), await wall.innerText('.beatstrip .hit'));
    assert.equal(await t.evaluate(() => window.audioCount), 0);
    assert.equal(await wall.evaluate(() => window.audioCount), 0);
    assert.equal(await s.evaluate(() => window.audioCount), 0);
    assert.equal(await p.evaluate(() => window.audioCount), format === 'Relay' ? 1 : 2);
    const [dl] = await Promise.all([p.waitForEvent('download'), click('save')]);
    const raw = readFileSync(await dl.path(), 'utf8'),
      data = JSON.parse(raw);
    writeFileSync(output + '/sessions/' + format + '.json', raw);
    assert.equal(data.personal.length, 1);
    assert.equal(replayParallel(data.recording).human.scores.play.correct, 1);
    console.log(format, 'real answer, pause/resume, one audio owner and replay passed');
  }
  await select('scene', 'Your turn');
  await click('play');
  await s
    .locator('#notify')
    .getByText('Time expired', { exact: true })
    .or(s.locator('#notify').filter({ hasText: 'Time expired' }))
    .first()
    .waitFor();
  await click('play');
  await t.setViewportSize({ width: 1366, height: 650 });
  await select('scene', 'Survive');
  await shot(t, 'screens/Teacher-live');
  t.once('dialog', (d) => d.accept());
  await t.click('#finish');
  assert.match(await s.innerText('main'), /Round stopped/i);
  await t.click('#mix');
  await t.close();
  // Back to the reference seed and initial round for the matched board.
  await click('setup');
  await click('apply');
  await select('scene', 'Practice');
  const staff = await s.getAttribute('#chart svg', 'aria-label');
  await select('design', 'B');
  assert.equal(await s.getAttribute('#chart svg', 'aria-label'), staff);
  await select('design', 'A');
  await click('play');
  await s.locator('.answer:enabled').first().click();
  await s.waitForFunction(() => document.querySelector('#notify').textContent.match(/Correct|Try/));
  await click('play');
  await click('skip');
  assert.ok(await p.isDisabled('#skip'));
  for (const d of 'ABC') {
    await select('design', d);
    await select('format', 'Relay');
    for (const scene of ['Join', 'Waiting', 'Your turn', 'In play', 'Loss']) {
      await select('scene', scene);
      await shot(scene === 'In play' ? wall : s, 'screens/' + d + '-' + scene.replaceAll(' ', '-'));
    }
    await select('format', 'Hybrid');
    await select('scene', 'Showdown');
    await shot(wall, 'screens/' + d + '-Showdown');
  }
  await select('design', 'A');
  for (const scene of [
    'Practice',
    'Approaching',
    'Up next',
    'Your turn',
    'Correct',
    'Wrong note',
    'Timeout',
    ...hybridScenes,
    'Win',
    'Loss',
  ]) {
    await select('scene', scene);
    assert.equal(await p.inputValue('#scene'), scene);
    assert.ok(await p.isDisabled('#save'));
    await shot(s, 'transitions/' + scene.replaceAll(' ', '-'));
  }
  for (const theme of ['sunny', 'under', 'wonderland', 'classic']) {
    await select('theme', theme);
    await select('scene', 'Your turn');
    await shot(s, 'themes/' + theme + '-music');
    await select('scene', 'In play');
    await shot(wall, 'themes/' + theme + '-score');
  }
  await select('theme', 'sunny');
  await select('scene', 'Your turn');
  for (const { id, viewport } of [
    ...viewportProfiles,
    { id: 'laptop', viewport: { width: 1366, height: 768 } },
  ]) {
    await s.setViewportSize(viewport);
    for (const d of 'ABC') {
      await select('design', d);
      await shot(s, 'devices/' + id + '-' + d);
      await fit(s, id + ' ' + d);
    }
  }
  await select('design', 'A');
  await click('setup');
  await select('input', 'tuba-3');
  await click('apply');
  await select('scene', 'Practice');
  for (const viewport of [
    { width: 1366, height: 650 },
    { width: 844, height: 390 },
    { width: 390, height: 844 },
  ]) {
    await s.setViewportSize(viewport);
    for (let i = 0; i < 3; i++) {
      const grip = await s.getAttribute('.note-entry', 'data-grip-position');
      await shot(s, 'devices/grip-' + viewport.width + '-' + grip);
      await fit(s, 'Tuba ' + grip);
      await s.click('.fingering-move');
    }
  }
  await select('scene', 'Recovery earned');
  assert.match(await s.innerText('#prompt'), /Return earned/);
  await select('scene', 'Doghouse');
  const recovery = round({ ...setup, format: 'Hybrid' });
  assert.ok(seek(recovery, 'Doghouse'));
  await click('play');
  for (let i = 0; i < 3; i++) {
    const pitch = recovery.human.game.pitch;
    await s
      .locator('button[aria-label="' + spelling(pitch) + '"]:visible')
      .first()
      .click();
    recovery.act({ kind: 'practice', answer: pitch });
  }
  await s.locator('#prompt').filter({ hasText: 'Return earned' }).waitFor();
  await s.locator('#hint').filter({ hasText: 'Guaranteed return' }).waitFor();
  await s.waitForSelector('.onair');
  await click('play');
  console.log('Doghouse submissions, qualification, admission and guaranteed opening passed');
  await select('scene', 'Returning');
  assert.match(await s.innerText('#hint'), /Guaranteed/);
  await select('scene', 'Doghouse');
  assert.ok(await p.isDisabled('#skip'));
  await select('scene', 'Sidelines');
  await click('play');
  await s.locator('#cheers button').first().click();
  assert.ok(await s.locator('#cheers button').first().isDisabled());
  await click('play');
  await select('scene', 'Join');
  await click('setup');
  await select('size', '64');
  await select('buddy', 'Ollie');
  await click('apply');
  assert.equal(await s.getAttribute('.pitch-dog', 'data-buddy'), 'Ollie');
  await select('scene', 'Your turn');
  await shot(s, 'devices/Ollie');
  await s.setViewportSize({ width: 1366, height: 768 });
  for (const buddy of ['Uno', 'Percy', 'Trooper', 'Daisy', 'Ollie']) {
    await click('setup');
    await select('buddy', buddy);
    await click('apply');
    for (const [scene, pose] of [
      ['Waiting', 'sleep'],
      ['Approaching', 'wag'],
      ['Your turn', 'beg'],
      ['Recovery earned', 'happy'],
    ]) {
      await select('scene', scene);
      if ((await p.inputValue('#scene')) === 'Join') throw Error('Unavailable ' + buddy + ' ' + scene);
      assert.equal(await s.getAttribute('.pitch-dog', 'data-pose'), pose);
      await shot(s, 'transitions/' + buddy + '-' + pose);
    }
  }
  await select('format', 'Relay');
  await click('setup');
  await select('double', 'Double points');
  await click('apply');
  await select('scene', 'Final minute');
  assert.match(await wall.innerText('#phase'), /2×/);
  await shot(wall, 'screens/Double');
  await select('scene', 'Join');
  await click('setup');
  await select('size', '15');
  await click('apply');
  await select('scene', 'Your turn');
  await fit(s, 'Sectional');
  assert.deepEqual(errors, []);
  console.log('All studio checks passed');
} finally {
  console.log('Errors', JSON.stringify(errors).slice(0, 1400));
  await browser.close();
  server.close();
}
