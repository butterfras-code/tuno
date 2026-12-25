import test from 'node:test';
import assert from 'node:assert/strict';
import { expansionPlan, initialAdaptive, learn, mastered, observe, strongRound } from '../src/apps/tunotes/engine/adaptive.ts';
import { broaderPreset, invitations, microphoneHears } from '../src/apps/tunotes/engine/invitation.ts';
import type { Observation } from '../src/apps/tunotes/engine/practice.ts';
import { defaultPreset, normalizePreset, presets, type Preset } from '../src/apps/tunotes/domain/presets.ts';
import { chromatic, pitchLabel, type SpelledPitch } from '../src/apps/tunotes/domain/notation.ts';
import { fingeringFor } from '../src/apps/tunotes/domain/fingering.ts';

const preset = (id: string) => presets.find(p => p.id === id)!;
const trumpet = preset('trumpet-bb-starter');
type Way = 'names' | 'solfege' | 'piano' | 'mic' | 'fingering';
function right(pitch: SpelledPitch, way: Way): Observation {
  const answer: Observation['answer'] = way === 'names' ? pitch
    : way === 'solfege' ? { kind: 'solfege', syllable: 'Do', doLetter: pitch.letter }
    : way === 'fingering' ? { kind: 'fingering', code: fingeringFor('trumpet-bb')!.pitches[chromatic(pitch)]![0]! }
    : { kind: 'keyboard', note: chromatic(pitch), matchOctave: way === 'mic' };
  return { pitch, answer, correct: true, responseMs: 1, activity: 'practice', preset: trumpet.id };
}
const knownBy = (way: Way) => {
  let notes = {};
  for (const pitch of trumpet.pool) for (let i = 0; i < 10; i++) notes = observe(notes, right(pitch, way));
  return notes;
};
/** Answers until a new note arrives, playing the set in order. */
function answersUntilNewNote(notes: object, way: Way) {
  let state = initialAdaptive(notes as Parameters<typeof initialAdaptive>[0]);
  for (let i = 0; i < 100; i++) {
    const next = learn(state, right(trumpet.pool[i % trumpet.pool.length]!, way), trumpet, false); state = next.state;
    if (next.added.length) return i + 1;
  }
  return Infinity;
}

test('naming notes well does not count as knowing them another way', () => {
  assert.ok(expansionPlan(trumpet).length);
  const saved = JSON.stringify(knownBy('names'));
  // Four or fewer new answers per note are not mastery, whatever the older names say.
  const [first] = trumpet.pool, records = [...Array(6).fill(right(first!, 'names')), ...Array(4).fill(right(first!, 'fingering'))];
  assert.equal(mastered(records), true); assert.equal(mastered(records, right(first!, 'fingering')), false);
  assert.equal(mastered([...records, right(first!, 'fingering')], right(first!, 'fingering')), true);
  for (const way of ['fingering', 'mic', 'piano', 'solfege'] as const) {
    assert.equal(answersUntilNewNote(JSON.parse(saved), way), trumpet.pool.length * 5, `${way} starts its own count`);
  }
  // The microphone and the piano share one saved form and stay separate.
  assert.equal(answersUntilNewNote(knownBy('piano'), 'mic'), trumpet.pool.length * 5);
});
test('saved history keeps counting for the way it was made', () => {
  for (const way of ['names', 'solfege', 'piano', 'mic', 'fingering'] as const) assert.equal(answersUntilNewNote(knownBy(way), way), 20, way);
});
test('an unanswered note counts against every way of answering', () => {
  const [pitch] = trumpet.pool, known = Array(9).fill(right(pitch!, 'fingering'));
  const missed: Observation = { ...right(pitch!, 'names'), answer: { kind: 'unanswered' }, correct: false };
  assert.equal(mastered([...known, missed], right(pitch!, 'fingering')), false);
});

test('a strong round needs 20 answers and 90 percent', () => {
  assert.equal(strongRound(19, 19), false); assert.equal(strongRound(20, 17), false);
  assert.equal(strongRound(20, 18), true); assert.equal(strongRound(40, 35), false); assert.equal(strongRound(0, 0), false);
});
const kinds = (options: Partial<Parameters<typeof invitations>[0]> = {}) =>
  invitations({ preset: trumpet, mode: 'names', piano: false, microphone: 2, ...options }).map(choice => choice.kind);
test('invitations fit the notes and never lead back to an easier way', () => {
  assert.deepEqual(kinds(), ['fingering', 'instrument', 'notes']);
  assert.deepEqual(kinds({ mode: 'solfege' }), ['fingering', 'instrument', 'notes']);
  assert.deepEqual(kinds({ mode: 'instrument' }), ['instrument', 'notes']);
  assert.deepEqual(kinds({ mode: 'mic' }), ['notes'], 'one choice stands alone');
  assert.deepEqual(kinds({ microphone: undefined }), ['fingering', 'notes']);
  const label = (options: Partial<Parameters<typeof invitations>[0]>) => invitations({ preset: trumpet, mode: 'names', piano: false, microphone: 0, ...options }).map(choice => choice.label);
  assert.equal(label({ piano: true })[0], 'Try piano keys'); assert.equal(label({})[0], 'Try fingerings');
  assert.equal(label({ preset: preset('vocal-alto-uil-1-f') })[1], 'Sing the notes');
});
test('the microphone is offered only for notes it can hear', () => {
  assert.equal(microphoneHears(trumpet, 2), true);
  assert.equal(microphoneHears(preset('tuba-starter'), 0), true);
  assert.equal(microphoneHears(preset('tuba-two-octaves'), 0), false, 'F1 is under the detector');
  assert.equal(microphoneHears(preset('double-bass-starter-e'), 12), false, 'sounds an octave lower');
  assert.deepEqual(kinds({ preset: preset('double-bass-starter-e'), microphone: 12 }), ['fingering', 'notes']);
});
test('more notes keeps every practiced note, or leaves the choice to the student', () => {
  const next = (id: string) => broaderPreset(preset(id))?.id;
  assert.equal(next('treble-lines'), 'treble-lines-and-spaces');
  assert.equal(next('treble-lines-and-spaces'), 'treble-ledger-1-both');
  assert.equal(next('bass-ledger-1-above'), 'bass-ledger-1-both');
  assert.equal(next('trumpet-bb-starter'), 'trumpet-bb-one-octave');
  assert.equal(next('trumpet-bb-one-octave'), 'trumpet-bb-one-and-half-octaves');
  assert.equal(next('trumpet-bb-two-octaves'), undefined);
  assert.equal(next('violin-starter'), undefined, 'the other Big 5 sets swap notes instead of adding them');
  assert.equal(next('vocal-soprano-uil-1-f'), 'vocal-soprano-uil-3-f');
  for (const source of presets) {
    const wider: Preset | undefined = broaderPreset(source); if (!wider) continue;
    const notes = wider.pool.map(pitchLabel);
    assert.ok(source.pool.every(p => notes.includes(pitchLabel(p))) && notes.length > source.pool.length, source.id);
    assert.equal(wider.instrument, source.instrument); assert.equal(wider.clef, source.clef);
  }
  assert.equal(broaderPreset(normalizePreset({ ...defaultPreset, id: 'custom-current', range: ['C4', 'G4'] })), undefined);
  // Notes that Adaptive added must stay too.
  const grown = [...trumpet.pool, ...expansionPlan(trumpet).slice(0, 2).flat()];
  const wider = broaderPreset(trumpet, grown)!.pool.map(pitchLabel);
  assert.ok(grown.every(p => wider.includes(pitchLabel(p))));
});
