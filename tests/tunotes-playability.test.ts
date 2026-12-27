import test from 'node:test';
import assert from 'node:assert/strict';
import { expansionPlan, type NoteHistory } from '../src/apps/tunotes/engine/adaptive.ts';
import { Practice, type Observation } from '../src/apps/tunotes/engine/practice.ts';
import { malletRise, MicrophoneHold, soundsHigher } from '../src/apps/tunotes/engine/microphone.ts';
import { micGap } from '../src/apps/tunotes/ui/mic-gap.ts';
import { noteFrequency } from '../src/music/pitch.ts';
import { handCode } from '../src/shared/input/fingering-code.ts';
import { fingeringFor, type NoteAnswer } from '../src/apps/tunotes/domain/fingering.ts';
import { chromatic, pitchLabel, type SpelledPitch } from '../src/apps/tunotes/domain/notation.ts';
import { fingerprint, instruments, presets, stringInstruments, type Preset } from '../src/apps/tunotes/domain/presets.ts';
import { emptySnapshot, parseBackup } from '../src/apps/tunotes/persistence/store.ts';

const card = (id: string) => presets.find(p => p.id === id)!;
const strings = presets.filter(p => stringInstruments.some(i => i.id === p.instrument));
const labels = (pool: readonly SpelledPitch[]) => pool.map(pitchLabel);
function rng(seed = 7) { return () => { seed = (Math.imul(seed,1664525)+1013904223) >>> 0; return seed/2**32; }; }

/** An Adaptive round answered correctly the same way each time. */
function round(preset: Preset, canAnswer?: (pitch: SpelledPitch) => boolean, extra: ConstructorParameters<typeof Practice>[4] = {}) {
  const chart = fingeringFor(preset.instrument)!;
  const session = new Practice(preset, false, () => 0, rng(), { continueAfter: 'instant', adaptive: true, inputFingering: () => chart, canAnswer, ...extra });
  const added: string[] = [];
  let previous: string | undefined;
  return { session, added, play(count: number) {
    for (let i = 0; i < count; i++) {
      const fingerings = chart.pitches[chromatic(session.pitch)];
      assert.ok(fingerings, `${preset.id}: no fingering for ${pitchLabel(session.pitch)}`);
      const hand = handCode(fingerings[0]!);
      assert.notEqual(hand, previous, `${preset.id}: the same fingering twice in a row`);
      previous = hand;
      const before = labels(session.activePreset.pool);
      const answer: NoteAnswer = { kind: 'fingering', code: fingerings[0]!, instrument: preset.instrument };
      assert.ok(session.answer(session.token, answer)); assert.ok(session.last!.correct);
      added.push(...labels(session.activePreset.pool).filter(p => !before.includes(p)));
      session.advance(session.token);
    }
  } };
}
const playable = (preset: Preset) => (pitch: SpelledPitch) => !!fingeringFor(preset.instrument)!.pitches[chromatic(pitch)];

