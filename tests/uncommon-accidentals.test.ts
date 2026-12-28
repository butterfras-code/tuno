/** E♯, B♯, C♭ and F♭ from the saved range to the answer, including work and links made before they were readable. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { classNotes as askedInClass, display, practiceNotes, range, reference, yardNotes } from './musical-model-support.ts';
import { answerLayout, commonName } from '../src/apps/tunotes/domain/answer-layout.ts';
import { familiarName } from '../src/apps/tunotes/domain/enharmonic.ts';
import { chromatic, keyNames, parsePitch, pitchLabel, sameSound, spelling } from '../src/apps/tunotes/domain/notation.ts';
import { commonNotes, earlierFingerprint, fingerprint, hasNameButton, normalizePreset, playablePreset, presets, type Preset } from '../src/apps/tunotes/domain/presets.ts';
import { defaultTimed } from '../src/apps/tunotes/engine/challenge.ts';
import { Practice } from '../src/apps/tunotes/engine/practice.ts';
import { savedContext } from '../src/apps/tunotes/persistence/operations.ts';
import { emptySnapshot, NotesStore, parseBackup, serialize } from '../src/apps/tunotes/persistence/store.ts';
import { captureRange, completeRange, notesAdapter, rangePreset, resolveSharedPreset, validateRange, type NotesActivity } from '../src/apps/tunotes/sharing.ts';
import { captureYardRange } from '../src/apps/tunotes/yard-sharing.ts';
import { requireClassSendable } from '../src/shared/classroom/class-sending.ts';
import { lessonFor } from '../src/shared/classroom/lessons.ts';
import { validateProjectorDemo } from '../src/shared/classroom/projector-demo.ts';
import { sending } from '../src/shared/sharing/sending.ts';

const uncommon = ['F#', 'C#', 'Gb', 'Cb'], flat = (name: string) => name.replace('b', '♭').replace('#', '♯');
const inKey = (name: string, rest = {}) => normalizePreset(range(name, { range: ['C4', 'C6'], ...rest }));
const names = (pool: Preset['pool']) => [...new Set(pool.map(spelling))].sort();
const activity = (range: NotesActivity['ranges'][number]): NotesActivity => ({ mode: 'practice', ranges: [range], pace: 'instant', intro: false, rules: defaultTimed, format: 'turns' });
/** The range as a link or class page made on `dev` `8a563cb` holds it. */
const olderRange = (preset: Preset) => ({ ...captureRange(preset, false, true), pool: commonNotes(preset)!.pool.map(pitchLabel) });

test('every major key asks for all seven of its notes in Practice, Class Mode and Yard Guard', () => {
  for (const [name, scale] of Object.entries(reference.conventionalMajorScales)) {
    const expected = scale.split(' ').map(display).sort(), preset = inKey(name);
    assert.deepEqual(names(playablePreset(preset, 'names')!.pool), expected, name);
    assert.deepEqual(names(practiceNotes(preset, 200)), expected, name);
    assert.deepEqual(names(askedInClass(preset, 200)), expected, name);
    assert.ok(names(yardNotes(preset)).every(note => expected.includes(note)), name);
  }
});
test('Practice, games and worksheets agree on the notes of a key', () => {
  for (const name of keyNames) {
    const source = range(name, { range: ['C4', 'C6'] });
    assert.deepEqual(resolveSharedPreset(source).pool, resolveSharedPreset(source, true).pool, name);
  }
});
test('every note asked has exactly one button that answers it', () => {
  for (const name of keyNames) for (const accidentals of ['key-only', 'both'] as const) {
    const preset = inKey(name, { accidentals }), buttons = answerLayout(preset.key).map(target => target.answer);
    for (const pitch of preset.pool) {
      const right = buttons.filter(answer => {
        const round = new Practice({ ...preset, pool: [pitch] }, true);
        assert.ok(round.answer(round.token, answer));
        return round.last!.correct;
      });
      // The tonic has two buttons, first and last.
      assert.ok(right.length >= 1 && right.every(answer => spelling(answer) === spelling(familiarName(pitch) ?? pitch)), `${pitchLabel(pitch)} in ${name}`);
    }
  }
});
test('Note Names asks for a note chosen by itself, and not for one that only comes with added sharps', () => {
  const chosen = normalizePreset(range('C', { range: ['C4', 'C5'], collection: { version: 1, linked: true, include: ['E♯'], exclude: [] } }));
  assert.ok(chosen.pool.every(pitch => hasNameButton(chosen, pitch)));
  assert.equal(playablePreset(chosen, 'names'), chosen);
  const added = resolveSharedPreset(range('C', { range: ['C4', 'C5'], accidentals: 'sharps' }), true);
  assert.deepEqual(added.pool.filter(pitch => !hasNameButton(added, pitch)).map(pitchLabel), ['E♯4', 'B♯4']);
});
test('the same sound under another name is recognised in every octave', () => {
  for (const [a, b] of [['E#4', 'F4'], ['B#3', 'C4'], ['Cb5', 'B4'], ['Fb4', 'E4'], ['F#4', 'Gb4']]) {
    assert.equal(chromatic(parsePitch(a!)), chromatic(parsePitch(b!)));
    assert.ok(sameSound(parsePitch(a!), parsePitch(b!))); assert.ok(sameSound(parsePitch(b!), parsePitch(a!)));
  }
  assert.ok(!sameSound(parsePitch('E#4'), parsePitch('E4')));
});

