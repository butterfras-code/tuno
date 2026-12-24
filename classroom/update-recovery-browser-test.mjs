// Pages that are too old for the class activity: the student's way back, the projector and the teacher's view.
// Official build and local Wrangler. A page plays an older release by declaring fewer formats than it reads.
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { chromium, firefox } from '../scripts/test-browsers.mjs';
import { primaryViewports } from '../scripts/viewport-profiles.mjs';
import { defaultPreset } from '../src/apps/tunotes/domain/presets.ts';
import { defaultTimed } from '../src/apps/tunotes/engine/challenge.ts';
import { captureRange } from '../src/apps/tunotes/sharing.ts';
import { settings as relay } from './team-rehearsal.mjs';

const base = process.env.CLASSROOM_URL ?? 'http://localhost:8787', output = new URL('../dist/validation/update-recovery/', import.meta.url);
await mkdir(output, { recursive: true });
const range = captureRange(defaultPreset, false, false);
const browser = await ({ chromium, firefox })[process.env.TUNO_BROWSER || 'chromium'].launch(), errors = [];
const btn = (page, name) => page.getByRole('button', { name, exact: true });
async function seat({ old = false, local = {} } = {}) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 650 }, reducedMotion: 'reduce' });
  await context.addInitScript(({ old, local }) => {
    for (const [key, value] of Object.entries(local)) if (!localStorage.getItem(key)) localStorage.setItem(key, value);
    if (old && localStorage.getItem('test.old') === null) localStorage.setItem('test.old', 'yes');
    window.WebSocket = class extends WebSocket {
      constructor(url, protocols) {
        url = new URL(url); if (localStorage.getItem('test.old') === 'yes') url.searchParams.set('reads', 'range-collection-1');
        super(url, protocols); window.socket = this;
        // Live rhythm needs no newer format yet, so the page is told that it cannot show one round.
        this.addEventListener('message', event => { const data = JSON.parse(event.data), mode = data.classMode, round = localStorage.getItem('test.hold');
          if (!mode || mode.mode !== 'rhythm' || !round || round === data.round) return;
          event.stopImmediatePropagation(); this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ ...data, exercise: null, classMode: { ...mode, mode: 'lobby', collective: false, warmup: true, held: { mode: 'rhythm' } } }) }));
        });
        this.addEventListener('message', event => { const data = JSON.parse(event.data); if (data.role) window.view = data; if (data.error) window.rejected = data.error; });
      }
    };
  }, { old, local });
  return tab(context);
}
async function tab(context) {
  const page = await context.newPage(); page.setDefaultTimeout(10000); page.loads = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('framenavigated', frame => { if (frame === page.mainFrame()) page.loads.push(new URL(frame.url()).pathname); });
  return page;
}
const update = page => page.evaluate(() => localStorage.setItem('test.old', 'no'));
const name = page => page.evaluate(() => view.name);
const held = page => page.waitForFunction(() => location.pathname === '/class/' && window.view?.classMode?.held && document.querySelector('.student-lobby .control--primary, .projector-lobby .class-held button'));
async function shots(page, label) {
  for (const { id, viewport } of primaryViewports) {
    await page.setViewportSize(viewport);
    const box = await page.evaluate(() => ({ wide: document.documentElement.scrollWidth, view: innerWidth }));
    assert.ok(box.wide <= box.view + 1, `${label} ${id} scrolls sideways: ${JSON.stringify(box)}`);
    await page.screenshot({ path: new URL(`${label}-${id}.png`, output).pathname });
  }
  await page.setViewportSize({ width: 1366, height: 650 });
}
async function launch(teacher, message) {
  const round = await teacher.evaluate(() => view.round);
  await teacher.evaluate(message => socket.send(JSON.stringify({ action: 'launch', round: view.round, closeCurrent: !!view.open, ...message })), message);
  await teacher.waitForFunction(round => window.view?.round !== round, round);
}
const survival = { activity: 'hot-dog', rangePolicy: 'personal', collective: true, settings: relay };
try {
  const [teacher, current, late, stuck, wall] = await Promise.all([seat(), seat({ local: { 'tunotes:class-personal-range': JSON.stringify(range) } }), seat({ old: true, local: { 'tunotes:class-personal-range': JSON.stringify(range) } }), seat({ old: true, local: { 'tunotes:class-personal-range': JSON.stringify(range) } }), seat({ old: true })]);
  await teacher.goto(base); await btn(teacher, 'Start class').click(); await teacher.waitForFunction(() => window.view?.projector);
  const join = await teacher.locator('.suite-menu-body a').first().getAttribute('href');
  const code = new URL(join).searchParams.get('room'), projector = await teacher.evaluate(() => view.projector);
  await Promise.all([...[current, late, stuck].map(page => page.goto(join)), wall.goto(`${base}/class/?room=${code}&display#${projector}`)]);
  await Promise.all([current, late, stuck].map(page => page.waitForFunction(() => window.view?.name)));
  const names = await Promise.all([current, late, stuck].map(name));
  for (const page of [late, stuck, wall]) page.loads.length = 0;

  // A launch opens the activity once on every page. Pages that still cannot show it say so and stay in the class.
  await launch(teacher, survival);
  await btn(current, 'I’m ready').waitFor();
  await Promise.all([late, stuck, wall].map(held));
  for (const page of [late, stuck, wall]) assert.deepEqual(page.loads, ['/notes/', '/class/'], 'one automatic load of the activity');
  assert.match(await late.locator('.student-lobby').innerText(), /You’re .+!\s+Your class started .+ to join in\. Your place is saved\./);
  await btn(late, 'Join my class').waitFor(); await late.getByText('Practice while you wait').waitFor();
  assert.equal(await late.evaluate(() => JSON.stringify(view).includes('relay":')), false);
  await teacher.goto(base + '/?controls');
  const note = teacher.locator('.teacher-updating'); await note.filter({ hasText: 'If you start now, they join the next relay.' }).waitFor();
  await teacher.locator('.class-round-results li', { hasText: names[1] }).filter({ hasText: /Updating page|Needs a refresh/ }).waitFor();
  await note.filter({ hasText: '2 students need to refresh the page.' }).waitFor();
  await teacher.screenshot({ path: new URL('teacher-relay.png', output).pathname });
  await Promise.all([shots(late, 'student'), shots(wall, 'projector')]);
  const board = await wall.locator('body').innerText();
  assert.ok(board.includes(code)); assert.match(board, /This display needs a refresh/); for (const student of names) assert.equal(board.includes(student), false);

  // The page never loads again by itself.
  const before = [late, stuck, wall].map(page => page.loads.length); await teacher.waitForTimeout(3000);
  assert.deepEqual([late, stuck, wall].map(page => page.loads.length), before);

  // One tap, and the same seat is in the relay.
  await update(late); await btn(late, 'Join my class').click(); await btn(late, 'I’m ready').waitFor();
  assert.equal(await name(late), names[1]); await update(wall); await btn(wall, 'Refresh').click(); await wall.locator('.projector-lobby').waitFor({ state: 'detached' });

  // The browser's own refresh counts as a try. The update has not arrived, so the page says that and offers practice.
  await stuck.reload(); await held(stuck); await btn(stuck, 'Join my class').click(); await held(stuck);
  await btn(stuck, 'Try again').waitFor(); assert.match(await stuck.locator('.student-lobby header').innerText(), /isn’t here yet\. Practice for a minute, then try again\./);
  await shots(stuck, 'student-again');
  await stuck.locator('.lobby-choice').click(); await stuck.locator('.practice-play .staff, .staff:visible').first().waitFor();
  await btn(stuck, 'Try again').waitFor(); await stuck.locator('.answers:visible button:enabled').first().click();
  assert.equal(await stuck.evaluate(() => !!view.classMode.held), true); assert.equal(await name(stuck), names[2]);
  await shots(stuck, 'student-practice');
  await teacher.evaluate(() => socket.send(JSON.stringify({ action: 'pause', round: view.round }))); await stuck.locator('.eyes-up[open]').waitFor();
  await teacher.evaluate(() => socket.send(JSON.stringify({ action: 'resume', round: view.round }))); await stuck.locator('.eyes-up[open]').waitFor({ state: 'detached' }).catch(() => stuck.locator('.eyes-up:not([open])').waitFor({ state: 'attached' }));

  // The relay runs for the others. Nobody is out, missing or out of points because of a page.
  await btn(current, 'I’m ready').click(); await btn(late, 'I’m ready').click();
  await teacher.waitForFunction(() => view.classMode.relay.ready.length === 2);
  await teacher.evaluate(() => socket.send(JSON.stringify({ action: 'relayStart', round: view.round, cap: 3 })));
  await teacher.waitForFunction(() => view.classMode.relay.phase === 'playing');
  assert.deepEqual(Object.keys(await teacher.evaluate(() => view.classMode.relay.roster)).sort(), names.slice(0, 2).sort());

  // An older teacher tab keeps the class and says what it needs.
  const second = await tab(teacher.context()); await second.addInitScript(() => localStorage.setItem('test.old', 'yes'));
  const session = await teacher.evaluate(() => ({ ...sessionStorage }));
  await second.addInitScript(session => { for (const [key, value] of Object.entries(session)) sessionStorage.setItem(key, value); }, session);
  await second.goto(base + '/?controls'); await second.locator('.class-held').filter({ hasText: 'Your class keeps going.' }).waitFor();
  assert.equal(await second.locator('.class-round-results li').count(), 3); await shots(second, 'teacher-tab');
  // It can still end the round.
  await btn(second, 'End round').click(); await second.locator('dialog[open]').getByRole('button', { name: 'End round', exact: true }).click();
  await teacher.waitForFunction(() => view.classMode.mode === 'lobby'); await second.locator('.class-held').waitFor({ state: 'detached' });
  await second.close(); await update(teacher);

  // The next activity takes everyone along, also straight out of practice.
  await launch(teacher, { activity: 'practice', rangePolicy: 'assigned', settings: { mode: 'practice', ranges: [range], pace: 'instant', intro: false, rules: defaultTimed, format: 'turns' } });
  await Promise.all([current, late, stuck].map(page => page.waitForFunction(() => location.search.startsWith('?launch=') && window.view?.classMode.mode === 'practice' && !view.classMode.held)));
  await btn(stuck, 'Begin').waitFor(); assert.equal(await stuck.locator('.class-held').count(), 0);
  assert.deepEqual((await teacher.evaluate(() => view.roster.map(seat => seat.name))).sort(), names.sort());

  // A page keeps an activity that is open. Live rhythm has one address for every round, so a later round is a new question.
  await update(current); const exercise = JSON.parse(await readFile(new URL('../tests/fixtures/classroom/baseline-82e9a5a.json', import.meta.url), 'utf8')).activities.rhythm.examples[0];
  await launch(teacher, { activity: 'rhythm', rangePolicy: 'assigned', collective: true, exercise });
  await current.waitForFunction(() => location.pathname === '/rhythm/' && window.view?.classMode.mode === 'rhythm' && document.querySelector('#app')?.childElementCount);
  await current.evaluate(() => localStorage.setItem('test.hold', view.round));
  await launch(teacher, { activity: 'rhythm', rangePolicy: 'assigned', collective: true, exercise });
  await held(current); assert.match(await current.locator('.student-lobby header').innerText(), /Your place is saved/);
  await current.evaluate(() => localStorage.removeItem('test.hold'));

  // The class ends while a student warms up. The invitation to join goes away with it.
  await stuck.evaluate(() => localStorage.setItem('test.old', 'yes')); await launch(teacher, survival); await held(stuck);
  await stuck.locator('.lobby-choice').click(); await stuck.locator('.class-held').waitFor();
  await teacher.evaluate(() => socket.send(JSON.stringify({ action: 'end', round: view.round })));
  await stuck.getByText('Class has ended.').waitFor(); assert.equal(await stuck.locator('.class-held').count(), 0);
  assert.deepEqual(errors, []);
  console.log('Update recovery passed', output.pathname);
} finally { await browser.close(); }
