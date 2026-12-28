// E♯, B♯, C♭ and F♭ in Class Mode. Official build and local Wrangler.
// A class gets every note of the key.
// F for E♯ is reinforced only where the class has said that the answer was right.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from '../scripts/test-browsers.mjs';
import { answerName, printedNote } from '../scripts/notes-setup-helpers.mjs';
import { keySignature, pitchLabel } from '../src/apps/tunotes/domain/notation.ts';
import { normalizePreset } from '../src/apps/tunotes/domain/presets.ts';
import { defaultTimed } from '../src/apps/tunotes/engine/challenge.ts';
import { emptySnapshot } from '../src/apps/tunotes/persistence/store.ts';
import { captureRange } from '../src/apps/tunotes/sharing.ts';

const base = process.env.CLASSROOM_URL ?? 'http://localhost:8787', output = new URL('../dist/validation/uncommon-range/', import.meta.url);
await mkdir(output, { recursive: true });
const source = (id, key, range) => ({ id, name: `${key} scale`, clef: 'treble', range, content: 'lines-and-spaces', key: keySignature(key), accidentals: 'key-only' });
const sharp = source('custom-sharp', 'F#', ['F4', 'F5']), flat = source('custom-flat', 'Cb', ['C4', 'C5']);
const own = captureRange(normalizePreset(sharp), false, false);
const settings = (mode, range) => ({ mode, ranges: [range], pace: 'instant', intro: false, rules: defaultTimed, format: 'turns' });
const browser = await ({ chromium, firefox })[process.env.TUNO_BROWSER || 'chromium'].launch(), errors = [];
const btn = (page, name) => page.getByRole('button', { name, exact: true });
const answer = (page, note) => page.locator('.answers:visible').getByRole('button', { name: answerName(note), exact: true }).first();
async function seat(local = {}) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 650 }, hasTouch: true });
  await context.addInitScript(local => {
    for (const [key, value] of Object.entries(local)) if (!localStorage.getItem(key)) localStorage.setItem(key, value);
    window.WebSocket = class extends WebSocket { constructor(...args) { super(...args); window.socket = this; this.addEventListener('message', event => { const data = JSON.parse(event.data); if (data.role) window.view = data; if (data.error) window.rejected = data.error;
      // The class picks notes by chance. A test can make this page read one, with the server's own timing for everything else.
      if (!event.isTrusted || !sessionStorage.getItem('test-asks-e-sharp') || !data.classMode?.prompt) return;
      data.classMode.prompt.pitch = { letter: 'E', accidental: 1, octave: 5 }; if ('answer' in data.classMode.prompt) data.classMode.prompt.answer = 'E♯';
      event.stopImmediatePropagation(); this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(data) }));
    }); } };
  }, local);
  const page = await context.newPage(); page.setDefaultTimeout(10000); page.on('pageerror', error => errors.push(error.message)); return page;
}
const played = async (page, count, staff) => { const seen = new Set(); for (let i = 0; i < count; i++) { const note = await printedNote(page, staff); seen.add(note); await answer(page, note).click(); } return seen; };
try {
  const saved = presetId => { const data = emptySnapshot(); data.customPresets.push(sharp, flat); data.configuration.presetId = presetId; return { 'tunotes:data:v1': JSON.stringify(data) }; };
  const [teacher, assigned, personal] = await Promise.all([seat(saved('custom-sharp')), seat(), seat({ 'tunotes:class-personal-range': JSON.stringify(own) })]);
  await teacher.goto(base); await btn(teacher, 'Start class').click();
  const join = await teacher.locator('.suite-menu-body a').getAttribute('href');
  await Promise.all([assigned, personal].map(page => page.goto(join)));

  // The teacher's F♯ major reaches the class with all seven notes, and nothing is left out.
  await teacher.goto(base + '/notes/');
  await btn(teacher, 'Live together').click();
  await teacher.locator('.teacher-launch-summary').filter({ hasText: 'Range · ' }).waitFor(); assert.doesNotMatch(await teacher.locator('.teacher-launch-summary').textContent(), /leaves out/);
  await teacher.screenshot({ path: new URL('teacher-f-sharp.png', output).pathname });
  await btn(teacher, 'Start with class').click(); await btn(teacher, 'Start round').click();
  await teacher.waitForFunction(() => window.view?.classMode?.notes);
  const sent = await teacher.evaluate(() => view.classMode.notes.ranges[0]);
  assert.equal(sent.pool.join(' '), 'F♯4 G♯4 A♯4 B4 C♯5 D♯5 E♯5 F♯5');

  const launch = message => teacher.evaluate(message => { window.rejected = undefined; socket.send(JSON.stringify({ action: 'launch', round: view.round, closeCurrent: !!view.open, ...message })); }, message);
  const round = await teacher.evaluate(() => view.round);
  await launch({ activity: 'practice', rangePolicy: 'assigned', settings: settings('practice', own) });
  await teacher.waitForFunction(round => view.round !== round, round);
  assert.deepEqual(await teacher.evaluate(() => view.classMode.notes.ranges[0].pool), sent.pool);
  await btn(assigned, 'Begin').click(); await assigned.locator('.practice-play').waitFor();
  const heard = await played(assigned, 40); assert.ok(heard.has('E♯5')); assert.ok(heard.size > 4);
  assert.match(await assigned.locator('#practice-counts').textContent(), /40 correct \/ 40 attempts/);

  // C♭ major goes out whole too.
  const kept = await teacher.evaluate(() => view.round);
  await launch({ activity: 'practice', rangePolicy: 'assigned', settings: settings('practice', captureRange(normalizePreset(flat), false, false)) });
  await teacher.waitForFunction(kept => window.view?.round !== kept, kept); assert.equal(await teacher.evaluate(() => window.rejected), undefined);
  await assigned.waitForFunction(() => window.view?.classMode?.notes?.ranges[0].source.key.fifths === -7); await btn(assigned, 'Begin').click(); await assigned.locator('.practice-play').waitFor();
  const flats = await played(assigned, 40); assert.ok(['C♭4', 'C♭5'].some(note => flats.has(note)) && flats.has('F♭4')); await assigned.screenshot({ path: new URL('student-c-flat.png', output).pathname });

  // A student's own range has every note.
  await launch({ activity: 'practice', rangePolicy: 'personal', settings: settings('practice', own) });
  await btn(personal, 'Begin').click(); await personal.locator('.practice-play').waitFor();
  assert.ok((await played(personal, 40)).has('E♯5'));

  // Teacher-led notes: nothing on the page tells a right answer from a wrong one until the teacher reveals it.
  await assigned.evaluate(() => sessionStorage.setItem('test-asks-e-sharp', '1'));
  await launch({ activity: 'practice', rangePolicy: 'assigned', collective: true, settings: settings('practice', own) });
  const receipt = assigned.locator('.class-note-round p[role=status]'), revealed = assigned.locator('.class-answer');
  const ledNote = async (name, press, expected, after) => {
    await answer(assigned, 'E♯').waitFor(); await press();
    await receipt.filter({ hasText: /^Answer received/ }).waitFor(); assert.equal(await receipt.textContent(), expected);
    assert.equal(await revealed.isVisible(), false); assert.doesNotMatch(await assigned.locator('.class-note-round').textContent(), /sounds like|Correct/);
    await btn(teacher, 'Reveal answer').click(); await revealed.waitFor();
    assert.equal(await revealed.textContent(), after); assert.equal(await receipt.textContent(), expected);
    // The badge never covers the notation, at any size.
    for (const [width, height] of [[390, 844], [344, 882], [844, 390], [820, 1180], [1366, 650]]) {
      await assigned.setViewportSize({ width, height });
      const [marks, covered] = await assigned.evaluate(() => {
        const box = document.querySelector('.class-answer').getBoundingClientRect(), marks = [...document.querySelectorAll('.class-staff .staff *')].filter(node => node.getBBox && !node.children.length).map(node => node.getBoundingClientRect());
        return [marks.length, marks.filter(r => r.left < box.right && r.right > box.left && r.top < box.bottom && r.bottom > box.top).length];
      });
      assert.ok(marks > 5); assert.equal(covered, 0, `${name} ${width}×${height}: the badge covers the notation`);
    }
    await assigned.screenshot({ path: new URL(`teacher-led-${name}.png`, output).pathname });
    const id = await assigned.evaluate(() => view.classMode.prompt.id); await btn(teacher, 'Next note').click();
    await assigned.waitForFunction(id => view.classMode.prompt.id !== id && !view.response, id);
  };
  await ledNote('partner', () => answer(assigned, 'E♯').click(), 'Answer received · F / E♯', 'Answer · E♯Correct! E♯ sounds like F.Correct! E sharp sounds like F.');
  await ledNote('exact', async () => { await assigned.keyboard.down('ArrowUp'); await assigned.keyboard.press('e'); await assigned.keyboard.up('ArrowUp'); }, 'Answer received · F / E♯', 'Answer · E♯');
  await ledNote('partner-of-another', () => assigned.keyboard.press('b'), 'Answer received · B / C♭', 'Answer · E♯');
  await ledNote('wrong', () => answer(assigned, 'F♯').click(), 'Answer received · F♯', 'Answer · E♯');
  await assigned.evaluate(() => sessionStorage.removeItem('test-asks-e-sharp'));

  // Hot Dog Relay deals from the student's own range, and Note Names can answer all of it.
  const { source: relaySource, pool } = own;
  await launch({ activity: 'hot-dog', rangePolicy: 'assigned', collective: true, settings: { players: 2, seats: [{ source: relaySource, notes: ['E♯5'], input: 'names', instrument: '' }], showKeySignature: false, speed: 'Classic' } });
  for (const page of [assigned, personal]) await btn(page, 'I’m ready').click();
  await teacher.waitForFunction(() => view.classMode?.relay?.ready?.length === 2);
  await teacher.evaluate(() => socket.send(JSON.stringify({ action: 'relayStart', round: view.round, cap: 3 })));
  await personal.waitForFunction(() => view.classMode?.relay?.note);
  assert.equal(pitchLabel(await personal.evaluate(() => view.classMode.relay.note)), 'E♯5'); assert.ok(pool.includes('E♯5'));
  await answer(personal, 'E♯').waitFor(); await personal.screenshot({ path: new URL('relay-e-sharp.png', output).pathname });

  // F is right for E♯. The page says why once the class has scored the turn.
  const notice = personal.locator('.ts-foot [role=status]'), lesson = 'Correct! E♯ sounds like F.Correct! E sharp sounds like F.';
  const verdicts = personal.evaluate(() => new Promise(resolve => {
    const seen = [], node = document.querySelector('.ts-foot [role=status]');
    new MutationObserver(() => { const self = view.classMode.relay.self; seen.push([node.textContent, self.status, self.points]); if (/point$/.test(node.textContent)) resolve(seen); }).observe(node, { childList: true, characterData: true, subtree: true });
  }));
  await answer(personal, 'E♯').click();
  const seen = await verdicts; assert.deepEqual(seen.at(-1), [lesson + ' +1 point', 'waiting', 1]);
  assert.ok(seen.slice(0, -1).every(([text]) => !/sounds like/.test(text)), 'nothing before the class has answered');
  await personal.screenshot({ path: new URL('relay-reinforced.png', output).pathname });

  // The Doghouse: a wrong note, then five right ones. Every right one shows the lesson, and the wrong one never does.
  await personal.waitForFunction(() => view.classMode.relay.self.status === 'playing', undefined, { timeout: 15000 });
  await answer(personal, 'B♯').click(); await personal.waitForFunction(() => view.classMode.relay.self.status === 'recovering');
  assert.match(await notice.textContent(), /^Wrong note · E♯$/);
  const press = async (note, progress) => { await answer(personal, note).click(); await personal.waitForFunction(progress => view.classMode.relay.self.progress === progress, progress); };
  await press('E♯', 1); await notice.filter({ hasText: lesson }).waitFor(); await personal.screenshot({ path: new URL('doghouse-reinforced.png', output).pathname });
  const prompt = await personal.evaluate(() => view.classMode.relay.self.prompt);
  await answer(personal, 'B♯').click(); await personal.waitForFunction(prompt => view.classMode.relay.self.prompt !== prompt, prompt);
  assert.equal(await notice.textContent(), 'Try E♯ again');
  await press('E♯', 2); assert.equal(await notice.textContent(), lesson);
  // The exact name, typed, gets ordinary praise.
  await personal.keyboard.down('ArrowUp'); await personal.keyboard.press('e'); await personal.keyboard.up('ArrowUp');
  await personal.waitForFunction(() => view.classMode.relay.self.progress === 3); assert.equal(await notice.textContent(), 'Correct!');
  assert.deepEqual(errors, []);
  console.log('Uncommon note rehearsal passed: sent whole by the teacher’s page, complete for a student’s own range, answerable in the relay, and reinforced only after the class says so.');
} finally { await browser.close(); }