test('a link or class page from before keeps exactly the notes it was sent with', () => {
  for (const name of uncommon.slice(0, 3)) {
    const preset = inKey(name), older = olderRange(preset);
    assert.ok(older.pool.length < preset.pool.length);
    assert.deepEqual(validateRange(older), older);
    assert.deepEqual(rangePreset(older).pool.map(pitchLabel), older.pool);
    assert.deepEqual(rangePreset(captureRange(preset, false, true)).pool, preset.pool);
  }
  const older = olderRange(inKey('F#'));
  assert.throws(() => validateRange({ ...older, pool: older.pool.slice(1) }), /same notes/);
  assert.throws(() => validateRange({ ...older, pool: [...older.pool, 'E♯9'] }), /same notes/);
});
test('a remembered range gains the notes of its key', () => {
  const preset = inKey('F#');
  assert.deepEqual(completeRange(validateRange(olderRange(preset))), captureRange(preset, false, true));
});
test('history continues under the new ID, and the old history stays as it was', () => {
  const { pool, version, ...source } = inKey('F#', { id: 'custom-sharp' }), preset = normalizePreset(source), older = commonNotes(preset)!;
  assert.equal(earlierFingerprint(preset), fingerprint(older));
  assert.notEqual(fingerprint(preset), fingerprint(older));
  const answered = (range: Preset, note: string) => ({ pitch: parsePitch(note), answer: parsePitch(note), correct: true, responseMs: 900, activity: 'practice' as const, preset: range.id });
  const observation = (note: string) => { const { octave, ...answer } = answered(preset, note).answer; return { ...answered(preset, note), answer }; };
  let text = JSON.stringify({ ...emptySnapshot(), customPresets: [source], profiles: [{ id: 'p1', name: 'Seat 1', results: [], contexts: [], defaultPresetId: 'custom-sharp' }] });
  const store = new NotesStore({ getItem: () => text, setItem: (_key: string, value: string) => { text = value; }, removeItem: () => {} });
  store.observe('p1', older, observation('F#4'));
  const before = structuredClone(store.data.profiles[0]!.contexts[0]!);
  assert.deepEqual(savedContext(store.data.profiles[0], preset, false, 'practice'), before);
  store.observe('p1', preset, observation('E#4'));
  const [first, second] = store.data.profiles[0]!.contexts;
  assert.deepEqual(first, before);
  assert.equal(second!.fingerprint, fingerprint(preset));
  assert.deepEqual(Object.keys(second!.notes).sort(), ['E♯4', 'F♯4']);
  // Ordinary ranges have no earlier ID.
  for (const item of presets) assert.equal(earlierFingerprint(item, true), undefined, item.id);
  assert.equal(earlierFingerprint(inKey('D', { accidentals: 'both' })), undefined);
  const saved = parseBackup(serialize(store.data));
  assert.equal(saved.unread, undefined);
  assert.deepEqual(saved.profiles[0]!.contexts, [first, second]);
});

test('a class, a projector demo and a prepared lesson get every note of the key', () => {
  for (const name of uncommon) for (const mode of ['practice', 'challenge'] as const) {
    const preset = inKey(name), value = notesAdapter.validate({ ...activity(captureRange(preset, false, true)), mode });
    assert.deepEqual(names(rangePreset(value.ranges[0]!).pool), reference.conventionalMajorScales[name]!.split(' ').map(display).sort(), name);
    assert.doesNotThrow(() => requireClassSendable(mode, value));
    assert.deepEqual(validateProjectorDemo(mode, value).settings, value, name);
    assert.deepEqual(lessonFor(mode, value, false, 'assigned').settings, value, name);
  }
  // A class made before this change still opens with the notes that it was sent.
  const older = activity(olderRange(inKey('F#')));
  assert.deepEqual(validateProjectorDemo('practice', older).settings, notesAdapter.validate(older));
});
test('a class server that would leave notes out gets nothing, and the teacher reads why', () => {
  const whole = (name: string) => notesAdapter.validate(activity(captureRange(inKey(name), false, true)));
  for (const name of uncommon) assert.throws(() => requireClassSendable('practice', whole(name), []), /Class Mode is updating, so this range can’t be sent right now/, name);
  assert.doesNotThrow(() => requireClassSendable('practice', whole('G'), []));
});
test('with complete keys turned off, these keys are refused and never shortened', t => {
  t.after(() => { sending.completeKeys = true; });
  sending.completeKeys = false;
  for (const name of uncommon) {
    const value = notesAdapter.validate(activity(captureRange(inKey(name), false, true)));
    assert.throws(() => requireClassSendable('practice', value), /E♯, B♯, C♭ or F♭ can’t be sent to a class right now/, name);
    assert.throws(() => validateProjectorDemo('practice', value), /right now/, name);
    assert.doesNotThrow(() => lessonFor('practice', value, false, 'assigned'), 'a saved lesson stays saved');
  }
  assert.doesNotThrow(() => validateProjectorDemo('practice', activity(captureRange(inKey('E'), false, true))));
});
test('a Yard Guard link still records the growth steps that older pages check', () => {
  for (const name of uncommon) {
    const steps = captureYardRange(resolveSharedPreset(range(name, { range: ['F4', 'F5'] }), true), 'names', true, true).expansionPools.flat();
    assert.equal(steps.length > 0, name !== 'Cb', flat(name));
    assert.ok(steps.every(note => commonName(parsePitch(note.replace('♯', '#').replace('♭', 'b')))), flat(name));
  }
});
