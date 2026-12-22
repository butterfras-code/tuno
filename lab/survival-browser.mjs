// Real UI submissions in a local, real-time rehearsal. The engine mirror supplies
// the automated tester's answer key only. Never inject state into the studio.
import { chromium } from 'playwright';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import { spelling } from '../src/apps/tunotes/domain/notation.ts';
import { setup, round, seek, survivalScenes } from './scenes.ts';
import { replayParallel } from './parallel.ts';
import { serve } from './serve.mjs';

const out = process.argv[2] ?? 'lab/results/yard';
for (const dir of ['screens', 'clips', 'devices', 'sessions'])
  mkdirSync(out + '/' + dir, { recursive: true });
const scratch = mkdtempSync(tmpdir() + '/survival-');
const server = await serve(0),
  url = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch(),
  errors = [];
async function studio(record) {
  const ctx = await browser.newContext(
    record
      ? { recordVideo: { dir: scratch, size: { width: 1280, height: 720 } } }
      : { reducedMotion: 'reduce' },
  );
  ctx.setDefaultTimeout(9000);
  ctx.on('request', (r) => {
    if (new URL(r.url()).origin !== url) errors.push(r.url());
  });
  ctx.on('page', (page) =>
    page.on('pageerror', (e) => {
      console.error(e);
      errors.push(e.message);
    }),
  );
  await ctx.addInitScript(() => {
    window.clocks = [];
    window.AudioContext = class extends AudioContext {
      constructor(...args) {
        super(...args);
        window.clocks.push(this);
      }
    };
  });
  const host = await ctx.newPage();
  await host.goto(url + '/studio');
  await host.frameLocator('iframe').locator('.studio-stage').waitFor();
  assert.equal(await host.inputValue('#format'), 'Team Survival');
  const role = (name) => host.getByRole('button', { name, exact: true }).click();
  async function pop(name) {
    await role(name);
    const [q] = await Promise.all([host.waitForEvent('popup'), host.click('#popup')]);
    await q.waitForSelector('.studio-stage');
    await q.setViewportSize({ width: 1280, height: 720 });
    return q;
  }
  const student = await pop('Student'),
    wall = await pop('Projector'),
    desk = await pop('Teacher');
  await role('Student');
  return { ctx, host, student, wall, desk };
}
async function shot(page, name) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((i) => i.decode().catch(() => {})));
  });
  await page.screenshot({ path: out + '/' + name + '.png' });
}
async function real() {
  const { ctx, host, student: s, wall, desk } = await studio(true);
  const mirror = round({ ...setup, format: 'Team Survival' });
  assert.ok(seek(mirror, 'Your turn'));
  const pitch = () => spelling(mirror.human.p.range.pool[mirror.attempts.find((t) => t.human).index]);
  const wrong = (name) => (name === 'A' ? 'C' : 'A');
  const submit = (name) =>
    s
      .locator('button[aria-label="' + name + '"]:visible')
      .first()
      .click();
  await host.click('#play');
  await s.waitForSelector('.soon');
  await desk.click('#go');
  const frozen = await wall.innerText('#stopwatch');
  await host.waitForTimeout(1150);
  assert.equal(await wall.innerText('#stopwatch'), frozen);
  assert.equal(await desk.innerText('#go'), 'Resume');
  await desk.click('#go');
  await s.waitForSelector('.onair');
  await shot(s, 'screens/01-opening');
  const miss = wrong(pitch());
  await submit(miss);
  mirror.act({ kind: 'answer', turn: mirror.turn, answer: miss });
  await s.waitForSelector('.kennel .practice-labels');
  assert.equal(await host.isDisabled('#skip'), true);
  await shot(s, 'screens/02-entry');
  for (let i = 0; i < 5; i++) {
    const note = mirror.human.game.pitch;
    if (i === 1) {
      await submit(wrong(spelling(note)));
      mirror.act({ kind: 'practice', answer: { letter: wrong(spelling(note)), accidental: 0 } });
      await s.waitForSelector('.answer-feedback tspan');
      assert.equal(await s.locator('#steps .done').count(), 1);
      await shot(s, 'screens/03-correction');
    }
    if (i === 4) {
      await shot(s, 'screens/05-final-note');
      mirror.advance(13100);
      await wall.waitForFunction(() => document.querySelector('#stopwatch').textContent === '4:47');
    }
    await s.waitForTimeout(i === 4 ? 180 : 960);
    await submit(spelling(note));
    assert.ok(mirror.act({ kind: 'practice', answer: note }));
    if (i === 2) await shot(s, 'screens/04-progress');
  }
  await s.waitForSelector('dialog.bonus-stage');
  const start = Date.now();
  assert.equal(await wall.locator('dialog').count(), 0);
  assert.equal(await desk.locator('dialog').count(), 0);
  assert.equal(await s.locator('.answer:visible').count(), 0);
  await s.waitForTimeout(930);
  await shot(s, 'screens/06-earned');
  assert.equal(await wall.locator('.beatstrip .hit').count(), 1);
  await s.waitForFunction(() => !document.querySelector('dialog.bonus-stage'));
  console.log('Reward shown for', Date.now() - start, 'ms');
  assert.ok(Date.now() - start > 2650 && Date.now() - start < 3450);
  await shot(s, 'screens/07-saved');
  await s.waitForSelector('.soon');
  await shot(s, 'screens/08-next');
  await s.waitForSelector('.onair');
  await shot(s, 'screens/09-return');
  mirror.advance(21000);
  await s.waitForTimeout(620);
  await submit(pitch());
  await s.waitForFunction(() => document.querySelector('#prompt').textContent === 'Correct!');
  await shot(s, 'screens/10-point');
  await host.click('#play');
  assert.deepEqual(
    await Promise.all(
      [host, s, wall, desk].map((q) => q.evaluate(() => window.clocks.map((c) => c.state))),
    ),
    [['running'], [], [], []],
  );
  const [download] = await Promise.all([host.waitForEvent('download'), host.click('#save')]);
  const file = out + '/sessions/automated-student.json';
  await download.saveAs(file);
  const data = JSON.parse(readFileSync(file));
  assert.deepEqual(
    data.personal.map((op) => op.correct),
    [false, true],
  );
  assert.equal(data.recoveries[0].opened, 21000);
  assert.equal(data.humanLog.filter((e) => e.text === 'Recovery ✓').length, 5);
  assert.deepEqual(
    JSON.parse(JSON.stringify(replayParallel(data.recording).human.cycles)),
    data.recoveries,
  );
  console.log(
    'One running host AudioContext, one pulse, teacher pause and resume, mistake, retry, five correct, automatic dismissal, return, team point and replay passed.',
  );
  const clips = [s.video(), wall.video()];
  await ctx.close();
  await clips[0].saveAs(out + '/clips/Student.webm');
  await clips[1].saveAs(out + '/clips/Projector.webm');
}
async function scenes() {
  const { ctx, host, student: s, wall, desk } = await studio(false);
  const jump = async (name) => {
    await host.selectOption('#scene', name);
    assert.equal(await host.inputValue('#scene'), name);
  };
  await wall.setViewportSize({ width: 1920, height: 1080 });
  await desk.setViewportSize({ width: 1366, height: 768 });
  await shot(host, 'screens/Studio');
  for (const name of [
    'Waiting',
    'Approaching',
    'Your turn',
    'Correct',
    'Wrong note',
    'Timeout',
    ...survivalScenes,
    'Win',
    'Loss',
    'In play',
  ]) {
    await jump(name);
    await shot(s, 'screens/Scene-' + name.replaceAll(' ', '-'));
    if (name === 'Celebration') {
      assert.equal(await s.locator('.bonus-stage.still').count(), 1);
      assert.equal(
        await s.locator('.sprinkles').evaluate((n) => n.getAnimations({ subtree: true }).length),
        0,
      );
      await s.click('.bonus-stage button');
      assert.equal(await s.locator('.bonus-stage').count(), 0);
      await jump('Waiting');
      await jump('Celebration');
      await host.click('#play');
      await s.waitForSelector('.soon');
      assert.equal(await s.locator('.bonus-stage').count(), 0);
      await host.click('#play');
      console.log('Early dismissal and cue interruption passed');
    }
    if (name === 'Sidelines') {
      await host.click('#play');
      await s.click('#cheers button:first-child');
      await host.click('#play');
      assert.doesNotMatch(await wall.innerText('main'), /Bravo|Doghouse|recovery/i);
      assert.equal(await s.locator('.answer:visible').count(), 0);
    }
    if (['Time limit', 'In play', 'Last teammate'].includes(name)) {
      await shot(wall, 'screens/Wall-' + name.replaceAll(' ', '-'));
      await shot(desk, 'screens/Desk-' + name.replaceAll(' ', '-'));
    }
  }
  for (const [width, height] of [
    [1920, 1080],
    [1366, 768],
    [1366, 650],
    [1280, 720],
    [820, 1180],
    [390, 844],
    [844, 390],
  ]) {
    await s.setViewportSize({ width, height });
    for (const scene of ['Your turn', 'Partial recovery', 'Celebration']) {
      await jump(scene);
      await shot(s, 'devices/' + width + 'x' + height + '-' + scene.replaceAll(' ', '-'));
      const report = await s.evaluate(() => {
        const controls = [
          ...document.querySelectorAll(
            '#chart svg,.answer,.bonus-stage button,.fingering-valve,.fingering-open',
          ),
        ].filter((e) => e.checkVisibility());
        const invalid = controls.filter((e) => {
          const r = e.getBoundingClientRect();
          return (
            r.x < -0.5 ||
            r.y < -0.5 ||
            r.right > innerWidth + 0.5 ||
            r.bottom > innerHeight + 0.5 ||
            r.height < 30
          );
        });
        return [controls.length, invalid.length];
      });
      console.log(width, height, scene, report);
      assert.ok(report[0] >= (scene === 'Celebration' ? 1 : 4) && !report[1]);
    }
  }
  await host.click('#setup');
  await host.selectOption('#input', 'tuba-3');
  await host.click('#apply');
  await jump('Final question');
  for (let i = 0; i < 3 && (await s.getAttribute('.note-entry', 'data-grip-position')) !== 'right'; i++)
    await s.click('.fingering-move');
  assert.equal(await s.getAttribute('.note-entry', 'data-grip-position'), 'right');
  const grip = await s
    .locator('.fingering-valve:visible,.fingering-open:visible')
    .evaluateAll((es) => es.map((e) => e.getBoundingClientRect().toJSON()));
  console.log(
    'Right grip',
    grip.map((r) => [r.x, r.y, r.width, r.height]),
  );
  assert.ok(
    grip.length >= 4 &&
      grip.every((r) => r.x >= 422 && r.right <= 845 && r.bottom <= 391 && r.y >= 0 && r.height >= 32) &&
      Math.max(...grip.map((r) => r.right)) > 770,
  );
  await shot(s, 'devices/Tuba-right');
  await ctx.close();
}
try {
  await real();
  await scenes();
  assert.deepEqual(errors, []);
  console.log('All Survival studio checks passed');
} finally {
  await browser.close();
  server.close();
  rmSync(scratch, { recursive: true, force: true });
}
