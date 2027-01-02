/** Saved ranges, version 2: read exactly, kept unchanged, read from links and classes, and sent only when `sending.doubles` is on. Specification: docs/architecture/range-collections.md#version-2. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { build } from 'esbuild';
import { IDBFactory, IDBObjectStore } from 'fake-indexeddb';
import { arcadeAdapters, gameNotes } from '../src/apps/tunotes/arcade-sharing.ts';
import { chromatic, diatonic, letters, majorKey, parseSpelling, pitchCode, pitchLabel, spelling, theoretical, type Accidental } from '../src/apps/tunotes/domain/notation.ts';
import { doubled, fingerprint, fitsStorage, normalizePreset, presets, runningPreset, type Preset, type PresetSource } from '../src/apps/tunotes/domain/presets.ts';
import { openSaved, readVersion2 } from '../src/apps/tunotes/domain/saved-range.ts';
import { blank } from '../src/apps/tunotes/domain/tug-edits.ts';
import { bounds, move, rangeSource, startingPreset, storedSource } from '../src/apps/tunotes/domain/tug-range.ts';
import { UnknownFormat } from '../src/apps/tunotes/domain/unknown-format.ts';
import { expansionPlan } from '../src/apps/tunotes/engine/adaptive.ts';
import { defaultTimed } from '../src/apps/tunotes/engine/challenge.ts';
import { Practice } from '../src/apps/tunotes/engine/practice.ts';
import { personalChoice, personalKey, personalRange, rememberRange, restoredPreset } from '../src/apps/tunotes/persistence/class-range.ts';
import { savedContext } from '../src/apps/tunotes/persistence/operations.ts';
import { connectNotesStore } from '../src/apps/tunotes/persistence/session.ts';
import { emptySnapshot, parseBackup, serialize } from '../src/apps/tunotes/persistence/store.ts';
import { unreadMessage } from '../src/apps/tunotes/persistence/unread.ts';
import { captureRange, notesAdapter, rangePreset, validateRange, type NotesActivity } from '../src/apps/tunotes/sharing.ts';
import { yardAdapter } from '../src/apps/tunotes/yard-sharing.ts';
import { canRead, requiredFormats } from '../src/shared/classroom/format-needs.ts';
import { classFormats } from '../src/shared/classroom/formats.ts';
import { requireClassSendable } from '../src/shared/classroom/class-sending.ts';
import { lessonFor } from '../src/shared/classroom/lessons.ts';
import { receiveActivity } from '../src/shared/classroom/receive.ts';
import { validateProjectorDemo } from '../src/shared/classroom/projector-demo.ts';
import { activityUrl, readActivityLink, type ActivityAdapter } from '../src/shared/sharing/activity-link.ts';
import { sending } from '../src/shared/sharing/sending.ts';
import { classRoom } from './class-room.ts';
// @ts-expect-error classroom/worker.js is plain JS without a declaration file.
import { Room } from '../classroom/worker.js';

type Json = Record<string, any>;
interface Row { id: string; about: string; source: PresetSource; notes: string }
const { rows, history }: { rows: Row[]; history: { context: Json; result: Json } } = JSON.parse(readFileSync(new URL('./fixtures/musical-model/saved-ranges-v2.json', import.meta.url), 'utf8'));
const old: Json = JSON.parse(readFileSync(new URL('./fixtures/musical-model/saved-work-v7.json', import.meta.url), 'utf8'));
const copy = <T>(value: T): T => structuredClone(value);
const labels = (preset: Preset) => preset.pool.map(pitchLabel).join(' ');
const row = (id: string) => rows.find(item => item.id === id)!;
/** Saved work with version 2 rows among ordinary ones. */
function mixed(extra: unknown[] = []) {
  const data = copy(old), profile = data.profiles[0];
  data.customPresets.splice(1, 0, ...rows.map(item => copy(item.source)), ...extra);
  profile.contexts.push(copy(history.context)); profile.results.push(copy(history.result));
  profile.defaultPresetId = data.configuration.presetId = 'custom-choices';
  return data;
}
async function connected(data?: Json, factory = new IDBFactory()) {
  const values = new Map(data ? [['tunotes:data:v1', JSON.stringify(data)]] : []);
  const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); }, removeItem: (key: string) => { values.delete(key); } };
  return { store: (await connectNotesStore(storage, undefined, factory)).store, factory };
}

