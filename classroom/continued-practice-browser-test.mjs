// Practice through a whole Hot Dog round, including after a student's last miss. Build first and run Wrangler.
// node classroom/continued-practice-browser-test.mjs [turns] [recovery] [sole] [out] [ending] [methods] [inputs] [hands] [handoff] [held] [lessons] [traffic]
// `traffic` starts its own metered server. The others use CLASSROOM_URL. No arguments run every part.
import { reviewScreenshot } from '../scripts/verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import * as browsers from '../scripts/test-browsers.mjs';
import { viewportProfiles } from '../scripts/viewport-profiles.mjs';
import { captureRange } from '../src/apps/tunotes/sharing.ts';
import { normalizePreset, presets } from '../src/apps/tunotes/domain/presets.ts';
import { chromatic, keySignature, spelling } from '../src/apps/tunotes/domain/notation.ts';
import { familiarName, reinforcement } from '../src/apps/tunotes/domain/enharmonic.ts';
import { room, settings, until } from './team-rehearsal.mjs';

const kind = process.env.TUNO_BROWSER ?? 'chromium';
const output = 'dist/validation/continued-practice';
const parts = process.argv.slice(2);
const wants = (part) => !parts.length || parts.includes(part);
await mkdir(output, { recursive: true });
const browser = await browsers[kind].launch();
const errors = [];

async function open(url, { instrument = 'clarinet', storage = {} } = {}) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 650 }, hasTouch: true });
  const p = await context.newPage();
  p.setDefaultTimeout(20000);
  p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript(({ range, storage }) => {
    if (!localStorage.getItem('rehearsal')) {
      localStorage.setItem('rehearsal', '1');
      localStorage.setItem('tunotes:class-personal-range', JSON.stringify(range));
      for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v);
    }
    window.sent = [];
    window.WebSocket = class extends WebSocket {
      constructor(...args) {
        super(...args);
        window.live = this;
        const send = this.send.bind(this);
        this.send = (data) => { window.sent.push(data); send(data); };
        this.addEventListener('message', (event) => {
          // A stalled connection: the page misses frames until the last one is let through.
          if (window.stalled) { event.stopImmediatePropagation(); window.stalled.push(event.data); return; }
          const data = JSON.parse(event.data);
          if (data.role) window.view = data;
        });
      }
    };
  }, { range: captureRange(presets.find((x) => x.id.includes(instrument)), false, false), storage });
  await p.goto(url);
  await p.waitForFunction(() => window.view?.name);
  return p;
}
const btn = (p, name) => p.getByRole('button', { name, exact: true });
const relayOf = (p) => p.evaluate(() => window.view.classMode.relay);
const commands = (p) => p.evaluate(() => sent.map((x) => { try { return JSON.parse(x).action; } catch { return x; } }));
const mode = (p, value, options) => p.waitForFunction(
  (value) => (document.querySelector('.ts-yard')?.dataset.mode ?? '-') === value, value, { polling: 30, ...options });
const status = (p, value) => p.waitForFunction(
  (value) => view.classMode.relay?.self?.status === value, value, { polling: 30, timeout: 40000 });
const heading = (p, name) => p.getByRole('heading', { name, exact: true }).waitFor();
const practising = (p) => p.locator('[data-mode=practice]').count();
const feedback = (p) => p.locator('.ts-foot [role=status]').textContent();

/** A real room with ordinary scripted classmates who always answer. They keep every team in the round. */
async function classroom(port, mates) {
  const f = await room(port);
  const seats = [];
  for (let i = 0; i < mates; i++) seats.push(await f.connect('student'));
  const code = f.teacher.state.code ?? f.teacher.ws.url.match(/class-api\/([A-Z2-9]{6})/)[1];
  let quiet = false;
  const timer = setInterval(() => {
    for (const c of seats) {
      const r = c.r;
      if (quiet || c.closed || r?.phase !== 'playing' || !r.note || c.state.classMode.paused) continue;
      const key = c.state.round + '/' + r.turn + '/' + r.self.prompt;
      if (c.key === key || (r.self.status === 'playing' && Date.now() < r.opens + 250)) continue;
      c.key = key;
      if (c.plan === 'silent') continue;
      if (c.plan === 'miss') { // One wrong answer, then no recovery until the plan is cleared.
        if (r.self.status === 'playing') c.send('relayAnswer', { turn: r.turn, answer: r.note.letter === 'A' ? 'C' : 'A' });
        else c.key = '';
        continue;
      }
      if (r.self.status === 'playing') c.send('relayAnswer', { turn: r.turn, answer: spelling(r.note) });
      else c.send('relayPractice', { prompt: r.self.prompt, answer: r.note });
    }
  }, 60);
  return {
    ...f, seats, code, url: 'http://localhost:' + port + '/class/?room=' + code,
    hush: (value) => { quiet = value; },
    /** Students bring their own ranges, unless the teacher gives everyone `assigned`. */
    async start(pages, cap, assigned) {
      f.teacher.send('launch', { activity: 'hot-dog', collective: true, rangePolicy: assigned ? 'assigned' : 'personal', settings: assigned ? { ...settings, seats: [assigned] } : settings });
      await until(() => seats.every((c) => c.r?.phase === 'ready' && !c.r.range));
      const range = settings.seats[0];
      for (const c of seats) c.send('relayReady', { range: { ...range, instrument: undefined } });
      for (const p of pages) await btn(p, 'I’m ready').click();
      await until(() => f.teacher.r.ready.length === seats.length + pages.length);
      f.teacher.send('relayStart', { cap });
      await until(() => f.teacher.r.phase === 'playing');
    },
    async close() {
      clearInterval(timer);
      if (!f.teacher.closed) f.teacher.send('end');
      await until(() => f.teacher.closed);
    },
  };
}
/** Name a note on the keyboard, exactly as the student is asked to. */
async function type(p, pitch) {
  const arrow = pitch.accidental === 1 ? 'ArrowUp' : pitch.accidental === -1 ? 'ArrowDown' : undefined;
  if (arrow) await p.keyboard.down(arrow);
  await p.keyboard.press(pitch.letter.toLowerCase());
  if (arrow) await p.keyboard.up(arrow);
}
async function turn(p, right = true) {
  await mode(p, 'turn', { timeout: 40000 });
  const { note } = await relayOf(p);
  await type(p, right ? note : { letter: note.letter === 'C' ? 'D' : 'C', accidental: 0 });
  await p.waitForFunction(() => view.classMode.relay.self.status !== 'playing', undefined, { polling: 30 });
}
/** Free time with nothing running. The shuffle may put this student on first, so answer that turn on the way. */
async function free(p) {
  for (;;) {
    await p.waitForFunction(() => document.querySelector('.ts-yard')?.dataset.mode === 'turn' || [...document.querySelectorAll('.ts-foot button')].some((b) => /^(Practice|Stop practicing)$/.test(b.textContent) && !b.hidden), undefined, { polling: 30, timeout: 25000 });
    if (await p.evaluate(() => document.querySelector('.ts-yard').dataset.mode !== 'turn')) return;
    await turn(p);
  }
}
/** Practice notes are drawn, never sent, so read the staff the way a student does. */
const shownNote = (p) => p.locator('.ts-chart svg.staff').getAttribute('aria-label');

