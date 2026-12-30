/** Input-aware rules R1–R20. The reasons are in docs/architecture/musical-model.md.
 * B05 applies across activities, including shared ranges.
 * "Owner review" marks current behavior whose intent is still an open question.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { chartsFor, classNotes, display, labels, practiceNotes, range, reference, seeded, selection, unoSaysNotes, withRandom, yardNotes } from './musical-model-support.ts';
import { acceptsNote, fingeringFor, isPartialFingering, trumpetFingering, type FingeringConfiguration, type NoteAnswer } from '../src/apps/tunotes/domain/fingering.ts';
import { answerLayout, commonName, namedInKey } from '../src/apps/tunotes/domain/answer-layout.ts';
import { parsePitch as parseWritten } from '../src/music/spelling.ts';
import { inputInstruments, instrumentAvailability, nonMicInputs } from '../src/apps/tunotes/domain/input.ts';
import { chromatic, diatonic, keySignature, letters, parsePitch, pitchLabel, spelling, type SpelledPitch } from '../src/apps/tunotes/domain/notation.ts';
import { bandInstruments, instruments, normalizePreset, playablePreset, presets, writtenToConcert, type Preset } from '../src/apps/tunotes/domain/presets.ts';
import { movableReady, syllableFor } from '../src/apps/tunotes/domain/solfege.ts';
import { expansionPlan, initialAdaptive, selectAdaptive } from '../src/apps/tunotes/engine/adaptive.ts';
import { HotDog } from '../src/apps/tunotes/engine/hot-dog.ts';
import { memoryTiming, NoteMemory } from '../src/apps/tunotes/engine/memory.ts';
import { MIC_RELEASE_MS, MicrophoneHold, microphoneTranspositions } from '../src/apps/tunotes/engine/microphone.ts';
import { gameNotes, memoryAdapter } from '../src/apps/tunotes/arcade-sharing.ts';
import { resolveSharedPreset } from '../src/apps/tunotes/sharing.ts';
import { yardAdapter } from '../src/apps/tunotes/yard-sharing.ts';
import { handCode, isOpenFingering, OPEN_FINGERING } from '../src/shared/input/fingering-code.ts';

// The Worker is untyped JavaScript.
const { newRelay, relayCommand } = await import('../classroom/hot-dog.js' as string);
const shapes = (chart: FingeringConfiguration, note: SpelledPitch) => chart.pitches[chromatic(note)]!.map(handCode);
const pairs = (notes: readonly SpelledPitch[]) => notes.slice(1).map((note, i) => [notes[i]!, note] as const);
const card = (id: string) => presets.find(p => p.id === id)!;
const fingered = presets.flatMap(preset => chartsFor(preset).map(({ input, chart }) => ({ preset, chart, name: `${preset.id} / ${input}` })));

function playableSequence(chart: FingeringConfiguration, notes: readonly SpelledPitch[], name: string) {
  for (const note of notes) assert.ok(chart.pitches[chromatic(note)]?.length, name + ' ' + pitchLabel(note));
  if (chart.placements) return; // Each string attack is independent.
  assert.ok(!chart.pitches[chromatic(notes[0]!)]!.some(isOpenFingering), `${name} starts Open`);
  for (const [before, after] of pairs(notes))
    assert.ok(shapes(chart, before).every(shape => !shapes(chart, after).includes(shape)), `${name}: ${labels([before, after])}`);
}

test('R1 and R2: Uno Says observes chart bounds and separates held wind shapes on every eligible card', () => {
  assert.equal(fingered.length, 43);
  for (const { preset, chart, name } of fingered) for (const seed of [7, 11, 23]) {
    playableSequence(chart, unoSaysNotes(preset, 40, 'fingering', chart, seed), name);
  }
});
test('R3: Uno Says microphone never repeats a sound, on every card and across enharmonic names', () => {
  const enharmonic = selection('F#4 Gb4 G4 B#4 C5 F#5');
  for (const preset of [...presets, enharmonic]) for (const seed of [7, 11])
    for (const [before, after] of pairs(unoSaysNotes(preset, 40, 'mic', undefined, seed)))
      assert.notEqual(chromatic(before), chromatic(after), `${preset.id}: ${labels([before, after])}`);
  // An octave is a different sound.
  assert.ok(pairs(unoSaysNotes(selection('F#4 F#5'), 6, 'mic')).every(([a, b]) => Math.abs(chromatic(a) - chromatic(b)) === 12));
});
test('R4 and R5: Practice and Yard Guard respect every alternate and the input’s attack rules', () => {
  for (const { preset, chart, name } of fingered) {
    for (const notes of [practiceNotes(preset, 120, { chart }), practiceNotes(preset, 120, { chart, adaptive: true }), yardNotes(preset, chart)]) {
      playableSequence(chart, notes, name);
    }
  }
  for (const notes of ['C4 G4 C5', 'C4', 'G4 D4']) {
    assert.throws(() => practiceNotes(selection(notes), 6, { chart: trumpetFingering }), /no fingering in common/);
    assert.throws(() => yardNotes(selection(notes), trumpetFingering), /no fingering in common/);
  }
});
test('R6: Practice, Class Mode and Yard Guard avoid the same written note twice when they can', () => {
  const enharmonic = normalizePreset(range('C', { keyless: true, exactRange: true, range: ['F4', 'G4'], accidentals: 'both' }));
  assert.equal(labels(enharmonic.pool), 'F4 F♯4 G♭4 G4');
  for (const preset of [card('treble-lines-and-spaces'), enharmonic])
    for (const notes of [practiceNotes(preset, 60), classNotes(preset, 60), yardNotes(preset)])
      for (const [before, after] of pairs(notes)) assert.notEqual(pitchLabel(before), pitchLabel(after));
  assert.equal(labels(practiceNotes(selection('G4'), 3)), 'G4 G4 G4');
  assert.equal(labels(classNotes(normalizePreset(range('C', { range: ['G4', 'G4'] })), 3)), 'G4 G4 G4');
});
test('R7: a held note answers once and needs 250 ms of quiet to answer again', () => {
  assert.equal(MIC_RELEASE_MS, 250);
  const policy = new MicrophoneHold(), answers: number[] = [];
  for (let now = 0; now <= 1500; now += 75) { const { answer } = policy.update(now, 440, 0); if (answer !== undefined) answers.push(answer); }
  assert.deepEqual(answers, [69]);
});
test('R8: direct answers can repeat a sound, microphone answers cannot', () => {
  const notes = pairs(practiceNotes(selection('F#4 Gb4 A4'), 60));
  assert.ok(notes.some(([before, after]) => chromatic(before) === chromatic(after)));
  assert.throws(() => new NoteMemory(selection('F#4 Gb4'), seeded(), 'mic'), /two different pitches/, 'one sound cannot make a microphone sequence');
});
test('R9: Hot Dog Relay may repeat a written name in local and Class Mode', () => {
  const preset = card('treble-lines-and-spaces'), seats = ['A', 'B'].map(name => ({ name, preset, input: 'names' }));
  const game = new HotDog(seats, { start: 60, beats: 4, rounds: 1, increase: 0 }, 0, () => 0), solo: string[] = [];
  for (let turn = 0; turn < 3; turn++) {
    game.beat(); solo.push(pitchLabel(game.pitch));
    game.answer(game.pitch, game.prompt, game.opened);
  }
  assert.deepEqual(solo, ['E4', 'E4', 'E4']);
  const relay = newRelay(), state = { relay, settings: { seats: [gameNotes(preset, 'names')] } }, names = ['A', 'B'];
  withRandom(() => 0, () => {
    for (const name of names) relayCommand(state, { role: 'student', name }, { action: 'relayReady' }, null, 0);
    relayCommand(state, { role: 'teacher' }, { action: 'relayStart', cap: 3 }, new Set(names), 0, () => 0);
  });
  assert.deepEqual(names.map(name => pitchLabel(relay.players[name].note)), ['E4', 'E4']);
});
test('R10: Uno Says waits 120 ms and forgives a released partial shape', () => {
  assert.equal(memoryTiming.fingeringSettle, 120);
  const d = parsePitch('D4');
  assert.ok(isPartialFingering(trumpetFingering, d, '00000|01000'));
  assert.ok(!isPartialFingering(trumpetFingering, d, '00000|01010'), 'the full 1+3 is an answer');
  assert.ok(!isPartialFingering(trumpetFingering, d, '00000|00100'), '2 cannot become 1+3');
  assert.ok(!isPartialFingering(trumpetFingering, d, OPEN_FINGERING));
});
test('R11: response floors depend on the input', () => {
  assert.deepEqual(memoryTiming.minimumResponse, { direct: 1000, fingering: 1500, mic: 2000 });
});
test('R12: Yard Guard has no microphone', () => {
  assert.ok(!(nonMicInputs as readonly string[]).includes('mic'));
  assert.throws(() => yardAdapter.validate({ input: 'mic', timerMode: '2m', muted: false, range: {} }));
});
test('R13: an instrument is offered only when its chart covers every note', () => {
  const available = (value: string, preset: Preset) => !instrumentAvailability(inputInstruments.find(i => i.value === value)!, preset).disabled;
  assert.ok(available('trumpet-bb', selection('F#3 C4 C6')));
  assert.ok(!available('trumpet-bb', selection('F3 C4')), 'F3 is below the trumpet chart');
  assert.ok(available('trumpet-bb', selection('E#4 Cb5 B#4')), 'spelling does not matter, only sound');
  assert.ok(available('piano', selection('C0 B8')));
});
test('R14: Movable do needs a supported syllable for every spelling', () => {
  assert.ok(movableReady(normalizePreset(range('F#'))));
  assert.ok(movableReady(normalizePreset(range('D', { accidentals: 'sharps' }))));
  assert.ok(movableReady(selection('C#4 Db4 E4', { keyless: false })), 'two names for one sound');
  assert.ok(!movableReady(normalizePreset(range('C', { keyless: true }))));
});
const everyName = letters.flatMap(letter => ([-1, 0, 1] as const).map(accidental => ({ letter, accidental })));
test('R15: Note Names asks E♯, B♯, C♭ and F♭ only in keys that use them, and always has the 17 everyday buttons', () => {
  assert.deepEqual(everyName.filter(p => !commonName(p)).map(spelling), ['C♭', 'E♯', 'F♭', 'B♯']);
  // Entered by reading the signatures. The other eleven major keys have none.
  const uncommon: Record<string, string[]> = { 'F#': ['E♯'], 'C#': ['E♯', 'B♯'], Gb: ['C♭'], Cb: ['C♭', 'F♭'] };
  for (const name of Object.keys(reference.conventionalMajorScales)) {
    const key = keySignature(name);
    assert.deepEqual(everyName.filter(p => !commonName(p) && namedInKey(p, key)).map(spelling), uncommon[name] ?? [], name);
    assert.equal(new Set(answerLayout(key).filter(t => commonName(t.answer)).map(t => spelling(t.answer))).size, 17, name);
    assert.ok(answerLayout(key).every(t => commonName(t.answer)), name);
  }
});
test('R15, R16 and R17: F♯ major is complete in every activity and input', () => {
  const source = range('F#', { range: ['F4', 'F5'] });
  const complete = 'F♯4 G♯4 A♯4 B4 C♯5 D♯5 E♯5 F♯5';
  const game = resolveSharedPreset(source, true);
  assert.equal(labels(game.pool), complete);
  for (const input of ['names', 'piano', 'trumpet-bb', 'mic', 'fixed-do'])
    assert.equal(labels(playablePreset(game, input)!.pool), complete, `game, ${input}`);
  assert.equal(labels(normalizePreset(source).pool), complete);
  assert.ok(classNotes(normalizePreset(source), 60).some(pitch => pitchLabel(pitch) === 'E♯5'));
});
test('R15, R16 and R17: a sharp added to C major by hand', () => {
  const source = range('C', { range: ['C4', 'C5'], accidentals: 'sharps' });
  const named = 'C4 C♯4 D4 D♯4 E4 F4 F♯4 G4 G♯4 A4 A♯4 B4 C5 C♯5';
  const game = resolveSharedPreset(source, true);
  for (const input of ['piano', 'trumpet-bb', 'mic']) assert.ok(labels(playablePreset(game, input)!.pool).includes('E♯4'), input);
  assert.equal(labels(playablePreset(game, 'names')!.pool), named);
  // R17, owner review: Practice adds the five everyday sharps for every input, not only Note Names.
  assert.equal(labels(normalizePreset(source).pool), named);
  assert.equal(playablePreset(selection('E#4 B#4'), 'names'), undefined, 'nothing left to name');
});
test('R18 and R20: each answer method keeps its own meaning of "correct"', () => {
  const answer: Record<string, (given: SpelledPitch) => NoteAnswer> = {
    names: given => ({ letter: given.letter, accidental: given.accidental }),
    piano: given => ({ kind: 'keyboard', note: chromatic(given), matchOctave: false }),
    mic: given => ({ kind: 'keyboard', note: chromatic(given), matchOctave: true }),
    fingering: given => ({ kind: 'fingering', code: trumpetFingering.pitches[chromatic(given)]![0]! }),
    'fixed-do': given => ({ kind: 'solfege', syllable: syllableFor(given.letter, 'C'), doLetter: 'C' }),
  };
  for (const [asked, given, method, expected] of reference.answers)
    assert.equal(acceptsNote(parseWritten(asked), answer[method]!(parsePitch(given)), 'trumpet-bb'), expected, `${asked}, ${given}, ${method}`);
});
test('R19: adaptive practice repeats contrasts without asking the same written note twice in a row', () => {
  const pool = 'E4 F4 F#4 Gb4 G4'.split(' ').map(parsePitch), random = seeded();
  let state = { ...initialAdaptive(), focus: ['F♯4', 'G♭4'], focusRemaining: 400, contrast: Array.from({ length: 200 }, (_, i) => i % 2 ? 'G♭' : 'F♯'), contrastRemaining: 400 };
  let previous = '', contrasts = 0;
  for (let i = 0; i < 600; i++) {
    const next = selectAdaptive(state, pool, random);
    assert.notEqual(pitchLabel(next.pitch), previous);
    if (next.kind === 'contrast') contrasts++;
    previous = pitchLabel(next.pitch); state = next.state as typeof state;
  }
  assert.ok(contrasts > 100, 'deliberate contrasts remain');
});

test('ranges without a valid sequence keep their messages and never change by themselves', () => {
  const fingering = (notes: string) => new NoteMemory(selection(notes), seeded(), 'fingering', trumpetFingering);
  const noShape = { message: 'Choose two notes with no fingering in common, including one that requires a finger or valve.' };
  assert.throws(() => fingering('C4 G4 C5'), noShape);
  assert.throws(() => fingering('D4'), noShape);
  assert.throws(() => fingering('G4 D4'), noShape, 'G4 also accepts 1+3');
  const noSound = { message: 'Choose at least two different pitches for microphone play.' };
  assert.throws(() => new NoteMemory(selection('B#4 C5'), seeded(), 'mic'), noSound);
  assert.throws(() => new NoteMemory(selection('G4'), seeded(), 'mic'), noSound);
  assert.equal(labels(unoSaysNotes(selection('G4'), 3, 'direct')), 'G4 G4 G4');
});

test('written notes and sounding pitches stay separate, with the octave owned by the letter', () => {
  for (const [name, sound] of Object.entries(reference.soundingNumbers)) assert.equal(chromatic(parsePitch(name)), sound, name);
  for (const [a, b, same] of reference.staffPlaces) assert.equal(diatonic(parsePitch(a)) === diatonic(parsePitch(b)), same, `${a} ${b}`);
});
test('instrument transpositions keep their sound and octave', () => {
  const c = parsePitch('C4');
  assert.deepEqual(Object.fromEntries(instruments.map(i => [i.id, writtenToConcert(c, i.transpose)])), reference.writtenC4Sounds);
  assert.deepEqual(microphoneTranspositions.map(t => t.offset), reference.microphoneOffsets);
  // The microphone reports the written note: concert B♭3 on trumpet is written C4.
  const reading = new MicrophoneHold().update(0, 440 * 2 ** ((58 - 69) / 12), bandInstruments.find(i => i.id === 'trumpet-bb')!.transpose).reading;
  assert.deepEqual([reading!.concertNote, reading!.writtenNote], [58, 60]);
  // Fingering charts use written pitch, so transposition never enters them.
  assert.deepEqual(fingeringFor('trumpet-bb')!.pitches[60], [OPEN_FINGERING]);
  assert.deepEqual(fingeringFor('horn-f')!.pitches[60]!.map(handCode).includes(OPEN_FINGERING), true);
});
test('R13: string charts stop before shifts, including when Adaptive grows the range', () => {
  assert.deepEqual(chartsFor(card('cello-starter-a')), []);
  assert.deepEqual(chartsFor(card('double-bass-starter-g')), []);
  const uncovered = fingered.filter(({ preset, chart }) => expansionPlan(preset).flat().some(note => !chart.pitches[chromatic(note)]));
  assert.deepEqual(uncovered.map(item => item.preset.id).sort(), [
    'cello-starter', 'cello-starter-c', 'cello-starter-g',
    'double-bass-starter', 'double-bass-starter-a', 'double-bass-starter-e',
  ]);
});
test('string attacks can repeat one open or stopped note across Practice, Yard Guard and Uno Says', () => {
  const chart = fingeringFor('violin')!;
  for (const pitch of ['D4', 'F4']) {
    const preset = selection(pitch);
    for (const notes of [practiceNotes(preset, 10, { chart }), yardNotes(preset, chart), unoSaysNotes(preset, 10, 'fingering', chart)]) {
      assert.ok(notes.length > 1);
      assert.ok(notes.every(note => pitchLabel(note) === pitch));
    }
  }
});
test('a shared Uno Says range keeps notes for its chosen input', () => {
  const whole = resolveSharedPreset(range('F#', { range: ['F4', 'F5'] }), true);
  const { notes } = memoryAdapter.validate({ range: gameNotes(whole, 'piano'), showKeySignature: false, micOffset: '2' }).range;
  assert.deepEqual(notes, 'F#4 G#4 A#4 B4 C#5 D#5 E#5 F#5'.split(' ').map(display));
});