test('every record gives the notes in the specification, in order, and keeps its bytes', () => {
  assert.equal(rows.length, 12);
  for (const { source, notes, about } of rows) {
    const preset = openSaved(source);
    assert.equal(labels(preset), notes, about); assert.equal(preset.name, source.name);
    assert.equal(JSON.stringify(readVersion2(source)), JSON.stringify(source), about);
    assert.equal(fitsStorage(preset), false, about); assert.deepEqual(expansionPlan(preset), []);
    const { pool, version, ...played } = preset;
    assert.deepEqual(runningPreset(played), preset, 'the screens play it with the same notes and name');
  }
});
test('the order of fields in a file changes nothing', () => {
  const back = (value: any): any => Array.isArray(value) ? value.map(back) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).reverse().map(([key, child]) => [key, back(child)])) : value;
  for (const { source } of rows) assert.equal(JSON.stringify(readVersion2(back(source))), JSON.stringify(source));
});
/** What slice 9E has to do with a range from Chromatic Tug. It lives here so that nothing in the app can write one. */
function stored(source: PresetSource): PresetSource {
  const order = (names: readonly string[]) => [...names].sort((a, b) => { const [x, y] = [parseSpelling(a), parseSpelling(b)]; return letters.indexOf(x.letter) - letters.indexOf(y.letter) || x.accidental - y.accidental; });
  const { letter, accidental } = source.key!.tonic, { linked, bulk, include, exclude } = source.collection!;
  return { ...source, key: { ...source.key!, tonic: { letter, accidental, octave: 4 } as never }, collection: { version: 2, linked, ...(bulk?.length ? { bulk } : {}), include: order(include), exclude: order(exclude) } };
}
test('version 2 holds everything that Chromatic Tug can play and version 1 cannot, and nothing else', () => {
  const soprano = bounds(startingPreset('vocal-soprano')), signs: readonly Accidental[] = [-1, 0, 1];
  const rules = [blank(), blank(false), { ...blank(), bulk: signs, include: ['G', 'F𝄪', 'B𝄫'], exclude: ['A♯'] }, { ...blank(), include: ['F♯'], exclude: ['C𝄪'] }];
  let two = 0, one = 0;
  for (const letter of letters) for (const accidental of signs) for (const rule of rules) for (const size of [3, 5, 8, 15]) {
    const span = move({ ...soprano, key: majorKey({ letter, accidental }), rule: { ...rule, linked: true } }, { letter, accidental, octave: 4 }, size);
    const source = rangeSource(startingPreset('vocal-soprano'), { ...span, rule: { ...span.rule, linked: rule.linked } }), played = runningPreset(source);
    if (fitsStorage(played)) { one++; assert.ok(normalizePreset(source)); assert.throws(() => openSaved(stored(source)), /version 1/); }
    else { two++; assert.equal(labels(openSaved(stored(source))), labels(played)); assert.throws(() => normalizePreset(source)); }
  }
  assert.ok(two > 100 && one > 100, `${two} and ${one}`);
});
const changed = (id: string, change: (source: Json) => void) => { const source = copy(row(id).source) as Json; change(source); return source; };
const later: Record<string, Json> = {
  'version 3': changed('g-sharp', s => { s.collection.version = 3; }), 'version 3 with another shape': { id: 'custom-3', name: 'Later', collection: { version: 3, steps: [1] }, range: 7 },
  'unknown field': changed('g-sharp', s => { s.scale = 'dorian'; }), 'unknown choice': changed('g-sharp', s => { s.collection.steps = []; }),
  'unknown key field': changed('g-sharp', s => { s.key.degree = 2; }), 'unknown instrument': changed('bulk', s => { s.instrument = 'theremin'; }),
};
const damaged: Record<string, Json> = {
  'version 1 could hold it': changed('waiting', s => { s.collection.include = ['G♯']; }), 'only a removed double': changed('waiting', s => { s.collection.include = []; s.collection.exclude = ['F𝄪']; }),
  'a removed double in an ordinary key': changed('waiting', s => { s.collection.exclude = ['F𝄪']; }),
  'the signature of another key': changed('g-sharp', s => { s.key.fifths = -4; }), 'fifths as text': changed('g-sharp', s => { s.key.fifths = '8'; }), 'a tonic past the limit': changed('g-sharp', s => { s.key.tonic.accidental = 2; s.key.fifths = 15; }),
  'no octave on the tonic': changed('g-sharp', s => { delete s.key.tonic.octave; }), minor: changed('g-sharp', s => { s.key.mode = 'minor'; }), 'no key': changed('g-sharp', s => { delete s.key; }),
  'an end from another key': changed('g-sharp', s => { s.range[1] = 'G4'; }), 'an end respelled': changed('a-sharp', s => { s.range[1] = 'A4'; }), 'music signs in a range': changed('g-sharp', s => { s.range = ['G♯3', 'G♯4']; }),
  'a start on a double': changed('a-sharp', s => { s.range[0] = 'C##4'; }), 'a start outside a linked key': changed('g-sharp', s => { s.range[0] = 'A#3'; }), 'high before low': changed('g-sharp', s => { s.range = ['G#4', 'G#3']; }), 'octave 9': changed('g-sharp', s => { s.range[1] = 'G#9'; }),
  'an unknown letter': changed('g-sharp', s => { s.range[0] = 'H#3'; }), 'one boundary': changed('g-sharp', s => { s.range.pop(); }),
  'choices out of order': changed('crossing', s => { s.collection.include.reverse(); }), 'a repeated choice': changed('crossing', s => { s.collection.include = ['B𝄪', 'B𝄪']; }), 'added and removed': changed('crossing', s => { s.collection.exclude = ['B𝄪']; }),
  'a triple sharp': changed('crossing', s => { s.collection.include = ['F𝄪♯']; }), 'typed signs': changed('crossing', s => { s.collection.include = ['F##']; }), 'huge lists': changed('crossing', s => { s.collection.include = Array(100_000).fill('B𝄪'); }),
  'an empty bulk': changed('bulk', s => { s.collection.bulk = []; }), 'bulk doubles': changed('bulk', s => { s.collection.bulk = [2]; }), 'bulk out of order': changed('bulk', s => { s.collection.bulk = [1, 0]; }),
  'no list': changed('g-sharp', s => { delete s.collection.exclude; }), 'linked as text': changed('g-sharp', s => { s.collection.linked = 'yes'; }), 'nothing left': changed('no-double', s => { s.collection.exclude = ['G♯', 'A♯', 'B♯']; }),
  'ledger limits': changed('g-sharp', s => { s.ledgerAbove = 2; }), 'no signature': changed('g-sharp', s => { s.keyless = false; }), 'the Custom editor': changed('g-sharp', s => { s.editorVersion = 2; }), 'lines only': changed('g-sharp', s => { s.content = 'lines'; }), 'added sharps': changed('g-sharp', s => { s.accidentals = 'sharps'; }),
  'a bad ID': changed('g-sharp', s => { s.id = 'a b'; }), 'a long name': changed('g-sharp', s => { s.name = 'x'.repeat(81); }), 'an unknown clef': changed('g-sharp', s => { s.clef = 'soprano'; }), 'an instrument number': changed('bulk', s => { s.instrument = 7; }),
};
test('later and contradictory records are kept, explained and closed, and their neighbors stay in use', () => {
  const bad = { ...later, ...damaged };
  for (const [name, source] of Object.entries(bad)) assert.throws(() => openSaved(source as PresetSource), (error: Error) => (error instanceof UnknownFormat) === name in later, name);
  // Alone, so that the message is certain. The IDs repeat across the list below.
  for (const [name, source] of Object.entries(bad)) {
    const data = parseBackup(JSON.stringify({ ...emptySnapshot(), customPresets: [row('d-sharp').source, source, old.customPresets[0]] }));
    assert.equal(data.customPresets.length, 2, name); assert.deepEqual(data.unread!.map(entry => entry.raw), [source], name);
    assert.match(unreadMessage(data.unread![0]!, 'tuNotes'), name in later ? /needs a newer version/ : /can’t be opened/, name);
    assert.deepEqual(JSON.parse(serialize(data)).customPresets[1], source, name);
  }
  const text = JSON.stringify(mixed(Object.values(bad).slice(0, 40).map((source, i) => ({ ...source, id: `custom-bad-${i}` }))));
  const data = parseBackup(text);
  assert.equal(data.customPresets.length, rows.length + old.customPresets.length); assert.equal(data.unread!.length, 40);
  assert.deepEqual(JSON.parse(serialize(data)).customPresets, JSON.parse(text).customPresets);
});
test('a history entry says 2 only when it needs to, and keeps the written names', () => {
  const profile = parseBackup(JSON.stringify(mixed())).profiles[0]!, preset = openSaved(row('choices').source);
  assert.equal(profile.unread, undefined);
  assert.equal(fingerprint(preset), history.context.fingerprint, 'the exercise finds its history');
  const found = savedContext(profile, preset, false, 'practice')!;
  assert.deepEqual(found.notes['F𝄪4']!.map(entry => [entry.pitch.accidental, entry.correct]), [[2, true], [2, false]]);
  assert.equal(profile.results.at(-1)!.context, history.context.fingerprint);
  // The short G♯ range has no double. Its key alone needs a 2. A range whose double lies outside the span does not.
  assert.equal(JSON.parse(fingerprint(openSaved(row('no-double').source)))[1], 2); assert.equal(JSON.parse(fingerprint(openSaved(row('waiting').source)))[1], 1);
  const wrong: [string, (parts: any[], context: Json) => void][] = [
    ['needs 2', parts => { parts[1] = 1; }], ['needs 1', parts => { parts[3] = 'G'; parts[5] = ['G4']; }], ['later', parts => { parts[1] = 3; }], ['no such key', parts => { parts[3] = 'G##'; }], ['no key', parts => { parts[3] = 'none'; }],
    ['typed sign', parts => { parts[5][5] = 'F##4'; }], ['repeat', parts => { parts[5][1] = 'G♯3'; }], ['added sharps', parts => { parts[4] = 'sharps'; }],
    ['wrong note', (_, context) => { context.notes['F𝄪4'][0].pitch.accidental = 1; }], ['triple', (_, context) => { context.notes['F𝄪4'][0].pitch.accidental = 3; }], ['partner as answer', (_, context) => { Object.assign(context.notes['F𝄪4'][0].answer, { letter: 'G', accidental: 0 }); }],
  ];
  for (const [name, change] of wrong) {
    const data = mixed(), context = data.profiles[0].contexts.at(-1), parts = JSON.parse(context.fingerprint);
    change(parts, context); context.fingerprint = JSON.stringify(parts);
    const opened = parseBackup(JSON.stringify(data));
    assert.deepEqual(opened.profiles[0]!.unread!.contexts.map(entry => entry.raw), [context], name);
    assert.deepEqual(JSON.parse(serialize(opened)).profiles[0].contexts, data.profiles[0].contexts, name);
  }
});
test('play, save, reload, export and import keep every version 2 record, and a round on one records nothing', async () => {
  const { store, factory } = await connected(mixed()), before = store.export(), expected = JSON.parse(JSON.stringify(mixed()));
  assert.equal(store.durable, true); assert.equal(store.message, '');
  assert.deepEqual(JSON.parse(before).customPresets.filter((p: Json) => p.collection?.version === 2), rows.map(item => item.source));
  for (const preset of [openSaved(row('choices').source), presets[0]!]) {
    const round = new Practice(preset, true); store.beginRound(round, 'seat-1');
    for (let i = 0; i < 12; i++) { round.answer(round.token, { letter: round.pitch.letter, accidental: round.pitch.accidental }); assert.equal(round.last!.correct, true); store.observe('seat-1', preset, round.last!, false, undefined, round); round.advance(round.token, true); }
    round.finish(); store.record('seat-1', round); await store.flush();
    if (preset.collection) assert.equal(store.export(), before, 'the version 2 round');
  }
  store.update(data => { data.profiles[0]!.name = 'Renamed'; }); await store.flush(); await store.close();
  const again = await connected(undefined, factory), text = again.store.export(), read = JSON.parse(text);
  assert.deepEqual(read.customPresets, expected.customPresets); assert.equal(read.profiles[0].defaultPresetId, 'custom-choices'); assert.equal(read.configuration.presetId, 'custom-choices');
  assert.deepEqual(read.profiles[0].contexts.find((c: Json) => c.fingerprint === history.context.fingerprint), history.context); assert.ok(read.profiles[0].results.some((r: Json) => r.context === history.result.context));
  await again.store.close();
  const other = await connected(); await other.store.replace(parseBackup(text)); assert.equal(other.store.export(), text); await other.store.close();
});
test('two tabs save beside version 2 records', async () => {
  const a = await connected(mixed([{ ...later['version 3'], id: 'custom-later' }])), b = await connected(undefined, a.factory);
  a.store.update(data => { data.customPresets[0] = { ...data.customPresets[0]!, name: 'From tab A' }; }); b.store.update(data => { data.profiles[1]!.name = 'From tab B'; });
  await Promise.all([a.store.flush(), b.store.flush()]); await a.store.close(); await b.store.close();
  const { store } = await connected(undefined, a.factory), data = JSON.parse(store.export()); await store.close();
  assert.equal(data.customPresets[0].name, 'From tab A'); assert.equal(data.profiles[1].name, 'From tab B');
  assert.deepEqual(data.customPresets.slice(1, 1 + rows.length), rows.map(item => item.source)); assert.equal(data.customPresets[1 + rows.length].collection.version, 3);
});
test('an import that stops partway leaves the earlier version 2 records', async () => {
  const { store, factory } = await connected(mixed()), before = store.export(), put = failingPut();
  try {
    put.failAt(2); // The first profile is already written when the next write fails.
    await assert.rejects(async () => store.replace(parseBackup(JSON.stringify(old))));
  } finally { put.restore(); }
  assert.ok(put.calls >= 2); assert.equal(store.export(), before); await store.close();
  const again = await connected(undefined, factory); assert.equal(again.store.export(), before); await again.store.close();
});
function failingPut() {
  const prototype = IDBObjectStore.prototype as any, original = prototype.put;
  const state = { calls: 0, failAt(at: number) { prototype.put = function (...args: unknown[]) { if (++state.calls === at) throw new Error('Disk full'); return original.apply(this, args); }; }, restore() { prototype.put = original; } };
  return state;
}
test('the last choice on this device opens in Practice, and reaches a class only when sending is on', async t => {
  const original = sending.doubles; t.after(() => { sending.doubles = original; });
  sending.doubles = false;
  const values = new Map<string, string>(); (globalThis as any).localStorage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); }, removeItem: (key: string) => { values.delete(key); } };
  try {
    const { store } = await connected({ ...copy(old), customPresets: rows.map(item => item.source), profiles: [], configuration: { ...old.configuration, remember: false, profileId: null, presetId: 'custom-choices' } });
    assert.equal(personalChoice(store), undefined, 'the setup screen opens the saved range itself'); for (const written of [true, false]) assert.equal(personalRange(store, written), undefined);
    sending.doubles = true; assert.equal(personalRange(store, true)!.pool.join(' '), row('choices').notes); assert.equal(personalRange(store, false), undefined, 'no game offers these notes'); sending.doubles = false;
    const preset = openSaved(row('choices').source), before = [...values];
    rememberRange(store, preset, true); assert.deepEqual([...values], before, 'choosing one stores nothing');
    const kept = { source: { ...row('choices').source, id: 'custom-shared', name: openSaved({ ...row('choices').source, id: 'custom-shared' }).name }, pool: preset.pool.map(pitchLabel), expansionPools: [], adaptive: false, showKeySignature: true };
    values.set(personalKey, JSON.stringify(kept)); values.set('tunotes:class-personal-preset-id', 'custom-choices');
    const choice = personalChoice(store)!; assert.equal(JSON.stringify(choice.range), JSON.stringify(kept));
    assert.equal(restoredPreset(store, choice).id, 'custom-choices'); assert.equal(personalRange(store, true), undefined);
    sending.doubles = true; assert.deepEqual(validateRange(personalRange(store, true), false, undefined, true), kept); assert.equal(personalRange(store, false), undefined); sending.doubles = false;
    values.set('tunotes:class-personal-preset-id', 'gone'); assert.equal(restoredPreset(store, personalChoice(store)!).id, 'custom-current');
    for (const change of [{ pool: ['G4'] }, { expansionPools: [['A4']] }, { extra: 1 }]) { values.set(personalKey, JSON.stringify({ ...kept, ...change })); assert.equal(personalChoice(store), undefined); }
    await store.close();
  } finally { delete (globalThis as any).localStorage; }
});
test('Custom and Chromatic Tug start from the range without changing it', () => {
  for (const { source, about } of rows) {
    const before = JSON.stringify(source), preset = openSaved(source), span = bounds(preset);
    const ordinary = normalizePreset(storedSource(source)); assert.ok(!theoretical(ordinary.key) && !ordinary.pool.some(note => doubled(spelling(note))), about);
    const copyOf = rangeSource(source, span); assert.equal(copyOf.collection!.version, 1, 'an edited copy claims no saved format'); assert.equal(labels(runningPreset(copyOf)), labels(preset), about);
    assert.equal(JSON.stringify(source), before);
  }
});