async function turns(port) {
  const c = await classroom(port, 5), p = await open(c.url);
  try {
    await c.start([p], 3);
    // Someone who has never chosen gets an invitation, not practice.
    await free(p);
    await p.waitForFunction(() => /^Play your notes/.test(document.querySelector('.ts-foot span').textContent), undefined, { polling: 30, timeout: 25000 });
    const start = (await relayOf(p)).self.points;
    assert.equal(await practising(p), 0);
    await reviewScreenshot(p, { path: output + '/invitation.png' });
    await btn(p, 'Practice').click();
    await mode(p, 'practice');
    // Space must not press the button that was just used.
    assert.equal(await p.evaluate(() => document.activeElement.tagName), 'H1');
    await p.keyboard.press(' ');
    assert.equal(await practising(p), 1);
    await reviewScreenshot(p, { path: output + '/practice-waiting.png' });

    // Two whole laps: practice, cue, turn, result, practice again.
    for (let i = 1; i <= 2; i++) {
      await heading(p, 'You’re next!');
      assert.equal(await practising(p), 0, 'the cue clears practice');
      await p.locator('.ts-task').waitFor({ state: 'hidden' });
      await turn(p);
      await heading(p, 'Correct!');
      await mode(p, 'practice', { timeout: 12000 });
      assert.equal((await relayOf(p)).self.points, start + i);
    }
    // Pause and resume keep the question. Nothing can be answered in between.
    await heading(p, 'You’re next!');
    await turn(p);
    await mode(p, 'practice', { timeout: 12000 });
    const question = await shownNote(p);
    c.teacher.send('pause');
    await p.locator('dialog.eyes-up[open]').waitFor();
    await p.keyboard.press('c');
    c.teacher.send('resume');
    await p.locator('dialog.eyes-up[open]').waitFor({ state: 'hidden' });
    assert.equal(await practising(p), 1);
    assert.equal(await shownNote(p), question);
    // A dropped connection keeps the choice too.
    await p.evaluate(() => live.close());
    await p.waitForFunction(() => /Reconnecting/.test(document.querySelector('.ts-identity').textContent), undefined, { polling: 30 });
    await p.waitForFunction(() => !/Reconnecting/.test(document.querySelector('.ts-identity').textContent), undefined, { polling: 30 });
    await turn(p);
    await mode(p, 'practice', { timeout: 12000 });
    console.log('PASS turns: invitation, cue, turn, automatic return, pause and reconnect');
  } finally { await c.close(); await p.context().close(); }
}

async function recovery(port) {
  const c = await classroom(port, 5), p = await open(c.url);
  try {
    await c.start([p], 3);
    await free(p);
    await btn(p, 'Practice').press('Enter');
    // Miss, recover, come back. The Doghouse has its own questions, then practice returns.
    await turn(p, false);
    await mode(p, 'dog');
    for (let i = 0; i < 5; i++) {
      const { self, note } = await relayOf(p);
      await p.waitForFunction(() => !document.querySelector('.answers button:not(:disabled)[aria-disabled=true]'), undefined, { polling: 30 });
      await type(p, note);
      await p.waitForFunction((n) => view.classMode.relay.self.progress === n || view.classMode.relay.self.status === 'earned', self.progress + 1, { polling: 30 });
    }
    await btn(p, 'Continue').waitFor({ timeout: 3000 }).catch(() => {}); // A close cue may skip the moment.
    const point = (await relayOf(p)).self.points;
    await turn(p);
    const back = (await relayOf(p)).self;
    assert.deepEqual([back.returns, back.points], [1, point + 1]);
    await mode(p, 'practice', { timeout: 12000 });

    // A deliberate stop holds through the next turn. The invitation does not nag.
    await btn(p, 'Stop practicing').click();
    await mode(p, '');
    await turn(p);
    const until = Date.now() + 9000;
    let rested = false;
    while (Date.now() < until) {
      assert.equal(await practising(p), 0, 'practice came back after a deliberate stop');
      if (await btn(p, 'Practice').isVisible()) { rested = true; assert.doesNotMatch(await feedback(p), /your notes/); }
      await delay(120);
    }
    assert.ok(rested, 'the student had free time and practice stayed easy to find');
    const list = await commands(p);
    assert.deepEqual([list.filter((x) => x === 'relayAnswer').length, list.filter((x) => x === 'relayPractice').length], [back.points + 2, 5]);
    console.log('PASS recovery: the Doghouse, a scored return, practice again and a deliberate stop');
  } finally { await c.close(); await p.context().close(); }
}

