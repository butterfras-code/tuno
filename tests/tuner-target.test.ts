import test from 'node:test';
import assert from 'node:assert/strict';
import { NOTE_HOLD_CENTS, noteFrequency, noteName, steadyPitch } from '../src/music/pitch.ts';
import { createPracticeStore, fromTarget, pitchReading, rawPitchReading } from '../src/practice/state.ts';
import { keepPreferences } from '../src/practice/preferences.ts';
import { captureTools } from '../src/practice/sharing.ts';

const hz = (note: number, cents = 0) => noteFrequency(note) * 2 ** (cents / 1200);
function listening() {
  const store = createPracticeStore();
  const hear = (note: number, cents = 0) => store.dispatch({ type: 'audio', value: { micStatus: 'listening', liveHz: hz(note, cents), displayHz: hz(note, cents) } });
  const shown = () => { const reading = pitchReading(store.get()); return reading && [noteName(reading.concertNote), Math.round(reading.cents) + 0]; };
  return { store, hear, shown };
}

test('a pitch on the line between two notes keeps the note it has', () => {
  const { hear, shown } = listening();
  hear(69, 40);
  for (const cents of [49, 51, 58, 47, 61, 50.1]) { hear(69, cents); assert.deepEqual(shown()?.[0], 'A4', `${cents}`); }
  hear(69, NOTE_HOLD_CENTS + 1);
  assert.deepEqual(shown(), ['B♭4', -37]);
  // The same line approached from above keeps B-flat.
  for (const cents of [55, 49, 40]) { hear(69, cents); assert.equal(shown()?.[0], 'B♭4', `${cents}`); }
  hear(69, 37);
  assert.deepEqual(shown(), ['A4', 37]);
});

test('a real change of note shows at once, up or down', () => {
  const { hear, shown } = listening();
  hear(69, 20); hear(70); assert.deepEqual(shown(), ['B♭4', 0]);
  hear(69); assert.deepEqual(shown(), ['A4', 0]);
  hear(58, -45); assert.deepEqual(shown(), ['B♭3', -45]);
});

test('unclear sound keeps the note, silence and stopping let go of it', () => {
  const { store, hear, shown } = listening();
  hear(69, 45);
  store.dispatch({ type: 'audio', value: { micStatus: 'unreliable', liveHz: null, displayHz: null } });
  assert.equal(shown(), null);
  hear(69, 55); assert.equal(shown()?.[0], 'A4');
  store.dispatch({ type: 'audio', value: { micStatus: 'no-signal', liveHz: null, displayHz: null } });
  hear(69, 55); assert.equal(shown()?.[0], 'B♭4');
  store.dispatch({ type: 'audio', value: { micStatus: 'idle', liveHz: null, displayHz: null } });
  assert.equal(store.get().heldNote, null);
});

test('a moved target keeps the note around it and leaves the cents true', () => {
  const { store, hear, shown } = listening();
  store.dispatch({ type: 'tuner-target', value: 30 });
  for (const cents of [30, 60, 79]) { hear(66, cents); assert.deepEqual(shown(), ['F♯4', cents]); }
  assert.equal(Math.round(rawPitchReading(store.get())!.cents), 79);
  store.dispatch({ type: 'audio', value: { micStatus: 'no-signal', displayHz: null, liveHz: null } });
  hear(66, 90); assert.deepEqual(shown(), ['G4', -10]);
  const lowered = steadyPitch(hz(73, -14), 440, 2, null, -14);
  assert.equal(lowered.concertNote, 73); assert.equal(lowered.writtenNote, 75);
  assert.ok(Math.abs(lowered.cents + 14) < 1e-6);
});

test('the target takes whole cents within 40 and returns to the center on leaving the Tuner', () => {
  const { store } = listening();
  for (const value of [41, -41, 2.5, Number.NaN]) { store.dispatch({ type: 'tuner-target', value }); assert.equal(store.get().tunerTarget, 0); }
  store.dispatch({ type: 'tuner-target', value: -14 });
  store.dispatch({ type: 'tuner-view', value: 'trail' });
  store.dispatch({ type: 'audio', value: { micStatus: 'idle' } });
  store.dispatch({ type: 'focus', value: 'tuner' });
  assert.equal(store.get().tunerTarget, -14);
  store.dispatch({ type: 'focus', value: 'tone' });
  store.dispatch({ type: 'focus', value: 'tuner' });
  assert.equal(store.get().tunerTarget, 0);
});

test('the view is remembered, and a target is never saved or shared', () => {
  let data: string | null = null;
  const storage = { getItem: () => data, setItem: (_key: string, value: string) => { data = value; } };
  const { store } = listening();
  keepPreferences(store, storage);
  store.dispatch({ type: 'tuner-view', value: 'trail' });
  store.dispatch({ type: 'tuner-target', value: 30 });
  const next = createPracticeStore();
  keepPreferences(next, storage);
  assert.equal(next.get().tunerView, 'trail');
  assert.equal(next.get().tunerTarget, 0);
  assert.doesNotMatch(data!, /tunerTarget|heldNote/);
  assert.equal('tunerTarget' in captureTools(store), false);
  assert.equal('tunerView' in captureTools(store), false);
});

test('Uno tips his head with the pitch, and lying down or sitting pretty comes first', async () => {
  const { listen, state } = await import('../src/official/shared/ui/uno/story/acting.js');
  const at = (cents: number, glad = 0) => listen(state('rest'), { cents, glad, amount: 1 }) as unknown as Record<string, number>;
  assert.ok(at(-40).head! < at(0).head! && at(0).head! < at(40).head!);
  assert.equal(at(0).turn, 0, 'he faces the player');
  assert.ok(at(0, 1).mouth! > at(0).mouth!, 'he smiles in tune');
  assert.equal(at(500).head, at(50).head);
  const asleep = state('sleep');
  assert.equal(listen(asleep, { cents: 40, glad: 0, amount: 1 }), asleep);
  assert.equal(listen(state('rest'), { cents: 40, glad: 0, amount: 0 }).beg, state('rest').beg);
});

test('in Trail a moved house is what the words measure from', () => {
  const { store, hear } = listening();
  const says = () => fromTarget(store.get())?.words ?? null;
  store.dispatch({ type: 'tuner-view', value: 'trail' });
  hear(69, 0); assert.equal(says(), null, 'the usual wording at 0');
  for (const [target, rows] of [
    [15, [[0, '15 cents below target'], [15, 'On target'], [19, '4 cents above target'], [14, '1 cent below target'], [-20, '35 cents below target']]],
    [-15, [[0, '15 cents above target'], [-15, 'On target'], [-19, '4 cents below target'], [-14, '1 cent above target'], [20, '35 cents above target']]],
  ] as const) {
    store.dispatch({ type: 'tuner-target', value: target });
    for (const [cents, words] of rows) {
      hear(69, cents);
      assert.equal(says(), words);
    }
  }
  store.dispatch({ type: 'tuner-view', value: 'dial' }); assert.equal(says(), null, 'Dial keeps the plain reading');
  store.dispatch({ type: 'tuner-view', value: 'trail' }); store.dispatch({ type: 'tuner-target', value: 0 });
  hear(69, 8); assert.equal(says(), null);
});
