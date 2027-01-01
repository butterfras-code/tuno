// The visible words on the class pages, measured against the pixels actually painted behind it.
// Official build and local Wrangler. Christmas Blanket by default; TUNO_THEMES=sunny,under,... for others.
import { reviewScreenshot } from '../scripts/verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { chromium, firefox } from '../scripts/test-browsers.mjs';
import { primaryViewports } from '../scripts/viewport-profiles.mjs';
import { normalizePreset } from '../src/apps/tunotes/domain/presets.ts';
import { keySignature } from '../src/apps/tunotes/domain/notation.ts';
import { defaultTimed } from '../src/apps/tunotes/engine/challenge.ts';
import { captureRange } from '../src/apps/tunotes/sharing.ts';
import { lowContrastText } from './contrast.mjs';

const base = process.env.CLASSROOM_URL ?? 'http://localhost:8787';
const engine = process.env.TUNO_BROWSER || 'chromium';
const themes = (process.env.TUNO_THEMES || 'wonderland').split(',');
const output = new URL(`../dist/validation/seasonal-contrast-${engine}/`, import.meta.url);
await mkdir(output, { recursive: true });
// One recorded example of every activity a class can open.
const baseline = JSON.parse(await readFile(new URL('../tests/fixtures/classroom/baseline-82e9a5a.json', import.meta.url), 'utf8'));
const browser = await ({ chromium, firefox })[engine].launch();
const btn = (page, name) => page.getByRole('button', { name, exact: true });
const range = captureRange(normalizePreset({ id: 'contrast', name: 'First notes', clef: 'treble', range: ['C4', 'C5'], content: 'lines-and-spaces', key: keySignature('C'), accidentals: 'key-only' }), true, false);
const settings = (mode, rules = defaultTimed) => ({ mode, ranges: [range], pace: 'instant', intro: false, rules, format: 'turns' });
const errors = [], failures = [];
let screens = 0;