/** The last teammate still in runs out of time, so a student with an earned return is on without being named next. */
async function sole(port) {
  const c = await classroom(port, 5), p = await open(c.url);
  try {
    await c.start([p], 3);
    await free(p);
    await btn(p, 'Practice').press('Enter');
    const { self } = await relayOf(p), mates = c.seats.filter((s) => s.r.self.team === self.team);
    assert.equal(mates.length, 2);
    const [miss, last] = mates;
    await turn(p, false);
    await mode(p, 'dog');
    miss.plan = 'miss';
    const recover = async () => {
      const { self, note } = await relayOf(p);
      await p.waitForFunction(() => !document.querySelector('.answers button:not(:disabled)[aria-disabled=true]'), undefined, { polling: 30 });
      await type(p, note);
      await p.waitForFunction((n) => view.classMode.relay.self.progress === n || view.classMode.relay.self.status === 'earned', self.progress + 1, { polling: 30 });
    };
    for (let i = 0; i < 4; i++) await recover();
    await until(() => miss.r.self.status === 'recovering', 30000);
    // Early in the last teammate's four beats, with that teammate now saying nothing.
    const from = last.r.turn;
    await until(() => last.r.turn > from && last.r.self.status === 'playing');
    last.plan = 'silent';
    const before = await relayOf(p);
    assert.equal(before.sides[self.team].eligible, 1);
    // Watch every frame until the turn: practice must not open, and nobody may be named.
    await p.evaluate(() => {
      window.trail = [];
      const look = () => {
        const yard = document.querySelector('.ts-yard'), r = view.classMode.relay;
        trail.push([yard.dataset.mode, r.self.status, document.querySelector('.ts-feature h1').textContent]);
        if (yard.dataset.mode === 'turn') window.openAtOnce = !document.querySelector('.answers button:not(:disabled)[aria-disabled=true]');
        else requestAnimationFrame(look);
      };
      look();
    });
    await recover();
    await p.locator('dialog.celebration').getByText('Your turn could come at any moment.').waitFor();
    await btn(p, 'Continue').click();
    await p.locator('.ts-feature').getByText('Your turn could come at any moment').waitFor();
    assert.equal(await feedback(p).then((x) => /Correct|Get ready/.test(x)), true);
    assert.equal(await btn(p, 'Practice').isVisible(), false);
    await reviewScreenshot(p, { path: output + '/any-moment.png' });
    await p.waitForFunction(() => window.openAtOnce !== undefined, undefined, { polling: 30, timeout: 6000 });
    const { trail, openAtOnce } = await p.evaluate(() => ({ trail, openAtOnce }));
    assert.ok(trail.some((x) => x[1] === 'earned'));
    assert.ok(!trail.some((x) => x[0] === 'practice'), 'practice opened just before an unannounced turn');
    assert.ok(!trail.some((x) => x[2] === 'You’re next!'), 'this rehearsal needs the case without a cue');
    assert.ok(openAtOnce, 'answers were closed at the start of the turn');
    await turn(p);
    assert.equal((await relayOf(p)).self.points, before.self.points + 1);
    // With teammates back there is free time again, and the choice made at the start still stands.
    miss.plan = last.plan = undefined;
    for (const m of mates) m.key = '';
    const end = Date.now() + 40000;
    while (!(await practising(p))) {
      assert.ok(Date.now() < end, 'practice did not come back');
      if (await p.evaluate(() => document.querySelector('.ts-yard').dataset.mode === 'turn' && view.classMode.relay.self.status === 'playing')) await turn(p);
      await delay(60);
    }
    console.log('PASS sole: an earned return waits out the last teammate, says so, and answers open with the turn');
  } finally { await c.close(); await p.context().close(); }
}

async function out(port) {
  const c = await classroom(port, 7);
  const pages = await Promise.all(['clarinet', 'flute', 'trumpet'].map((instrument) => open(c.url, { instrument })));
  const [on, off, unset] = pages;
  try {
    await c.start(pages, 0);
    // Everyone chooses, or does not, while waiting. The keyboard is quick enough to change a mind before the cue.
    const choose = async (p) => {
      await free(p);
      if (p === unset) return;
      await btn(p, 'Practice').press('Enter');
      if (p === off) await btn(p, 'Stop practicing').press('Enter');
      assert.notEqual((await relayOf(p)).self.status, 'out');
    };
    const eliminate = async (p) => {
      await p.waitForFunction(() => ['turn'].includes(document.querySelector('.ts-yard').dataset.mode) || view.classMode.relay.self.status === 'out', undefined, { polling: 30, timeout: 40000 });
      if ((await relayOf(p)).self.status !== 'out') await turn(p, false);
      await status(p, 'out');
    };
    await Promise.all(pages.map(choose));
    await Promise.all(pages.map(eliminate));

    await mode(on, 'practice', { timeout: 6000 });
    await heading(unset, 'Sidelines');
    await unset.waitForFunction(() => /^Keep playing your notes/.test(document.querySelector('.ts-foot span').textContent), undefined, { polling: 30 });
    assert.match(await unset.locator('.ts-feature').textContent(), /Still on the team · (You scored \d|Cheer them on)/);
    await delay(4500);
    assert.deepEqual(await Promise.all(pages.map(practising)), [1, 0, 0]);
    await heading(off, 'Sidelines');
    assert.equal(await feedback(off), 'Cheer with your buddy');
    await reviewScreenshot(unset, { path: output + '/out-invitation.png' });
    await reviewScreenshot(on, { path: output + '/out-practice.png' });
    for (const p of pages) assert.equal(await btn(p, 'Go team!').isVisible(), true);

    // Practice, cheer and team news live together. No cue ever interrupts, because no turn is coming.
    const standing = (await relayOf(on)).self;
    const before = (await commands(on)).length;
    for (let i = 0; i < 12; i++) await on.keyboard.press('abcdefg'[i % 7]);
    await btn(on, 'Go team!').click();
    await on.waitForFunction(() => document.querySelector('.ts-foot span').textContent === 'Go team!', undefined, { polling: 30 });
    assert.equal(await practising(on), 1, 'cheering does not end practice');
    assert.match(await on.locator('.ts-identity').textContent(), /\d\/\d in · \d+ pts/);
    await on.locator('.ts-feature').filter({ hasText: /Now · / }).waitFor();
    await delay(4500);
    assert.equal(await practising(on), 1);
    assert.equal((await commands(on)).length, before, 'nothing was sent');
    const after = (await relayOf(on)).self;
    assert.deepEqual([after.status, after.points, after.returns, after.prompt], [standing.status, standing.points, standing.returns, standing.prompt]);

    // Pause, then a refresh. A new page has no memory of the choice, so it asks.
    c.teacher.send('pause');
    await on.locator('dialog.eyes-up[open]').waitFor();
    c.teacher.send('resume');
    await on.locator('dialog.eyes-up[open]').waitFor({ state: 'hidden' });
    await mode(on, 'practice');
    await on.reload();
    await heading(on, 'Sidelines');
    await on.waitForFunction(() => /^Keep playing your notes/.test(document.querySelector('.ts-foot span').textContent), undefined, { polling: 30 });
    await btn(on, 'Practice').click();
    await mode(on, 'practice');

    // A new round starts fresh for everyone.
    await c.start(pages, 0);
    assert.equal(await practising(on), 0, 'a new round asks again');
    await free(on);
    await on.waitForFunction(() => /^Play your notes/.test(document.querySelector('.ts-foot span').textContent), undefined, { polling: 30, timeout: 20000 });
    await btn(on, 'Practice').click();
    await mode(on, 'practice');
    console.log('PASS out: all three choices, cheering, pause, refresh and a new round');
  } finally { await c.close(); await Promise.all(pages.map((p) => p.context().close())); }
}

