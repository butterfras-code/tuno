import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { FingeringWarmUp, OPEN_LIFTED_MS, OPEN_SEEN_MS, warmUpLesson, type WarmUpLesson } from '../src/apps/tunotes/engine/fingering-warm-up.ts';
import { FINGERING_SETTLE_MS } from '../src/shared/input/fingering-policy.ts';
import { HeldFingers } from '../src/shared/input/held-fingers.ts';
import { acceptsFingering, OPEN_FINGERING } from '../src/apps/tunotes/domain/fingering.ts';
import { inputInstruments, instrumentAvailability } from '../src/apps/tunotes/domain/input.ts';
import { binaryFingering } from '../src/shared/input/fingering-code.ts';
import { markWarmUpSeen, warmUpUnneeded } from '../src/apps/tunotes/persistence/fingering-warm-up.ts';

const fingered = inputInstruments.filter(item => item.instrument);
const lessons = fingered.map(item => warmUpLesson(item.value)!);
const wait = (ms: number) => mock.timers.tick(ms);
beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }));
afterEach(() => mock.timers.reset());

/** Pads only. There is no way to press Open here, as there is none on the screen. */
function hand(lesson: WarmUpLesson) {
  const events: (string | undefined)[] = [];
  const warmUp = new FingeringWarmUp(lesson, event => { if (event) events.push(event); });
  const fingers = new HeldFingers();
  const position = (label: string) => lesson.chart.fingers.find(finger => finger.label === label)!.position;
  const send = (changed: boolean) => { if (changed) warmUp.change(fingers.code); };
  const h = {
    warmUp, events,
    down: (...labels: string[]) => { for (const label of labels) send(fingers.down(label, position(label))); },
    up: (...labels: string[]) => { for (const label of labels.length ? labels : warmUp.held) send(fingers.up(label)); },
    blur: () => { fingers.reset(); warmUp.change(fingers.code, false); },
    /** Reach the exact shape, then hold it for Practice's own recognition time. */
    hold: (labels: readonly string[]) => { h.up(...warmUp.held.filter(label => !labels.includes(label))); h.down(...labels.filter(label => !warmUp.held.includes(label))); wait(FINGERING_SETTLE_MS); },
    /** Play up to the open note, with the last held note still down. */
    toOpen: (lights: boolean) => { warmUp.start(lights); while (warmUp.note!.hold.length) h.hold(warmUp.note!.hold); },
  };
  return h;
}

test('every instrument with fingering input has a warm-up, and nothing else does', () => {
  assert.equal(lessons.length, 10);
  for (const [i, lesson] of lessons.entries()) assert.ok(lesson, fingered[i]!.value);
  for (const value of ['piano', 'flute', '']) assert.equal(warmUpLesson(value), undefined);
});

test('an open note always follows a held one, and every shape is in the app’s own chart', () => {
  for (const { value, notes, chart, starter } of lessons) {
    assert.equal(notes.length, 4, value);
    const open = notes.map(note => !note.hold.length);
    assert.ok(open.includes(true), `${value} teaches lifting into Open`);
    assert.equal(open[0], false, `${value} never starts on Open`);
    assert.ok(open.every((now, i) => !now || !open[i - 1]), `${value} never has two open notes in a row`);
    assert.ok(notes.some((note, i) => i && note.hold.length && notes[i - 1]!.hold.some(label => note.hold.includes(label)) && note.hold.join() !== notes[i - 1]!.hold.join()), `${value} changes with a shared finger`);
    for (const note of notes) {
      const code = binaryFingering(note.hold.map(label => chart.fingers.find(finger => finger.label === label)!.position));
      assert.ok(acceptsFingering(chart, note.pitch, code), `${value} ${note.pitch.letter}${note.pitch.octave}`);
    }
    assert.equal(instrumentAvailability(fingered.find(item => item.value === value)!, starter).disabled, false, `${value} offers notes that fit`);
  }
});

for (const lesson of lessons) for (const lights of [true, false]) {
  const name = `${lesson.value}, ${lights ? 'with' : 'without'} lights`;
  test(`${name}: all four notes land with nothing but holding and lifting`, () => {
    const h = hand(lesson);
    h.warmUp.start(lights);
    for (const note of lesson.notes) { if (note.hold.length) h.hold(note.hold); else { h.up(); wait(OPEN_SEEN_MS); } }
    assert.equal(h.warmUp.finished, true);
    assert.deepEqual(h.events, ['landed', 'landed', 'landed', 'finished']);
  });
  const routes: Record<string, (h: ReturnType<typeof hand>) => void> = {
    'a normal lift after reading': h => { wait(1500); h.up(); },
    'one finger at a time, slowly': h => { for (const label of h.warmUp.held.reverse()) { wait(600); h.up(label); } },
    'an early lift, before the note was up long': h => { wait(20); h.up(); },
    'a wrong finger, then a lift': h => { h.down(lesson.chart.fingers.map(f => f.label).find(label => !h.warmUp.held.includes(label)) ?? '1'); wait(800); h.up(); },
    'a lift, a new wrong finger, then a lift': h => { h.up(); wait(100); h.down('2'); wait(900); h.up(); },
    'Show me, then a lift': h => { h.warmUp.showMe(); wait(900); h.up(); },
    'Show me with the fingers already up': h => { h.up(); h.warmUp.showMe(); },
    'the window losing focus': h => { wait(300); h.blur(); },
    'a hidden tab that comes back': h => { h.blur(); h.warmUp.setVisible(false); wait(5000); h.warmUp.setVisible(true); },
  };
  for (const [route, lift] of Object.entries(routes)) test(`${name}: Open lands by ${route}`, () => {
    const h = hand(lesson);
    h.toOpen(lights); const open = h.warmUp.index;
    lift(h); wait(OPEN_SEEN_MS + OPEN_LIFTED_MS);
    assert.equal(h.warmUp.index, open + 1);
    assert.equal(h.warmUp.held.length, 0);
    assert.doesNotMatch(h.warmUp.prompt.text, /press|tap|space|button/i);
  });
}