async function seat() {
  const context = await browser.newContext({ viewport: { width: 1366, height: 650 }, reducedMotion: 'reduce' });
  await context.addInitScript(() => {
    window.WebSocket = class extends WebSocket { constructor(...args) { super(...args); window.socket = this; this.addEventListener('message', event => {
      const data = JSON.parse(event.data); if (data.role) window.view = data; if (data.error) window.rejected = data.error;
    }); } };
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  return page;
}
async function inspect(page, name) {
  for (const theme of themes) {
    await page.evaluate(id => { localStorage.setItem('tuno.theme.v1', id); window.dispatchEvent(new StorageEvent('storage', { key: 'tuno.theme.v1', newValue: id })); }, theme);
    for (const { id: size, viewport } of primaryViewports) {
      await page.setViewportSize(viewport);
      await page.waitForTimeout(250);
      await reviewScreenshot(page, { path: new URL(`${theme}-${name}-${size}.png`, output).pathname });
      const { checked, low } = await lowContrastText(page);
      assert.ok(checked, `${name} ${size}: no text measured`);
      screens++;
      for (const item of low) failures.push({ theme, screen: name, size, ...item });
    }
  }
  await page.setViewportSize({ width: 1366, height: 650 });
}


/** Each group of pages has a class of its own, so the groups can run side by side. */
async function room() {
  const [teacher, student, projector] = await Promise.all([seat(), seat(), seat()]);
  await teacher.goto(base);
  await btn(teacher, 'Start class').click();
  const join = await teacher.locator('.suite-menu-body a').getAttribute('href');
  const display = await teacher.getByRole('link', { name: /Open projector/ }).getAttribute('href');
  await Promise.all([student.goto(join), projector.goto(new URL(display, base).href)]);
  await student.locator('.student-lobby').waitFor();
  await projector.locator('.projector-lobby').waitFor();
  const launch = async message => {
    const round = await teacher.evaluate(() => view.round);
    await teacher.evaluate(message => { window.rejected = undefined; socket.send(JSON.stringify({ action: 'launch', round: view.round, closeCurrent: !!view.open, ...message })); }, message);
    await teacher.waitForFunction(round => window.rejected || view.round !== round, round);
    assert.equal(await teacher.evaluate(() => window.rejected), undefined);
  };
  return { teacher, student, projector, launch };
}

const groups = {
  async 'teacher-led notes'() {
    const { teacher, student, projector, launch } = await room();
    await launch({ activity: 'practice', rangePolicy: 'assigned', collective: true, settings: settings('practice') });
    const led = student.locator('.class-note-round');
    await led.locator('.staff').first().waitFor();
    await inspect(student, 'led-asking');
    await led.locator('.class-note-reference summary').click();
    await inspect(student, 'led-reference');
    await led.locator('.class-note-reference summary').click();
    await led.locator('.answers button:enabled').first().click();
    await led.getByText(/^Answer received/).waitFor();
    await inspect(student, 'led-answered');
    await btn(teacher, 'Reveal answer').click();
    await led.locator('.class-answer').waitFor();
    await inspect(student, 'led-revealed');
    await projector.locator('.class-answer').waitFor();
    await inspect(projector, 'led-projector');
    await inspect(teacher, 'led-teacher');
    // The student's own notice sits at the top of the page while the class is out of reach.
    await student.evaluate(() => { window.WebSocket = class extends EventTarget { readyState = 0; close() {} send() {} }; socket.close(); });
    await student.locator('.class-connection:visible').waitFor();
    await inspect(student, 'connection-lost');
  },
  async 'class Challenge'() {
    const { teacher, student, projector, launch } = await room();
    await inspect(teacher, 'teacher-lobby');
    await inspect(student, 'student-lobby');
    await inspect(projector, 'projector-lobby');
    await launch({ activity: 'challenge', rangePolicy: 'assigned', collective: true, settings: settings('challenge', { ...defaultTimed, seconds: 15 }) });
    const round = student.locator('.class-note-round');
    await round.locator('.staff').first().waitFor();
    await inspect(student, 'challenge');
    await inspect(projector, 'challenge-projector');
    await inspect(teacher, 'challenge-teacher');
    await round.getByText(/Received by teacher/).waitFor({ timeout: 45000 });
    await inspect(student, 'challenge-result');
  },
  async 'independent practice'() {
    const { student, projector, launch } = await room();
    await launch({ activity: 'practice', rangePolicy: 'assigned', settings: settings('practice') });
    await btn(student, 'Begin').waitFor();
    await inspect(student, 'practice-setup');
    await btn(student, 'Begin').click();
    await student.locator('.practice-play').waitFor();
    await inspect(student, 'practice');
    await inspect(projector, 'practice-projector');
    await launch({ activity: 'practice', rangePolicy: 'personal', settings: settings('practice') });
    await student.locator('.class-range').waitFor();
    await inspect(student, 'own-range');
  },
  'arcade activities': () => activities(['memory', 'hot-dog', 'mutt-merge', 'yard-sweeper', 'yard-guard']),
  'rhythm and tool activities': () => activities(['rhythm-craft', 'rhythm-practice', 'rhythm', 'tuner', 'tone', 'metronome']),
};
async function activities(names) {
  const { teacher, student, projector, launch } = await room();
  for (const activity of names) {
    const [example] = baseline.activities[activity].examples;
    await launch({ activity, rangePolicy: 'assigned', [activity === 'rhythm' ? 'exercise' : 'settings']: example });
    await Promise.all([[student, 'student'], [projector, 'projector'], [teacher, 'teacher']].map(async ([page, who]) => {
      // A page moves to the activity's address first, then draws it.
      await page.waitForFunction(mode => window.view?.classMode?.mode === mode && document.readyState === 'complete'
        && document.querySelector('.class-connection')?.hidden && document.querySelector('#app, main')?.childElementCount, activity);
      await page.waitForTimeout(400);
      await inspect(page, `${activity}-${who}`);
    }));
  }
}
try {
  const chosen = Object.entries(groups).filter(([name]) => name.includes(process.argv[2] ?? ''));
  assert.ok(chosen.length, 'No such group');
  const results = await Promise.allSettled(chosen.map(([, run]) => run()));
  for (const item of failures) console.log(`${item.theme} ${item.screen} ${item.size}: ${item.ratio}:1 (needs ${item.needs}) “${item.text}” ${item.color} on ${item.behind} [${item.where}]`);
  for (const { reason } of results) if (reason) throw reason;
  assert.deepEqual(errors, []);
  assert.equal(failures.length, 0, `${failures.length} pieces of text fall below WCAG AA`);
  console.log(`${engine}: every word met WCAG AA on ${screens} class screens.`);
} finally {
  await browser.close();
}