/** Practice ends with the round, with the activity and with the class. */
async function ending(port) {
  const c = await classroom(port, 7), p = await open(c.url);
  const practise = async () => {
    await free(p);
    await btn(p, 'Practice').press('Enter');
    await mode(p, 'practice');
  };
  try {
    await c.start([p], 3);
    await practise();
    // The finish: every classmate leaves, so one team is left.
    c.hush(true);
    for (const seat of c.seats.splice(0)) c.teacher.send('removeStudent', { id: c.teacher.state.roster.find((x) => x.name === seat.state.name).id });
    await p.waitForFunction(() => view.classMode.relay.phase === 'over', undefined, { polling: 30 });
    await mode(p, '');
    assert.equal(await p.locator('.ts-foot button:visible').count(), 0);
    for (const k of 'abcdefg') await p.keyboard.press(k);

    // Another activity, then the class itself, closing on a student who is practicing.
    c.hush(false);
    for (let i = 0; i < 7; i++) c.seats.push(await c.connect('student'));
    await c.start([p], 3);
    await practise();
    c.teacher.send('endRound');
    await p.locator('.ts-yard').waitFor({ state: 'detached' });
    await c.start([p], 3);
    await practise();
    c.teacher.send('end');
    // The page leaves the class, taking practice and its listeners with it.
    await p.locator('.ts-yard').waitFor({ state: 'detached' });
    await p.waitForLoadState();
    for (const k of 'abcdefg') await p.keyboard.press(k);
    assert.equal(await practising(p), 0);
    assert.deepEqual((await commands(p)).filter((x) => /^relay/.test(x)), []);
    await reviewScreenshot(p, { path: output + '/closed.png' });
    console.log('PASS ending: the finish, a replaced activity and a closed class');
  } finally { await c.close(); await p.context().close(); }
}