const unsent = /can’t be shared yet/, elsewhere = /Practice and Challenge, not here yet/;
const activity = (preset: Preset, mode: 'practice' | 'challenge' | 'multiplayer' = 'practice') => ({ mode, ranges: [captureRange(preset, false, true)], pace: 'instant', intro: false, rules: defaultTimed, format: 'turns' }) as NotesActivity;
/** The same data that a version 2 range would have in a game, if a page sent one. */
const games = (source: PresetSource, notes: string[]): [string, ActivityAdapter<any>, Json][] => {
  const range = { source, pool: notes, expansionPools: [], adaptive: false, showKeySignature: true }, game = { source, notes, input: 'names' };
  return [
    ['yard-guard', yardAdapter, { timerMode: '2m', input: 'piano', expansionModel: 'yard-v1', muted: true, range }],
    ['memory', arcadeAdapters.memory, { range: game, showKeySignature: true, micOffset: '0' }], ['hot-dog', arcadeAdapters['hot-dog'], { players: 2, seats: [{ ...game, instrument: '' }], showKeySignature: true, speed: 'Classic' }],
  ];
};
test('rollback keeps version 2 readable in Practice and Challenge and stops new sharing', async t => {
  const original = sending.doubles; t.after(() => { sending.doubles = original; });
  sending.doubles = false;
  for (const { source, about } of rows) for (const mode of ['practice', 'challenge'] as const) {
    const preset = openSaved(source), value = activity(preset, mode);
    assert.deepEqual(notesAdapter.validate(copy(value)), value, about); assert.deepEqual(value.ranges[0]!.pool, preset.pool.map(pitchLabel), about);
    assert.deepEqual(rangePreset(value.ranges[0]!).pool, preset.pool);
    assert.deepEqual(notesAdapter.validate({ ...value, ranges: [{ ...value.ranges[0]!, source: { ...value.ranges[0]!.source, name: 'Something else' } }] }).ranges[0]!.source.name, value.ranges[0]!.source.name, 'a label is only text');
    assert.throws(() => notesAdapter.validate({ ...value, ranges: [{ ...value.ranges[0]!, pool: value.ranges[0]!.pool.slice(1) }] }), /same notes/);
    await assert.rejects(activityUrl('https://tuno.cc/', notesAdapter, value), unsent); assert.throws(() => validateProjectorDemo(mode, value), unsent);
    assert.ok(requiredFormats(value).includes('range-collection-2')); assert.equal(canRead(classFormats.filter(name => name !== 'range-collection-2'), requiredFormats(value)), false);
    // The other readers still refuse it.
    assert.throws(() => normalizePreset(source), UnknownFormat); assert.throws(() => normalizePreset(source, { legacySpellings: true }), UnknownFormat);
  }
});
test('links and classes carry every version 2 range whole by default', async () => {
  assert.equal(sending.doubles, true);
  const c = await classRoom(Room), teacher = await c.connect('teacher', c.token, classFormats), student = await c.connect('student', undefined, classFormats), older = await c.connect('student', undefined, classFormats.filter(name => name !== 'range-collection-2'));
  assert.ok(teacher.view.classMode.sends.includes('range-collection-2'));
  for (const { source, about } of rows) {
    const preset = openSaved(source), value = activity(preset);
    for (const mode of ['practice', 'challenge'] as const) {
      const settings = activity(preset, mode);
      assert.deepEqual(validateProjectorDemo(mode, settings).settings, settings);
      assert.deepEqual(lessonFor(mode, settings, false, 'assigned').settings, settings);
      assert.throws(() => requireClassSendable(mode, settings, ['uncommon-names-1', 'range-collection-1']), /Class Mode is updating/);
      const url = await activityUrl('https://tuno.cc/', notesAdapter, settings), back = await readActivityLink(url, notesAdapter);
      assert.ok(back.kind === 'loaded', about); assert.deepEqual(back.value, settings);
    }
    await teacher.send('launch', { activity: 'practice', rangePolicy: 'assigned', collective: true, closeCurrent: true, settings: value });
    assert.deepEqual(student.view.classMode.notes, value, about); assert.deepEqual(receiveActivity(copy(student.view) as never), student.view, about);
    assert.deepEqual(older.view.classMode.held, { mode: 'practice' }, about); assert.doesNotMatch(JSON.stringify(older.view), /𝄪|𝄫|"version":2/u);
    const { id, pitch } = c.room.load().prompt;
    await student.send('noteAnswer', { prompt: id, answer: spelling(pitch) }); assert.equal(teacher.view.roster.find((seat: Json) => seat.name === student.view.name).response, spelling(pitch));
  }
  assert.deepEqual(teacher.errors, []);
});
test('games, relay turns and shared-device play refuse version 2 with a reason, with sending on or off', async t => {
  const original = sending.doubles; t.after(() => { sending.doubles = original; });
  const { newRelay, relayCommand } = await import('../classroom/hot-dog.js' as string);
  for (const doubles of [false, true]) for (const { source, about } of rows) {
    sending.doubles = doubles;
    const preset = openSaved(source), notes = preset.pool.map(pitchLabel);
    assert.throws(() => notesAdapter.validate({ ...activity(preset), mode: 'multiplayer' }), elsewhere, about);
    for (const [id, adapter, value] of games(source, notes)) {
      assert.throws(() => adapter.validate(copy(value)), elsewhere, `${id}: ${about}`); await assert.rejects(activityUrl('https://tuno.cc/', adapter, value as never), doubles ? elsewhere : unsent);
      assert.throws(() => validateProjectorDemo(id as never, value), elsewhere); assert.throws(() => lessonFor(id as never, value, false, 'assigned'), elsewhere);
    }
    // A student's own range in Hot Dog Relay is checked by the class server.
    const state = { relay: newRelay(), rangePolicy: 'personal', settings: { seats: [gameNotes(presets[2], 'names')] } };
    assert.throws(() => relayCommand(state, { role: 'student', name: 'A' }, { action: 'relayReady', range: { source, notes, input: 'names' } }, null, 0), elsewhere, about);
    assert.deepEqual(state.relay.ranges, {});
  }
});
test('the class server reads version 2, and none of the code that saves work', async () => {
  // It must check the notes of a range before it passes them on, so it has the reader. Saved work stays on the device.
  const { metafile } = await build({ entryPoints: ['classroom/worker.js'], bundle: true, write: false, metafile: true, format: 'esm', platform: 'browser', external: ['cloudflare:*'], logLevel: 'silent' });
  const files = Object.keys(metafile.inputs); assert.ok(files.includes('src/apps/tunotes/domain/saved-range.ts'));
  assert.deepEqual(files.filter(file => file.includes('/persistence/')), []);
});
test('the sounds and staff places behind the crossings', () => {
  const at = (id: string, name: string) => openSaved(row(id).source).pool.find(note => pitchLabel(note) === name)!;
  for (const [id, name, sound, code] of [['b-sharp', 'B♯3', 60, 'B#3'], ['f-flat', 'C♭5', 71, 'Cb5'], ['crossing', 'B𝄪4', 73, 'B##4'], ['crossing', 'C𝄫4', 58, 'Cbb4'], ['crossing', 'C𝄫5', 70, 'Cbb5']] as const) {
    const note = at(id, name); assert.deepEqual([chromatic(note), pitchCode(note)], [sound, code]); assert.equal(diatonic(note) % 7, letters.indexOf(note.letter));
  }
});