test('resting fingers never skip a note: Open waits until it has been seen, and a held note always needs fingers', () => {
  const h = hand(lessons.find(lesson => lesson.value === 'trumpet-bb')!);
  h.warmUp.start(true); wait(60_000);
  assert.equal(h.warmUp.index, 0, 'no clock');
  h.toOpen(true); h.up(); wait(OPEN_SEEN_MS - 1);
  assert.equal(h.warmUp.index, 2, 'the open note is still being shown');
  wait(1); assert.equal(h.warmUp.index, 3);
  wait(60_000); assert.equal(h.warmUp.index, 3, 'fingers left up do not answer the next note');
  h.toOpen(true); wait(5000); assert.equal(h.warmUp.index, 2, 'held fingers do not answer an open note');
  h.blur(); h.warmUp.setVisible(false); wait(60_000);
  assert.equal(h.warmUp.index, 2, 'a hidden note waits');
});

test('mistakes keep the same note, and a quick tap gets an answer', () => {
  const h = hand(lessons.find(lesson => lesson.value === 'trumpet-bb')!);
  h.warmUp.start(true);
  assert.equal(h.warmUp.prompt.text, 'Hold 1.');
  h.down('1'); wait(80); h.up();
  assert.equal(h.warmUp.prompt.text, 'Hold it a little longer.');
  h.down('3'); wait(FINGERING_SETTLE_MS);
  assert.equal(h.warmUp.prompt.text, 'Not yet. Lift 3. Hold 1.');
  h.up(); assert.equal(h.warmUp.index, 0);
  h.hold(['1']); assert.equal(h.warmUp.prompt.text, 'Keep 1 down. Add 2.');
  h.hold(['1', '2']); assert.equal(h.warmUp.prompt.text, 'Lift both.');

  h.up(); h.warmUp.start(false);
  h.down('2'); wait(FINGERING_SETTLE_MS);
  assert.equal(h.warmUp.prompt.text, 'Not yet. Try again.'); assert.equal(h.warmUp.cues.size, 0);
  h.up(); h.warmUp.showMe(); assert.equal(h.warmUp.prompt.text, 'Hold 1.'); assert.equal(h.warmUp.cues.get('1'), 'hold');
  h.hold(['1']); assert.equal(h.warmUp.cues.size, 0, 'help is for one note');
  wait(FINGERING_SETTLE_MS); assert.equal(h.warmUp.index, 1, 'the kept finger is not a wrong answer');
  h.hold(['1', '2']); h.up('2'); wait(FINGERING_SETTLE_MS);
  assert.deepEqual([h.warmUp.prompt.text, h.warmUp.missed], ['Keep going…', false], 'lifting one finger at a time is not a miss');
});

test('nothing happens after it is closed', () => {
  const h = hand(lessons[0]!);
  h.toOpen(true); h.up(); h.warmUp.dispose(); const count = h.events.length;
  wait(5000); assert.equal(h.events.length, count);
});

test('only real earlier use counts as knowing fingerings', () => {
  const values = new Map<string, string>();
  const real = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    get length() { return values.size; }, key: (i: number) => [...values.keys()][i] ?? null,
    getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value) } });
  const profile = (answer: unknown) => ({ profiles: [{ contexts: [{ notes: { F4: [{ answer }] } }] }] }) as unknown as Parameters<typeof warmUpUnneeded>[0];
  const none = { profiles: [] };
  try {
    for (const [key, value] of [['tunotes:input-method', 'instrument'], ['tunotes:input-instrument', 'trumpet-bb'], ['tunotes:grip:portrait', '{"position":"bottom"}'], ['tunotes:finger-spacing', 'regular']]) values.set(key!, value!);
    assert.equal(warmUpUnneeded(none), false, 'a saved choice and default layout values are not use');
    assert.equal(warmUpUnneeded(profile({ letter: 'F', accidental: 0 })), false);
    assert.equal(warmUpUnneeded(profile({ kind: 'fingering', code: OPEN_FINGERING })), true);
    for (const [key, value] of [['tunotes:fingering-tip-dismissed', 'true'], ['tunotes:hand-fit:v1:trumpet-bb:3:portrait:touch:regular', '{}'], ['tunotes:arrangement-v2:violin:bottom:portrait', 'true']]) {
      values.set(key!, value!); assert.equal(warmUpUnneeded(none), true, key); values.delete(key!);
    }
    assert.equal(warmUpUnneeded(none), false);
    markWarmUpSeen(); assert.equal(values.get('tunotes:fingering-warm-up'), 'seen');
    values.clear(); assert.equal(warmUpUnneeded(none), true, 'remembered for the visit when nothing can be saved');
  } finally { if (real) Object.defineProperty(globalThis, 'localStorage', real); else delete (globalThis as { localStorage?: unknown }).localStorage; }
});