/** The practice note, read from the staff's own description. */
async function practiceNote(p) {
  const [, letter, sign, octave] = /practice note ([A-G])(?: (sharp|flat))? (\d)/.exec(await shownNote(p));
  return { letter, accidental: sign === 'sharp' ? 1 : sign === 'flat' ? -1 : 0, octave: Number(octave) };
}
// What each student last used on their own. The relay never follows it.
const solfege = (system) => ({ 'tunotes:input-method': 'solfege', 'tunotes:do-system': system });
const hands = (value) => ({ 'tunotes:input-method': 'instrument', 'tunotes:input-instrument': value });
const mic = { 'tunotes:input-method': 'mic' };
const inputs = [
  { id: 'names-flute', instrument: 'flute' },
  { id: 'names-alto-sax', instrument: 'alto-sax' },
  { id: 'fixed-do-clarinet', instrument: 'clarinet', storage: solfege('fixed') },
  { id: 'movable-do-horn', instrument: 'horn', storage: solfege('movable') },
  { id: 'valves-trumpet', instrument: 'trumpet', storage: hands('trumpet-bb') },
  { id: 'valves-tuba', instrument: 'tuba', storage: hands('tuba-3') },
  { id: 'fingers-violin', instrument: 'violin', storage: hands('violin') },
  { id: 'piano-mallets', instrument: 'keyboards', storage: hands('piano') },
];
/** Answer one practice note by name, on the screen. */
const play = (p, pitch) => p.locator(`.answers button[data-letter="${pitch.letter}"][data-accidental="${pitch.accidental}"]:visible`).first().tap();
/** Note names are on screen, and no other way to answer is. */
async function namesOnly(p, where) {
  const shown = await p.evaluate(() => {
    const seen = (selector) => [...document.querySelectorAll('.ts-task ' + selector)].filter((n) => n.offsetParent && getComputedStyle(n).visibility !== 'hidden');
    return { method: document.querySelector('.ts-task .note-entry').dataset.inputMethod,
      names: seen('.answers .answer').map((n) => n.textContent.trim()[0]).sort().filter((x, i, all) => x !== all[i - 1]).join(''),
      others: seen(':is(.fingering-panel, .fingering-valve, .piano-key, .notes-mic-controls, .solfege-systems)').length };
  });
  assert.deepEqual(shown, { method: 'names', names: 'ABCDEFG', others: 0 }, where);
}
const soloChoice = (p) => p.evaluate(() => ['input-method', 'input-instrument', 'do-system'].map((k) => localStorage.getItem('tunotes:' + k)));
/** Get five right in the Doghouse, on the screen or the keyboard. */
async function comeBack(p, answer) {
  await mode(p, 'dog');
  for (let i = 0; i < 5; i++) {
    const { self, note } = await relayOf(p);
    await p.waitForFunction(() => !document.querySelector('.answers button:not(:disabled)[aria-disabled=true]'), undefined, { polling: 30 });
    await answer(p, note);
    await p.waitForFunction((n) => view.classMode.relay.self.progress === n || view.classMode.relay.self.status === 'earned', self.progress + 1, { polling: 30 });
  }
}
/** Whatever a student last used on their own, a miss leads to the same note names as the turn. Solo tuNotes keeps their choice. */
async function methods(port) {
  const last = [
    { id: 'trumpet', instrument: 'trumpet', storage: hands('trumpet-bb'), solo: 'fingering' },
    { id: 'solfege', instrument: 'clarinet', storage: solfege('fixed'), solo: 'solfege' },
    { id: 'piano', instrument: 'flute', storage: hands('piano'), solo: 'keyboard' },
    { id: 'mic', instrument: 'horn', storage: mic, solo: 'mic' },
  ];
  const c = await classroom(port, 7), pages = await Promise.all(last.map((x) => open(c.url, x)));
  try {
    const before = await Promise.all(pages.map(soloChoice));
    await c.start(pages, 3);
    const results = await Promise.allSettled(pages.map(async (p, i) => {
      const { id } = last[i];
      await mode(p, 'turn', { timeout: 40000 });
      await namesOnly(p, id + ' turn');
      await turn(p, false);
      await mode(p, 'dog');
      await namesOnly(p, id + ' Doghouse');
      if (id === 'trumpet') for (const [width, height] of [[390, 844], [320, 568]]) {
        await p.setViewportSize({ width, height });
        await p.waitForTimeout(150);
        await reviewScreenshot(p, { path: `${output}/doghouse-names-${kind}-${width}x${height}.png` });
        await namesOnly(p, `${id} Doghouse at ${width}`);
      }
      await comeBack(p, play);
      const { self } = await relayOf(p);
      assert.ok(['earned', 'returning', 'playing', 'waiting'].includes(self.status), id + ' ' + self.status);
      await btn(p, 'Continue').click({ timeout: 2500 }).catch(() => {}); // A close cue may skip the moment.
      await turn(p);
      assert.equal((await relayOf(p)).self.returns, 1, id);
      // Practice while waiting uses the same controls, so nothing changes under the student.
      await free(p);
      if (!await practising(p)) await btn(p, 'Practice').press('Enter');
      await mode(p, 'practice');
      await namesOnly(p, id + ' practice');
    }));
    const failed = results.filter((x) => x.status === 'rejected').map((x) => x.reason);
    if (failed.length) throw new AggregateError(failed, failed.map((x) => x.message).join('\n'));
    c.teacher.send('end');
    await Promise.all(pages.map(async (p, i) => {
      const { id, solo } = last[i];
      await p.locator('.ts-yard').waitFor({ state: 'detached' });
      assert.deepEqual(await soloChoice(p), before[i], id);
      await p.goto(new URL('/notes/', c.url).href);
      await p.waitForFunction((x) => document.querySelector('.practice-view .note-entry')?.dataset.inputMethod === x, solo, { polling: 30, timeout: 8000 });
      assert.deepEqual(await soloChoice(p), before[i], id + ' after opening tuNotes');
    }));
    console.log('PASS methods: note names in turns, the Doghouse and practice after fingering, solfège, piano and mic; solo choices kept');
  } finally { await c.close(); await Promise.all(pages.map((p) => p.context().close())); }
}
const said = (p, text) => p.waitForFunction((x) => new RegExp(x).test(document.querySelector('.ts-foot span').textContent), text, { polling: 30, timeout: 3000 });
/** Every note name stays inside the answer panel, which clips. 750 × 342 is a notched 844 × 390 phone in its safe area.
 * At 568 × 320 the 44-pixel buttons at both ends lose just under 2 pixels, in turns as well. */