test('a string player keeps their fingerings through all the growth of every string card', () => {
  assert.equal(strings.length, 16);
  for (const preset of strings) {
    const game = round(preset, playable(preset));
    game.play(4000);
    const expected = expansionPlan(preset).flat().filter(playable(preset));
    assert.ok(expected.length, `${preset.id} has something to add`);
    assert.deepEqual(game.added, labels(expected), preset.id);
  }
});
test('growth passes over C♯4 on violin and tells the student only what was added', () => {
  const preset = card('violin-starter'), game = round(preset, playable(preset));
  game.play(60);
  assert.equal(game.added[0], 'B4');
  assert.match(game.session.announcement, /higher B/);
  // The saved count is a step of the full plan, as older versions wrote and read it.
  const learning = game.session.savedLearning;
  assert.equal(labels(expansionPlan(preset)[learning.expansionCount - 1]!)[0], game.added.at(-1));
  const data = emptySnapshot();
  data.profiles = [{ id: 'learner', name: 'Learner', adaptive: true, defaultPresetId: preset.id, results: [], contexts: [{
    fingerprint: fingerprint(preset, true), version: 1, updated: 1, learning, notes: game.session.learning.notes as Record<string, Observation[]> }] }];
  assert.deepEqual(parseBackup(JSON.stringify(data)).profiles[0]!.contexts[0]!.learning, learning);
});
test('progress saved with C♯4 returns to fingerings without it, and Note Names still asks for it', () => {
  const preset = card('violin-starter'), learning = { algorithmVersion: 1, expansionCount: 1 }, notes: NoteHistory = {};
  const names = new Practice(preset, false, () => 0, rng(), { adaptive: true, learning, notes });
  assert.deepEqual(labels(names.activePreset.pool), ['D4', 'E4', 'F♯4', 'G4', 'A4', 'C♯4']);
  const fingers = round(preset, playable(preset), { learning, notes });
  assert.deepEqual(labels(fingers.session.activePreset.pool), labels(preset.pool));
  fingers.play(60);
  assert.equal(fingers.added[0], 'B4');
});
test('changing to fingerings replaces a visible note they cannot play, and nothing else', () => {
  const preset = card('violin-starter');
  let fingering = false, now = 0;
  const open = (random: () => number) => new Practice(preset, false, () => now, random, { adaptive: true, continueAfter: 'correct',
    learning: { algorithmVersion: 1, expansionCount: 1 }, canAnswer: pitch => !fingering || playable(preset)(pitch) });
  const session = open(() => .999);
  assert.equal(pitchLabel(session.pitch), 'C♯4');
  session.keepAnswerable(); assert.equal(session.prompt, 1);
  fingering = true; now = 5000;
  session.keepAnswerable();
  assert.ok(playable(preset)(session.pitch)); assert.equal(session.prompt, 2); assert.equal(session.attempts, 0);
  const kept = session.pitch; session.keepAnswerable(); assert.equal(session.pitch, kept); assert.equal(session.prompt, 2);
  // “Until correct” repeats a missed note, unless the new input has no way to play it.
  fingering = false;
  const missed = open(() => .999);
  missed.answer(missed.token, { letter: 'D', accidental: 0 }); fingering = true; missed.keepAnswerable(); now += 1000;
  assert.ok(missed.advance(missed.token)); assert.ok(playable(preset)(missed.pitch));
});
test('Mallet Percussion counts the octave each instrument really sounds, and only those', () => {
  const pool = card('keyboards-two-octaves').pool.map(chromatic);
  for (const written of pool) for (const rise of [0, 12, 24]) assert.equal(written + rise - malletRise(written + rise, written), written);
  assert.notEqual(48 - malletRise(48, 60), 60, 'an octave too low');
  assert.notEqual(96 - malletRise(96, 60), 60, 'three octaves up');
  for (const asked of pool) for (const heard of [61, 63, 66, 85, 87]) if ((heard - asked) % 12) assert.notEqual(heard - malletRise(heard, asked), asked);
  // A wrong note keeps the octave of the instrument that has already been heard.
  assert.equal(88 - malletRise(88, 72, 24), 64);
  assert.deepEqual(instruments.filter(i => soundsHigher(i.id)).map(i => i.id), ['keyboards']);
});
test('Uno Says hears bells as the note it waits for, and one ringing bar never answers twice', () => {
  let asked = 60;
  const hold = new MicrophoneHold({ holdMs: 180, unexpectedHoldMs: 420, expectedNote: heard => heard !== undefined && heard - malletRise(heard, asked) === asked ? heard : asked });
  const play = (note: number, from: number) => { let at = 0; for (let t = from; t < from + 1000 && !at; t += 20) if (hold.update(t, noteFrequency(note), 0).answer !== undefined) at = t - from; return at; };
  assert.equal(play(84, 0), 180, 'C6 answers C4 after the short hold');
  asked = 72;
  assert.equal(play(84, 200), 0, 'the same bar is still ringing when C5 is asked');
  assert.equal(play(96, 1220), 180);
  assert.equal(play(86, 1420), 420, 'another note keeps the longer hold');
});
test('the microphone notice names what is out of reach and offers an answer that works', () => {
  const gap = (id: string) => { const preset = card(id), instrument = instruments.find(i => i.id === preset.instrument)!;
    return micGap(preset, instrument.transpose, !!fingeringFor(instrument.id)); };
  const quiet = presets.filter(p => instruments.some(i => i.id === p.instrument) && gap(p.id)).map(p => p.id).sort();
  // The open A string sounds A1 at 55 Hz, the detector's limit: a little flat and it is gone.
  assert.deepEqual(quiet, ['double-bass-starter-a', 'double-bass-starter-e', 'tuba-one-and-half-octaves', 'tuba-two-octaves']);
  assert.deepEqual(gap('tuba-two-octaves'), { text: 'Some of these notes are too low for the mic to hear.', mode: 'instrument', action: 'Answer with fingerings' });
  assert.equal(micGap(card('keyboards-starter'), -24, false, true), undefined);
  assert.deepEqual(micGap(card('keyboards-one-octave'), -24, false, true), { text: 'If you play bells, some of these notes are too high for the mic to hear.', mode: 'names', action: 'Answer with note names' });
});
