/** A range that arrives by link or from a class is played by the same rules as one chosen on this device. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { range, seeded, withRandom } from './musical-model-support.ts';
import { arcadeAdapters, gameNotes, type MemorySettings } from '../src/apps/tunotes/arcade-sharing.ts';
import { nextClassPrompt } from '../src/apps/tunotes/class-prompt.ts';
import { fingeringFor, isOpenNote, type FingeringConfiguration } from '../src/apps/tunotes/domain/fingering.ts';
import { chromatic, pitchLabel, type SpelledPitch } from '../src/apps/tunotes/domain/notation.ts';
import { normalizePreset, selectedPitches, type Preset } from '../src/apps/tunotes/domain/presets.ts';
import { defaultTimed } from '../src/apps/tunotes/engine/challenge.ts';
import { NoteMemory } from '../src/apps/tunotes/engine/memory.ts';
import { Practice } from '../src/apps/tunotes/engine/practice.ts';
import { YardGuard } from '../src/apps/tunotes/engine/yard-guard.ts';
import { captureRange, notesAdapter, rangePreset, resolveSharedPreset, type NotesActivity } from '../src/apps/tunotes/sharing.ts';
import { captureYardRange, yardAdapter } from '../src/apps/tunotes/yard-sharing.ts';
import { validateProjectorDemo } from '../src/shared/classroom/projector-demo.ts';
import { handCode } from '../src/shared/input/fingering-code.ts';

/** F♯ and G♭ have one sound and one fingering, and so do E♯ and F. C and G are open on trumpet. */
const chosen = [
  normalizePreset(range('C', { id: 'custom-a', instrument: 'trumpet-bb', range: ['C4', 'C5'], collection: { version: 1, linked: true, include: ['F♯', 'G♭'], exclude: ['A'] } })),
  normalizePreset(range('F#', { id: 'custom-b', instrument: 'trumpet-bb', range: ['F#4', 'F#5'], collection: { version: 1, linked: true, include: ['F'], exclude: [] } })),
  normalizePreset(range('Cb', { id: 'custom-c', instrument: 'trumpet-bb', range: ['C4', 'C5'] })),
];
const chart = fingeringFor('trumpet-bb')!;
const hand = (config: FingeringConfiguration, pitch: SpelledPitch) => handCode(config.pitches[chromatic(pitch)]![0]!);
function follows(notes: readonly SpelledPitch[], rule: 'hands' | 'sounds', context: string, opening = rule === 'hands') {
  if (opening) assert.ok(!isOpenNote(chart, notes[0]!), context + ' starts open');
  for (let i = 1; i < notes.length; i++) {
    if (rule === 'hands') assert.notEqual(hand(chart, notes[i]!), hand(chart, notes[i - 1]!), `${context}: ${pitchLabel(notes[i - 1]!)} then ${pitchLabel(notes[i]!)}`);
    else assert.notEqual(chromatic(notes[i]!), chromatic(notes[i - 1]!), `${context}: ${pitchLabel(notes[i - 1]!)} then ${pitchLabel(notes[i]!)}`);
  }
}
function unoSays(preset: Preset, input: 'fingering' | 'mic', seed: number) {
  const game = new NoteMemory(preset, seeded(seed), input, chart);
  game.start(0);
  while (game.sequence.length < 60) { game.phase = 'complete'; game.advance(game.deadline); }
  return [...game.sequence];
}

test('sent ranges start with fingers down and never ask for one fingering or one mic pitch twice in a row', () => {
  for (const preset of chosen) for (let seed = 1; seed < 6; seed++) {
    const context = preset.id + ' ' + seed;
    const notes: NotesActivity = { mode: 'practice', ranges: [captureRange(preset, false, true)], pace: 'instant', intro: false, rules: defaultTimed, format: 'turns' };
    const practice = rangePreset((validateProjectorDemo('practice', notesAdapter.validate(notes)).settings as NotesActivity).ranges[0]!);
    assert.deepEqual(practice.pool, preset.pool);
    const session = new Practice(practice, false, () => 0, seeded(seed), { continueAfter: 'instant', liftForOpen: true, inputFingering: () => chart }), asked = [session.pitch];
    while (asked.length < 80) { session.answer(session.token, { kind: 'fingering', code: chart.pitches[chromatic(session.pitch)]![0]! }); session.advance(session.token); asked.push(session.pitch); }
    follows(asked, 'hands', 'Practice ' + context);

    const memory = arcadeAdapters.memory.validate({ range: gameNotes(preset, 'trumpet-bb'), showKeySignature: true, micOffset: '0' }) as MemorySettings;
    const source = resolveSharedPreset(memory.range.source, true), says = { ...source, pool: selectedPitches(source, memory.range.notes) };
    assert.deepEqual(says.pool, preset.pool);
    follows(unoSays(says, 'fingering', seed), 'hands', 'Uno Says ' + context);
    follows(unoSays(says, 'mic', seed), 'sounds', 'Uno Says with the mic ' + context);

    const yard = yardAdapter.validate({ timerMode: '2m', input: 'trumpet-bb', expansionModel: 'yard-v1', muted: true, range: captureYardRange(preset, 'trumpet-bb', false, true) });
    follows(new YardGuard({ preset: rangePreset(yard.range, 'yard', true), chart, random: seeded(seed) }).queue, 'hands', 'Yard Guard ' + context, false); // This game has no rule about its first note.
  }
});
test('live class questions use every note of a sent range and never repeat one', () => {
  for (const preset of chosen) withRandom(seeded(3), () => {
    let last: ReturnType<typeof nextClassPrompt> | undefined;
    const seen = new Set<string>();
    for (let i = 0; i < 300; i++) { const next = nextClassPrompt(captureRange(preset, false, true), undefined, last); assert.notDeepEqual(next.pitch, last?.pitch); seen.add(pitchLabel(next.pitch)); last = next; }
    assert.deepEqual([...seen].sort(), preset.pool.map(pitchLabel).sort());
  });
});