async function wholeNames(p, screen) {
  for (const [width, height] of [[1366, 650], [390, 844], [320, 568], [932, 430], [844, 390], [750, 342], [740, 360], [667, 375], [568, 320]]) {
    await p.setViewportSize({ width, height });
    await p.waitForTimeout(150);
    const cut = await p.evaluate(() => {
      const panel = document.querySelector('.ts-task > .note-entry').getBoundingClientRect();
      const names = [...document.querySelectorAll('.ts-task .answers .answer')].filter((n) => n.offsetParent);
      return [names.length, names.flatMap((n) => {
        const b = n.getBoundingClientRect();
        return b.left < panel.left - 2 || b.right > panel.right + 2 || b.top < panel.top - 2 || b.bottom > panel.bottom + 2 ? [n.textContent] : [];
      })];
    });
    await reviewScreenshot(p, { path: `${output}/names-${screen}-${width}x${height}.png` });
    assert.deepEqual(cut, [17, []], `${screen} names at ${width}×${height}`);
  }
}
/** The Doghouse shows the same names, also for a student who last played piano keys. */
async function doghouseNames(port) {
  const c = await classroom(port, 7), p = await open(c.url, inputs.find((x) => x.id === 'piano-mallets'));
  try {
    await c.start([p], 3);
    await turn(p, false);
    await mode(p, 'dog');
    await namesOnly(p, 'Doghouse');
    await wholeNames(p, 'doghouse');
  } finally { await c.close(); await p.context().close(); }
}
async function inputRound(port, chosen) {
  const c = await classroom(port, 7);
  const pages = await Promise.all(chosen.map((x) => open(c.url, x)));
  try {
    await c.start(pages, 0);
    await Promise.all(pages.map(async (p, i) => {
      const { id } = chosen[i];
      await turn(p, false);
      await status(p, 'out');
      const before = (await commands(p)).length;
      await btn(p, 'Practice').click();
      await mode(p, 'practice');
      await namesOnly(p, id);
      const pool = (await relayOf(p)).range, preset = presets.find((x) => x.id === pool.source.id);
      const again = 'Try .+ again', spot = async () => (await practiceNote(p));
      // Wrong keeps the note and names it. Right moves on. Both use this student's own range and note names.
      for (let n = 0; n < 3; n++) {
        const note = await spot();
        assert.ok(preset.pool.some((x) => spelling(x) === spelling(note) && x.octave === note.octave), id + ' left the range');
        const other = preset.pool.find((x) => x.letter !== note.letter && chromatic(x) % 12 !== chromatic(note) % 12);
        await play(p, other);
        await said(p, again);
        assert.deepEqual(await spot(), note);
        await p.waitForTimeout(120);
        await play(p, note);
        await said(p, 'Correct!');
      }
      assert.equal((await commands(p)).length, before, id + ' sent something');
      await p.waitForTimeout(3000);
      for (const { id: size, viewport } of viewportProfiles) {
        await p.setViewportSize(viewport);
        await p.waitForTimeout(150);
        const layout = await p.evaluate(() => {
          const seen = (n) => n.offsetParent && getComputedStyle(n).visibility !== 'hidden';
          const inside = (n) => { const b = n.getBoundingClientRect(); return b.left >= -1 && b.top >= -1 && b.right <= innerWidth + 1 && b.bottom <= innerHeight + 1; };
          const foot = [...document.querySelectorAll('.ts-foot button')].filter(seen);
          const staff = document.querySelector('.ts-chart').getBoundingClientRect();
          // The answer panel clips its contents, so judge the part a finger can reach.
          const panel = document.querySelector('.ts-task > .note-entry').getBoundingClientRect();
          const reach = (n) => { const b = n.getBoundingClientRect(); return { left: b.left, right: b.right, top: Math.max(b.top, panel.top), bottom: Math.min(b.bottom, panel.bottom) }; };
          const pads = [...document.querySelectorAll('.ts-task .answers .answer')].filter(seen);
          const overlap = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
          return {
            foot: foot.map((b) => [b.textContent, inside(b), Math.round(b.getBoundingClientRect().height)]),
            staff: [Math.round(staff.width), Math.round(staff.height)],
            out: pads.filter((b) => !inside(b)).length, pads: pads.length,
            covered: pads.filter((b) => foot.some((f) => overlap(reach(b), f.getBoundingClientRect()))).length,
            short: Math.round(Math.min(...pads.map((b) => { const x = reach(b); return x.bottom - x.top; }))),
            wide: document.documentElement.scrollWidth - innerWidth,
          };
        });
        await reviewScreenshot(p, { path: `${output}/${id}-${size}.png` });
        const at = id + ' at ' + size + ' ' + JSON.stringify(layout);
        assert.deepEqual(layout.foot.map((x) => x[0]), ['Stop practicing', 'Go team!'], at);
        assert.ok(layout.foot.every((x) => x[1] && x[2] >= 47), at);
        assert.ok(layout.pads && !layout.out && !layout.covered && layout.wide <= 1, at);
        assert.ok(layout.staff[1] >= 60, at);
      }
      if (id === 'piano-mallets') await wholeNames(p, 'practice');
    }));
  } finally { await c.close(); await Promise.all(pages.map((p) => p.context().close())); }
}

/** The announced cue never arrives, so a scored note replaces a practice note under the student's finger. */
async function handoff(port) {
  const c = await classroom(port, 7), p = await open(c.url);
  try {
    await c.start([p], 3);
    const surprise = async () => {
      await free(p);
      if (await btn(p, 'Practice').isVisible()) await btn(p, 'Practice').click();
      await mode(p, 'practice');
      await p.evaluate(() => { window.stalled = []; });
      // Deliver only the frame that opens this student's turn, with practice still on screen.
      await p.waitForFunction(() => {
        const last = window.stalled.map((x) => JSON.parse(x)).findLast((x) => x.classMode?.relay);
        return last?.classMode.relay.self.status === 'playing';
      }, undefined, { polling: 20, timeout: 30000 });
      assert.equal(await practising(p), 1);
    };
    const release = () => p.evaluate(() => {
      const last = window.stalled.at(-1);
      window.stalled = undefined;
      live.dispatchEvent(new MessageEvent('message', { data: last }));
    });
    const answers = async () => (await commands(p)).filter((x) => x === 'relayAnswer').length;
    await surprise();
    const before = await answers(), { points } = (await relayOf(p)).self;
    // A letter still waiting for its accidental, a held key repeating, and a finger already on its way down.
    await p.keyboard.down('f');
    await release();
    await p.waitForFunction(() => document.querySelector('.ts-yard').dataset.mode === 'turn', undefined, { polling: 10 });
    await p.keyboard.down('f');
    await p.locator('.answers button:visible:not(:disabled)').first().dispatchEvent('pointerdown', { button: 0, isPrimary: true, pointerId: 7 });
    await p.keyboard.press('d'); // In this student's range, so an open turn would take it.
    await p.waitForTimeout(250);
    assert.equal(await answers(), before, 'a stale press reached a scored turn');
    assert.equal((await relayOf(p)).self.status, 'playing');
    await p.keyboard.up('f');
    await p.waitForTimeout(450);
    await turn(p);
    assert.equal(await answers(), before + 1, 'the real answer still counts');
    assert.equal((await relayOf(p)).self.points, points + 1);

    // Announced turns open on time: the first press after the boundary is the answer.
    await heading(p, 'You’re next!');
    await mode(p, 'turn');
    assert.equal(await p.locator('.answers button:not(:disabled)[aria-disabled=true]').count(), 0);
    await turn(p);
    assert.equal((await relayOf(p)).self.points, points + 2);
    console.log('PASS handoff: pending letter, key repeat, tap and new key stayed out of the scored turn');
  } finally { await c.close(); await p.context().close(); }
}

/** A key held across the Doghouse, its last note and a turn never answers anything by repeating or being let go.
 * This student last used valves, so the valve keys must do nothing either. */
