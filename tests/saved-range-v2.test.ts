/** Saved ranges, version 2: read exactly, kept unchanged, never made, never sent. Specification: docs/architecture/range-collections.md#version-2. */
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
import { captureRange, notesAdapter, validateRange } from '../src/apps/tunotes/sharing.ts';
import { yardAdapter } from '../src/apps/tunotes/yard-sharing.ts';
import { canRead, requiredFormats } from '../src/shared/classroom/format-needs.ts';
import { classFormats } from '../src/shared/classroom/formats.ts';
import { lessonFor } from '../src/shared/classroom/lessons.ts';
import { validateProjectorDemo } from '../src/shared/classroom/projector-demo.ts';
import { activityUrl, type ActivityAdapter } from '../src/shared/sharing/activity-link.ts';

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
test('the last choice on this device opens in Practice and never reaches a class', async () => {
  const values = new Map<string, string>(); (globalThis as any).localStorage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); }, removeItem: (key: string) => { values.delete(key); } };
  try {
    const { store } = await connected({ ...copy(old), customPresets: rows.map(item => item.source), profiles: [], configuration: { ...old.configuration, remember: false, profileId: null, presetId: 'custom-choices' } });
    assert.equal(personalChoice(store), undefined, 'the setup screen opens the saved range itself'); assert.equal(personalRange(store), undefined);
    const preset = openSaved(row('choices').source), before = [...values];
    rememberRange(store, preset, true); assert.deepEqual([...values], before, 'choosing one stores nothing');
    const kept = { source: { ...row('choices').source, id: 'custom-shared', name: openSaved({ ...row('choices').source, id: 'custom-shared' }).name }, pool: preset.pool.map(pitchLabel), expansionPools: [], adaptive: false, showKeySignature: true };
    values.set(personalKey, JSON.stringify(kept)); values.set('tunotes:class-personal-preset-id', 'custom-choices');
    const choice = personalChoice(store)!; assert.equal(JSON.stringify(choice.range), JSON.stringify(kept));
    assert.equal(restoredPreset(store, choice).id, 'custom-choices'); assert.equal(personalRange(store), undefined);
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

const refused = /can’t be sent yet|needs a newer version|double accidental/;
test('links, class launches, demos, lessons and relay turns refuse version 2 with a reason', async () => {
  const { newRelay, relayCommand } = await import('../classroom/hot-dog.js' as string);
  for (const { source, about } of rows) {
    const preset = openSaved(source), pool = preset.pool.map(pitchLabel);
    assert.throws(() => captureRange(preset, false, true), refused, about); assert.throws(() => normalizePreset(source), UnknownFormat); assert.throws(() => normalizePreset(source, { legacySpellings: true }), UnknownFormat);
    const range = { source, pool, expansionPools: [], adaptive: false, showKeySignature: true }, notes = { source, notes: pool, input: 'names' };
    assert.throws(() => validateRange(range), refused, about); assert.throws(() => validateRange(range, true), refused, about);
    const sent: [string, ActivityAdapter<any>, Json][] = [
      ['practice', notesAdapter, { mode: 'practice', ranges: [range], pace: 'instant', intro: false, rules: defaultTimed, format: 'turns' }], ['challenge', notesAdapter, { mode: 'challenge', ranges: [range], pace: 'instant', intro: false, rules: defaultTimed, format: 'turns' }],
      ['yard-guard', yardAdapter, { timerMode: '2m', input: 'piano', expansionModel: 'yard-v1', muted: true, range }],
      ['memory', arcadeAdapters.memory, { range: notes, showKeySignature: true, micOffset: '0' }], ['hot-dog', arcadeAdapters['hot-dog'], { players: 2, seats: [{ ...notes, instrument: '' }], showKeySignature: true, speed: 'Classic' }],
    ];
    for (const [id, adapter, value] of sent) {
      assert.throws(() => adapter.validate(copy(value)), refused, `${id}: ${about}`); await assert.rejects(activityUrl('https://tuno.cc/', adapter, value as never), refused);
      assert.throws(() => validateProjectorDemo(id as never, value), refused); assert.throws(() => lessonFor(id as never, value, false, 'assigned'), refused);
      assert.ok(requiredFormats(value).includes('unregistered')); assert.equal(canRead(classFormats, requiredFormats(value)), false, 'no page can ask for it');
    }
    // A student's own range in Hot Dog Relay is checked by the class server.
    const state = { relay: newRelay(), rangePolicy: 'personal', settings: { seats: [gameNotes(presets[2], 'names')] } };
    assert.throws(() => relayCommand(state, { role: 'student', name: 'A' }, { action: 'relayReady', range: notes }, null, 0), refused, about);
    assert.deepEqual(state.relay.ranges, {});
  }
  assert.deepEqual([...classFormats], ['range-collection-1', 'uncommon-names-1', 'team-survival-1', 'level-meter-1', 'chromatic-solfege-1']);
});
test('the class server does not contain the version 2 reader', async () => {
  const { metafile } = await build({ entryPoints: ['classroom/worker.js'], bundle: true, write: false, metafile: true, format: 'esm', platform: 'browser', external: ['cloudflare:*'], logLevel: 'silent' });
  const files = Object.keys(metafile.inputs); assert.ok(files.includes('src/apps/tunotes/domain/collection.ts'));
  assert.ok(!files.some(file => file.endsWith('saved-range.ts') || file.includes('/persistence/')), files.filter(file => file.includes('saved-range')).join());
});
test('the sounds and staff places behind the crossings', () => {
  const at = (id: string, name: string) => openSaved(row(id).source).pool.find(note => pitchLabel(note) === name)!;
  for (const [id, name, sound, code] of [['b-sharp', 'B♯3', 60, 'B#3'], ['f-flat', 'C♭5', 71, 'Cb5'], ['crossing', 'B𝄪4', 73, 'B##4'], ['crossing', 'C𝄫4', 58, 'Cbb4'], ['crossing', 'C𝄫5', 70, 'Cbb5']] as const) {
    const note = at(id, name); assert.deepEqual([chromatic(note), pitchCode(note)], [sound, code]); assert.equal(diatonic(note) % 7, letters.indexOf(note.letter));
  }
});
