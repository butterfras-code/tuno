/** Ranges with individual note choices: read exactly, refused safely, sent whole. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { IDBFactory } from 'fake-indexeddb';
import { arcadeAdapters, gameNotes } from '../src/apps/tunotes/arcade-sharing.ts';
import { collectionPool, collectionRule, EmptyCollection } from '../src/apps/tunotes/domain/collection.ts';
import { inputInstruments, instrumentAvailability } from '../src/apps/tunotes/domain/input.ts';
import { chromatic, keySignature, pitchLabel } from '../src/apps/tunotes/domain/notation.ts';
import { fingerprint, normalizePreset, playablePreset, rangeSpan, type PresetSource } from '../src/apps/tunotes/domain/presets.ts';
import { UnknownFormat } from '../src/apps/tunotes/domain/unknown-format.ts';
import { activePool, expansionPlan } from '../src/apps/tunotes/engine/adaptive.ts';
import { defaultTimed } from '../src/apps/tunotes/engine/challenge.ts';
import { Practice } from '../src/apps/tunotes/engine/practice.ts';
import { yardExpansionPlan } from '../src/apps/tunotes/engine/yard-expansion.ts';
import { connectNotesStore } from '../src/apps/tunotes/persistence/session.ts';
import { emptySnapshot, parseBackup, serialize } from '../src/apps/tunotes/persistence/store.ts';
import { unreadMessage } from '../src/apps/tunotes/persistence/unread.ts';
import { captureRange, notesAdapter, validateRange, type NotesActivity } from '../src/apps/tunotes/sharing.ts';
import { captureYardRange, yardAdapter } from '../src/apps/tunotes/yard-sharing.ts';
import { lessonFor, validFavorite } from '../src/shared/classroom/lessons.ts';
import { validateProjectorDemo } from '../src/shared/classroom/projector-demo.ts';
import { activityUrl, readActivityLink, type ActivityAdapter } from '../src/shared/sharing/activity-link.ts';
import { requireSendable, sending } from '../src/shared/sharing/sending.ts';

interface Row { id: string; about: string; opens: true | 'newer' | 'damaged'; source: PresetSource; notes: string }
const fixture: { rows: Row[]; links: { range: string; app: string; url: string }[] } = JSON.parse(readFileSync(new URL('./fixtures/musical-model/collections-v1.json', import.meta.url), 'utf8'));
const readable = fixture.rows.filter(row => row.opens === true), refused = fixture.rows.filter(row => row.opens !== true);
const labels = (pool: readonly Parameters<typeof pitchLabel>[0][]) => pool.map(pitchLabel).join(' ');
const presetOf = (id: string) => normalizePreset(fixture.rows.find(row => row.id === id)!.source);
const base: PresetSource = { id: 'custom-a', name: 'A', clef: 'treble', range: ['C4', 'C5'], content: 'lines-and-spaces', key: keySignature('C'), accidentals: 'key-only', collection: { version: 1, linked: true, include: [], exclude: [] } };
const withRule = (rule: Record<string, unknown>, rest: Partial<PresetSource> = {}) => normalizePreset({ ...base, ...rest, collection: { ...base.collection!, ...rule } as PresetSource['collection'] });
const activity = (preset: ReturnType<typeof normalizePreset>, mode: 'practice' | 'challenge' = 'practice'): NotesActivity =>
  ({ mode, ranges: [captureRange(preset, true, true)], pace: 'instant', intro: false, rules: defaultTimed, format: 'turns' });

test('recorded ranges give the recorded written notes', () => {
  assert.ok(readable.length > 20 && refused.length === 3);
  for (const { source, notes, about } of readable) assert.equal(labels(normalizePreset(source).pool), notes, about);
});
// Entered by reading music, not by running code.
test('note choices follow the music', () => {
  assert.equal(labels(withRule({ include: ['F♯', 'G♭'] }).pool), 'C4 D4 E4 F4 F♯4 G♭4 G4 A4 B4 C5');
  assert.equal(labels(withRule({ exclude: ['D', 'E', 'A', 'B'] }).pool), 'C4 F4 G4 C5');
  assert.equal(labels(withRule({ bulk: [-1], exclude: ['C♭', 'F♭', 'G♭'] }).pool), 'C4 D♭4 D4 E♭4 E4 F4 G4 A♭4 A4 B♭4 B4 C5');
  // An added spelling already in the key appears once.
  assert.equal(labels(withRule({ include: ['C', 'D'] }).pool), 'C4 D4 E4 F4 G4 A4 B4 C5');
  // Not linked: the first note may differ from the tonic, and keeps its accidental in every octave.
  assert.equal(labels(withRule({ linked: false }, { range: ['Bb3', 'Bb4'] }).pool), 'B♭3 C4 D4 E4 F4 G4 A4 B♭4');
  assert.equal(labels(withRule({}, { range: ['Eb4', 'Eb5'], key: keySignature('Eb') }).pool), 'E♭4 F4 G4 A♭4 B♭4 C5 D5 E♭5');
});
test('added notes on a black-key start follow sound only when the start is the tonic', () => {
  const flat = { range: ['Db4', 'Db5'] as const };
  assert.equal(labels(withRule({ include: ['C♯'] }, { ...flat, key: keySignature('Db') }).pool), 'C♯4 D♭4 E♭4 F4 G♭4 A♭4 B♭4 C5 C♯5 D♭5');
  assert.equal(labels(withRule({ include: ['C♯'], linked: false }, flat).pool), 'D♭4 E4 F4 G4 A4 B4 C5 C♯5 D♭5');
});
test('notes are ordered by sound, then by staff position', () => {
  const rule = collectionRule({ version: 1, linked: true, include: ['E♯', 'F♭'], exclude: ['C', 'D', 'G', 'A', 'B'] });
  assert.equal(labels(collectionPool(base, base.key!, rule)), 'E4 F♭4 E♯4 F4');
});
test('a removed spelling wins over every way of adding it', () => {
  const rule = collectionRule({ version: 1, linked: true, bulk: [1], include: [], exclude: ['F♯', 'E♯', 'B♯', 'C'] });
  assert.equal(labels(collectionPool(base, base.key!, rule)), 'C♯4 D4 D♯4 E4 F4 G4 G♯4 A4 A♯4 B4 C♯5');
});
test('unsupported ranges are kept whole and explained, never trimmed', () => {
  for (const row of refused) {
    assert.throws(() => normalizePreset(row.source), (error: Error) => (error instanceof UnknownFormat) === (row.opens === 'newer'), row.about);
    const data = parseBackup(JSON.stringify({ ...emptySnapshot(), customPresets: [row.source] }));
    assert.deepEqual(data.customPresets, []);
    assert.deepEqual(data.unread![0]!.raw, row.source);
    assert.match(unreadMessage(data.unread![0]!, 'tuNotes'), row.opens === 'newer' ? /needs a newer version of tuNotes/ : /can’t be opened/);
  }
  assert.throws(() => withRule({ exclude: ['C', 'D', 'E', 'F', 'G', 'A', 'B'] }), EmptyCollection);
  // C♭ major is read since its notes can be answered.
  assert.equal(labels(withRule({}, { key: keySignature('Cb'), range: ['Cb4', 'Cb5'] }).pool), 'C♭4 D♭4 E♭4 F♭4 G♭4 A♭4 B♭4 C♭5');
});
test('later versions and unknown fields are newer; impossible content is damaged', () => {
  const newer = [{ version: 2 }, { mode: 'dorian' }];
  const damaged = [{ version: 0 }, { version: '1' }, { linked: 'yes' }, { bulk: [2] }, { bulk: [1, 1] }, { bulk: 1 }, { include: ['H'] }, { include: ['F#'] }, { include: ['F♯', 'F♯'] }, { include: ['F♯'], exclude: ['F♯'] }, { include: Array(22).fill('C') }, { exclude: undefined }];
  for (const rule of newer) assert.throws(() => withRule(rule), UnknownFormat, JSON.stringify(rule));
  for (const rule of damaged) assert.throws(() => withRule(rule), (error: Error) => !(error instanceof UnknownFormat), JSON.stringify(rule));
  for (const value of [null, 1, [], 'all']) assert.throws(() => collectionRule(value));
});
test('settings that would change the meaning of the note choices are refused', () => {
  const conflicts: Partial<PresetSource>[] = [{ content: 'lines' }, { keyless: true }, { exactRange: true }, { accidentals: 'sharps' }, { ledgerAbove: 2 }, { ledgerBelow: 0 }, { expansion: ['C3', 'C6'] }, { key: undefined },
    { editorVersion: 2, modifiers: ['key'], availableClefs: ['treble'], endpointClefs: ['treble', 'treble'] }, { range: ['D4', 'D5'] }, { range: ['C5', 'C4'] }];
  for (const change of conflicts) assert.throws(() => withRule({}, change), JSON.stringify(change));
});
test('a backup keeps every recorded range and exports the same bytes', () => {
  const text = JSON.stringify({ ...emptySnapshot(), customPresets: fixture.rows.map(row => row.source) });
  const data = parseBackup(text);
  assert.deepEqual(data.customPresets.map(p => p.id), readable.map(row => row.source.id));
  assert.equal(data.unread!.length, refused.length);
  assert.equal(serialize(data), text);
});
test('practice on a collection saves, reloads and keeps its history', async () => {
  const factory = new IDBFactory(), values = new Map([['tunotes:data:v1', JSON.stringify({ ...emptySnapshot(), profiles: [{ id: 'p1', name: 'Seat 1', results: [], contexts: [], defaultPresetId: 'custom-chromatic' }], customPresets: fixture.rows.map(row => row.source) })]]);
  const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); }, removeItem: (key: string) => { values.delete(key); } };
  const preset = presetOf('chromatic'), first = (await connectNotesStore(storage, undefined, factory)).store;
  const round = new Practice(preset, true); first.beginRound(round, 'p1');
  for (let i = 0; i < 8; i++) { round.answer(round.token, round.pitch); first.observe('p1', preset, round.last!, false, undefined, round); round.advance(round.token, true); }
  round.finish(); first.record('p1', round); await first.flush(); const saved = first.export(); await first.close();
  const second = (await connectNotesStore(storage, undefined, factory)).store;
  try {
    assert.equal(second.durable, true); assert.equal(second.export(), saved);
    const profile = second.data.profiles[0]!;
    assert.equal(profile.contexts[0]!.fingerprint, fingerprint(preset, false, 'practice')); assert.equal(profile.results.length, 1);
    assert.equal(second.data.unread!.length, refused.length);
  } finally { await second.close(); }
});
test('instruments may accompany a saved range, and an unknown one waits', () => {
  const plain = { ...base, collection: undefined, instrument: 'trumpet-bb' };
  const read = (source: object) => parseBackup(JSON.stringify({ ...emptySnapshot(), customPresets: [source] }));
  for (const instrument of ['trumpet-bb', 'vocal-soprano', 'violin']) assert.equal(read({ ...plain, instrument }).customPresets[0]!.instrument, instrument);
  const later = read({ ...plain, instrument: 'theremin' });
  assert.equal(later.customPresets.length, 0); assert.equal(later.unread![0]!.newer, true);
  assert.equal(read({ ...plain, instrument: 7 }).unread![0]!.newer, false);
});
test('a collection never grows on its own', () => {
  for (const { source, about } of readable) {
    const preset = normalizePreset(source);
    assert.deepEqual(expansionPlan(preset), [], about);
    assert.deepEqual(activePool(preset, { algorithmVersion: 1, expansionCount: 9 }), [...preset.pool], about);
    assert.deepEqual(yardExpansionPlan(preset), [], about);
    assert.deepEqual(validateRange(captureRange(preset, true, true)).expansionPools, [], about);
  }
});
test('each input keeps its own rules', () => {
  for (const { source, about } of readable) {
    const preset = normalizePreset(source);
    assert.equal(playablePreset(preset, 'names'), preset, about); // Every note has a name button.
    for (const item of inputInstruments) {
      const { chart, disabled } = instrumentAvailability(item, preset);
      if (item.instrument && !disabled) assert.ok(preset.pool.every(p => chart!.pitches[chromatic(p)]), about);
    }
  }
});
test('the span and the generated name come from the notes, not from a label in the data', () => {
  const preset = withRule({ exclude: ['C'], include: ['B♭'] }, { id: 'custom-shared', name: 'C4–C5 in G major' });
  assert.equal(preset.name, 'D4–B4 · C major');
  assert.equal(rangeSpan(preset, preset.pool.map(pitchLabel)), 'D4–B4');
  assert.equal(rangeSpan({ ...base, collection: undefined, range: ['Bb3', 'F4'] }, ['A4']), 'Bb3–F4');
  const range = captureRange(preset, false, true);
  assert.equal(validateRange({ ...range, source: { ...range.source, name: 'Something else' } }).source.name, 'D4–B4 · C major');
  assert.throws(() => validateRange({ ...range, pool: range.pool.slice(1) }), /no longer supported with the same notes/);
});

const adapters: Record<string, ActivityAdapter<any>> = { tunotes: notesAdapter, 'yard-guard': yardAdapter, ...arcadeAdapters };
test('links written by a later version open with the same notes, or say why not', async () => {
  for (const link of fixture.links) {
    const row = fixture.rows.find(item => item.id === link.range)!, result = await readActivityLink(link.url, adapters[link.app]!);
    assert.ok(result.kind === 'loaded', `${link.range} ${link.app}`);
    const value = result.value, notes = value.ranges?.[0].pool ?? value.range.pool ?? value.range.notes;
    assert.equal(notes.join(' '), link.app === 'memory' ? row.notes.split(' ').slice(0, 4).join(' ') : row.notes);
  }
});
function outgoing(preset: ReturnType<typeof normalizePreset>): [string, any, any][] {
  const notes = gameNotes(preset, 'names');
  return [
    ['practice', notesAdapter, activity(preset)], ['challenge', notesAdapter, activity(preset, 'challenge')],
    ['memory', arcadeAdapters.memory, { range: notes, showKeySignature: true, micOffset: '0' }],
    ['hot-dog', arcadeAdapters['hot-dog'], { players: 2, seats: [{ ...notes, instrument: '' }], showKeySignature: true, speed: 'Classic' }],
    ['yard-guard', yardAdapter, { timerMode: '2m', input: 'names', expansionModel: 'yard-v1', muted: true, range: captureYardRange(preset, 'names', false, true) }],
  ];
}
const notesIn = (value: any): string[] => value.ranges?.[0].pool ?? value.seats?.[0].notes ?? value.range.pool ?? value.range.notes;
test('links, demos and lessons carry every recorded range whole, in every activity', async () => {
  for (const { id: rowId, about } of readable) {
    const preset = presetOf(rowId);
    for (const [id, adapter, value] of outgoing(preset)) {
      const checked = adapter.validate(value), url = await activityUrl('https://tuno.cc/', adapter, value), back = await readActivityLink(url, adapter);
      assert.ok(back.kind === 'loaded', `${id}: ${about}`);
      assert.deepEqual(back.value, checked); assert.deepEqual(notesIn(back.value), notesIn(value), `${id}: ${about}`);
      assert.deepEqual(validateProjectorDemo(id, value).settings, checked); assert.deepEqual(lessonFor(id as never, value, false, 'assigned').settings, checked);
      if (id === 'practice') assert.deepEqual(notesIn(checked), preset.pool.map(pitchLabel), about);
      // One range has one stored form: sending it again writes the same link.
      assert.equal(await activityUrl('https://tuno.cc/', adapter, checked), url, `${id}: ${about}`);
    }
  }
});
test('with note choices turned off nothing new is sent, and links and lessons that exist still open', async t => {
  t.after(() => { sending.noteChoices = true; });
  const preset = presetOf('chromatic');
  for (const [id, adapter, value] of outgoing(preset)) {
    sending.noteChoices = true;
    const url = await activityUrl('https://tuno.cc/', adapter, value), lesson = lessonFor(id as never, value, false, 'assigned');
    sending.noteChoices = false;
    await assert.rejects(activityUrl('https://tuno.cc/', adapter, value), /can’t be sent right now/, id);
    assert.throws(() => validateProjectorDemo(id, value), /can’t be sent right now/, id);
    assert.equal((await readActivityLink(url, adapter)).kind, 'loaded', id);
    assert.ok(validFavorite({ id: crypto.randomUUID(), name: '', lesson }), 'a board keeps its pin');
  }
  const plain = normalizePreset({ ...base, collection: undefined });
  assert.doesNotThrow(() => requireSendable(activity(plain)));
  assert.match(await activityUrl('https://tuno.cc/', notesAdapter, activity(plain)), /activity=/);
});