async function held(port) {
  const c = await classroom(port, 7), p = await open(c.url, { instrument: 'trumpet', storage: hands('trumpet-bb') });
  try {
    await c.start([p], 3);
    await free(p);
    await btn(p, 'Practice').click();
    await mode(p, 'practice');
    const asked = await shownNote(p);
    for (const k of ['j', 'k', 'l', ' ']) { await p.keyboard.down(k); await p.waitForTimeout(200); await p.keyboard.up(k); }
    await p.waitForTimeout(300);
    if (await practising(p)) {
      assert.equal(await shownNote(p), asked);
      assert.doesNotMatch(await feedback(p), /Try|Correct/, 'a valve key answered a practice note');
    }
    // Held into the cue: a letter and a valve key stay out of the turn that follows.
    await p.waitForFunction(() => view.classMode.relay.self.distance === 2 || document.querySelector('.ts-next'), undefined, { polling: 30, timeout: 20000 });
    await p.keyboard.down('j');
    await p.keyboard.down('f');
    await mode(p, 'turn', { timeout: 20000 });
    await p.keyboard.down('f'); // Playwright marks this as a repeat.
    await p.keyboard.up('f');
    await p.keyboard.up('j');
    await p.waitForTimeout(450);
    assert.equal((await relayOf(p)).self.status, 'playing');
    await turn(p, false);
    let key;
    await comeBack(p, async (p, note) => {
      await p.waitForTimeout(120);
      if (key) { await p.keyboard.down(key); await p.keyboard.up(key); }
      await p.waitForTimeout(80);
      const arrow = note.accidental === 1 ? 'ArrowUp' : note.accidental === -1 ? 'ArrowDown' : undefined;
      if (arrow) await p.keyboard.down(arrow);
      key = note.letter.toLowerCase();
      await p.keyboard.down(key);
      if (arrow) await p.keyboard.up(arrow);
    });
    assert.equal((await relayOf(p)).self.errors ?? 0, 0);
    // The last letter is still down while the return is celebrated and practice comes back.
    // Near the front of the line the next turn can come first. It must be left alone in the same way.
    await p.waitForFunction(() => ['practice', 'turn'].includes(document.querySelector('.ts-yard').dataset.mode) && !document.querySelector('dialog[open]'), undefined, { polling: 30, timeout: 25000 });
    const came = await practising(p) ? 'practice' : 'turn';
    await p.keyboard.down(key);
    await p.keyboard.up(key);
    await p.waitForTimeout(500);
    if (came === 'turn') assert.equal((await relayOf(p)).self.status, 'playing');
    else if (await practising(p)) assert.doesNotMatch(await feedback(p), /Try|Correct/, 'a held key answered a practice note');
    const list = await commands(p);
    const { points } = (await relayOf(p)).self;
    assert.deepEqual([list.filter((x) => x === 'relayAnswer').length, list.filter((x) => x === 'relayPractice').length], [points + 1, 5]);
    console.log('PASS held: keys held into a turn and out of the Doghouse answered nothing · then ' + came);
  } finally { await c.close(); await p.context().close(); }
}

/** F for E♯ is right and earns its lesson, C for B♯ another. Practice, turns and the Doghouse each show only their own. */
async function lessons(port) {
  const scale = captureRange(normalizePreset({ id: 'custom-sharp', name: 'C♯ scale', clef: 'treble', range: ['C4', 'C5'],
    content: 'lines-and-spaces', key: keySignature('C#'), accidentals: 'key-only' }), false, false);
  const notes = scale.pool.filter((x) => /^[EB]♯/.test(x));
  assert.equal(notes.length, 2);
  const c = await classroom(port, 7), p = await open(c.url);
  const plain = 'Correct!', taught = (note) => { const x = reinforcement(note, familiarName(note)); return x.text + x.spoken; };
  const partner = (note) => p.locator(`.answers button[data-letter="${familiarName(note).letter}"][data-accidental="0"]:visible`).first().tap();
  const says = (text) => p.waitForFunction((x) => document.querySelector('.ts-foot span').textContent === x, text, { polling: 20, timeout: 3000 });
  const inPractice = async (byPartner) => {
    const note = await practiceNote(p);
    await (byPartner ? partner(note) : type(p, note));
    await says(byPartner ? taught(note) : plain);
  };
  /** Answers while the class's result is held back for a moment, so the page has time to say something too soon. */
  const quietly = async (answer) => {
    const before = await feedback(p);
    await p.evaluate(() => { window.stalled = []; });
    await answer();
    await delay(200);
    assert.equal(await feedback(p), before, 'a result was shown before the class sent it');
    await p.evaluate(() => { const held = stalled; window.stalled = undefined; for (const data of held) live.dispatchEvent(new MessageEvent('message', { data })); });
  };
  /** Every line shown from now until the student's status changes, with the status at that moment. */
  const watch = () => p.evaluate(() => {
    window.lines = [];
    const node = document.querySelector('.ts-foot span');
    window.watcher?.disconnect();
    window.watcher = new MutationObserver(() => lines.push([node.textContent, view.classMode.relay.self.status]));
    watcher.observe(node, { childList: true, characterData: true, subtree: true });
  });
  try {
    await c.start([p], 3, { source: scale.source, notes, input: 'names', instrument: '' });
    await free(p);
    await btn(p, 'Practice').press('Enter');
    await mode(p, 'practice');
    await inPractice(true);
    await inPractice(false);
    await inPractice(true);

    // A turn right after a practice lesson. Its own lesson comes only with the class's result.
    await mode(p, 'turn', { timeout: 30000 });
    await watch();
    const { note } = await relayOf(p);
    assert.equal(/sounds like/.test(await feedback(p)), false);
    await quietly(() => partner(note));
    await says(taught(note) + ' +1 point');
    const lines = await p.evaluate(() => lines);
    assert.ok(lines.filter(([text]) => /sounds like/.test(text)).every(([text, status]) => status === 'waiting' && text === taught(note) + ' +1 point'), JSON.stringify(lines));
    await reviewScreenshot(p, { path: output + '/lesson-turn.png' });
    await mode(p, 'practice', { timeout: 12000 });
    assert.equal(await feedback(p), 'Just for you');
    await inPractice(false);

    // The Doghouse, ending on a lesson.
    await turn(p, false);
    await mode(p, 'dog');
    const inDoghouse = async (byPartner) => {
      const { self, note } = await relayOf(p);
      await p.waitForFunction(() => !document.querySelector('.answers button:not(:disabled)[aria-disabled=true]'), undefined, { polling: 20 });
      await quietly(() => (byPartner ? partner(note) : type(p, note)));
      await p.waitForFunction((n) => view.classMode.relay.self.progress === n || view.classMode.relay.self.status === 'earned', self.progress + 1, { polling: 20 });
      await says(byPartner ? taught(note) : plain);
      return note;
    };
    for (const byPartner of [true, false, true, true]) await inDoghouse(byPartner);
    // Start the last one early in someone else's four beats, so the return leaves time to practice.
    const at = c.teacher.r.turn;
    await until(() => c.teacher.r.turn > at);
    await inDoghouse(true);
    await btn(p, 'Continue').click();
    await btn(p, 'Practice').click();
    await mode(p, 'practice');
    assert.equal((await relayOf(p)).self.feedback, plain, 'the class last said exactly what practice is about to say');
    await inPractice(false);
    assert.equal(await feedback(p), plain, 'the last Doghouse lesson appeared under a practice note');
    await reviewScreenshot(p, { path: output + '/lesson-practice.png' });
    await inPractice(true);
    await inPractice(false);
    console.log('PASS lessons: practice, a turn and the Doghouse each taught only their own note, after the result');
  } finally { await c.close(); await p.context().close(); }
}

/** Rows and frames counted by the server itself, with and without busy practice. */
async function traffic() {
  const here = fileURLToPath(new URL('.', import.meta.url)), state = await mkdtemp(join(tmpdir(), 'tuno-practice-'));
  const port = await new Promise((resolve) => { const s = createServer(); s.listen(0, () => { const { port } = s.address(); s.close(() => resolve(port)); }); });
  const child = spawn('./node_modules/.bin/wrangler', ['dev', 'capacity-meter.js', '--assets', '../dist/hosted', '--port', String(port), '--inspector-port', '0', '--persist-to', state],
    { cwd: here, detached: true, stdio: 'ignore', env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' } });
  let c, p;
  try {
    for (let i = 0; ; i++) {
      if ((await fetch(`http://localhost:${port}/class-api/none`).catch(() => {}))?.status === 404) break;
      assert.ok(i < 150, 'Wrangler did not start');
      await delay(200);
    }
    c = await classroom(port, 7);
    p = await open(c.url);
    let answer;
    c.teacher.ws.addEventListener('message', (e) => { const data = JSON.parse(e.data); if (data.meter) answer?.(data.meter); });
    const { teacher } = c, state = teacher.ws.onmessage;
    teacher.ws.onmessage = (e) => { if (!e.data.startsWith('{"meter"')) state(e); };
    const meter = () => new Promise((resolve) => { answer = resolve; teacher.ws.send('meter'); });
    await c.start([p], 0);
    await turn(p, false);
    await status(p, 'out');
    const windows = { practising: [], idle: [] };
    let presses = 0;
    for (let i = 0; i < 6; i++) {
      const busy = i % 2 === 0;
      if (busy !== !!(await practising(p))) await btn(p, busy ? 'Practice' : 'Stop practicing').click();
      // Between one handoff's answers and the next, the game itself is silent.
      const { turn: at } = teacher.r;
      await until(() => teacher.r.turn > at && !c.seats.some((s) => s.r.note));
      await delay(120);
      const now = teacher.r.turn, a = await meter(), sentBefore = (await commands(p)).length, frames = c.stats.frames;
      if (busy) for (let n = 0; n < 15; n++) { await p.keyboard.press('abcdefg'[n % 7]); presses++; await delay(70); }
      else await delay(1300);
      const b = await meter();
      assert.equal(teacher.r.turn, now, 'measured inside one quiet window');
      windows[busy ? 'practising' : 'idle'].push({ read: b.rowsRead - a.rowsRead, written: b.rowsWritten - a.rowsWritten, alarms: b.alarms - a.alarms, frames: c.stats.frames - frames, sent: (await commands(p)).length - sentBefore });
    }
    const none = { read: 0, written: 0, alarms: 0, frames: 0, sent: 0 };
    for (const w of [...windows.idle, ...windows.practising]) assert.deepEqual(w, none);
    console.log(`PASS traffic: ${presses} practice key presses, 0 messages, 0 rows read, 0 rows written, 0 alarms, same as idle`);
  } finally {
    await c?.close().catch(() => {});
    await p?.context().close();
    try { process.kill(-child.pid, 'SIGTERM'); } catch { /* Already gone. */ }
    await delay(300);
    await rm(state, { recursive: true, force: true });
  }
}

const port = Number(new URL(process.env.CLASSROOM_URL ?? 'http://localhost:8787').port);
try {
  if (wants('turns')) await turns(port);
  if (wants('recovery')) await recovery(port);
  if (wants('sole')) await sole(port);
  if (wants('out')) await out(port);
  if (wants('ending')) await ending(port);
  if (wants('methods')) await methods(port);
  if (wants('inputs')) {
    await inputRound(port, inputs.slice(0, 4));
    console.log('PASS inputs: flute, alto saxophone, clarinet and horn answer by name at', viewportProfiles.length, 'sizes');
  }
  if (wants('hands')) {
    await Promise.all([inputRound(port, inputs.slice(4)), doghouseNames(port)]);
    console.log('PASS hands: students who last used trumpet, tuba, violin and piano controls answer by name at', viewportProfiles.length, 'sizes');
  }
  if (wants('handoff')) await handoff(port);
  if (wants('held')) await held(port);
  if (wants('lessons')) await lessons(port);
  if (wants('traffic')) await traffic();
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
