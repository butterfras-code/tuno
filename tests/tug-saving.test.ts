/** Saving ranges from Chromatic Tug: one stored form, exact round trips, and nothing else in the store touched. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { IDBFactory, IDBObjectStore } from 'fake-indexeddb';
import { keySignature, letters, majorKey, pitchLabel, type Accidental } from '../src/apps/tunotes/domain/notation.ts';
import { fingerprint, fitsStorage, presets, runningPreset, workingRange, type Preset, type PresetSource } from '../src/apps/tunotes/domain/presets.ts';
import { openSaved, storedForm } from '../src/apps/tunotes/domain/saved-range.ts';
import { blank, toggleSpelling } from '../src/apps/tunotes/domain/tug-edits.ts';
import { bounds, move, rangeSource, startingPreset } from '../src/apps/tunotes/domain/tug-range.ts';
import { defaultTimed, Challenge } from '../src/apps/tunotes/engine/challenge.ts';
import { Practice } from '../src/apps/tunotes/engine/practice.ts';
import { personalChoice, personalKey, personalRange, rememberRange, restoredPreset } from '../src/apps/tunotes/persistence/class-range.ts';
import { connectNotesStore } from '../src/apps/tunotes/persistence/session.ts';
import { NotesStore, emptySnapshot, parseBackup } from '../src/apps/tunotes/persistence/store.ts';
import { storedPresets } from '../src/apps/tunotes/persistence/unread.ts';

type Json = Record<string, any>;
const plain = (value: unknown): any => JSON.parse(JSON.stringify(value));
const read = (name: string) => JSON.parse(readFileSync(new URL(`./fixtures/musical-model/${name}.json`, import.meta.url), 'utf8'));
const { rows, history }: { rows: { id: string; source: PresetSource; notes: string }[]; history: { context: Json; result: Json } } = read('saved-ranges-v2');
const old: Json = read('saved-work-v7');
const labels = (preset: Preset) => preset.pool.map(pitchLabel).join(' ');
const soprano = startingPreset('vocal-soprano'), start = bounds(soprano), at = (letter: string, accidental: Accidental, octave = 4) => ({ letter: letter as 'C', accidental, octave });
const gSharp = () => rangeSource(soprano, move({ ...start, key: majorKey(at('G', 1)) }, at('G', 1, 3), 8));
const fMajor = () => { const span = move(start, at('F', 0), 8); return rangeSource(soprano, { ...span, rule: toggleSpelling(toggleSpelling(blank(), at('F', 1), false), at('G', 0), true) }); };
/** Work a student already has, with rows from both versions, a later one and a damaged one. */
function work() {
  const data = structuredClone(old), profile = data.profiles[0];
  data.customPresets.push(...rows.slice(0, 3).map(row => structuredClone(row.source)), { id: 'custom-later', name: 'Later', collection: { version: 9 } }, { id: 'custom-broken', name: 'Broken', range: 7 });
  profile.contexts.push({ fingerprint: '["custom-later",9]', version: 9, updated: 5 });
  data.configuration.remember = true; data.configuration.profileId = profile.id;
  return data;
}
async function connected(data?: Json, factory = new IDBFactory(), on = true) {
  const values = new Map(data ? [['tunotes:data:v1', JSON.stringify(data)]] : []);
  const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); }, removeItem: (key: string) => { values.delete(key); } };
  const { store } = await connectNotesStore(storage, undefined, factory); store.tugRanges = on;
  assert.equal(store.durable, true);
  return { store, factory };
}
const exported = (store: NotesStore): Json => JSON.parse(store.export());
const reopened = async (factory: IDBFactory) => { const { store } = await connected(undefined, factory), data = exported(store), text = store.export(); await store.close(); return { data, text }; };
function play(store: NotesStore, preset: Preset, count = 12, challenge = false) {
  const profile = store.profile()!.id, round = challenge ? new Challenge(preset, defaultTimed) : new Practice(preset, true);
  if (round instanceof Challenge) round.startPlaying();
  store.beginRound(round, profile);
  if (!challenge) for (let i = 0; i < count; i++) { round.answer(round.token, { letter: round.pitch.letter, accidental: round.pitch.accidental }); store.observe(profile, preset, round.last!, false, undefined, round); round.advance(round.token, true); }
  round.finish(); store.record(profile, round); return store.flush();
}

test('the two stored forms are exactly the ones in the specification', () => {
  assert.equal(JSON.stringify(storedForm({ ...gSharp(), id: 'custom-1', name: 'G♯ study', instrument: undefined })), JSON.stringify({
    id: 'custom-1', name: 'G♯ study', clef: 'treble', range: ['G#3', 'G#4'], content: 'lines-and-spaces',
    key: { tonic: { letter: 'G', accidental: 1, octave: 4 }, fifths: 8, mode: 'major' }, accidentals: 'key-only', collection: { version: 2, linked: true, include: [], exclude: [] } }));
  assert.equal(JSON.stringify(storedForm({ ...fMajor(), id: 'custom-2', name: 'F study' })), JSON.stringify({
    id: 'custom-2', name: 'F study', clef: 'treble', range: ['F4', 'F5'], content: 'lines-and-spaces',
    key: { tonic: { letter: 'F', accidental: 0, octave: 4 }, fifths: -1, mode: 'major' }, accidentals: 'key-only', collection: { version: 1, linked: true, include: ['F♯'], exclude: ['G'] }, instrument: 'vocal-soprano' }));
  assert.match(storedForm(gSharp()).name, /^G♯3–G♯4 · G♯ major$/, 'an unnamed range is named by its notes');
  for (const { source } of rows) assert.equal(JSON.stringify(storedForm(source)), JSON.stringify(source), 'a stored range is already in its form');
  const classic = old.customPresets[0]; assert.equal(JSON.stringify(storedForm(classic)), JSON.stringify(classic));
  assert.throws(() => storedForm({ ...gSharp(), collection: { ...blank(), exclude: ['G♯', 'A♯', 'B♯', 'C♯', 'D♯', 'E♯', 'F𝄪'] } }), /at least one note/);
});
test('every range Tug can make keeps its notes and spelling, in the lowest version that holds it, in one form', () => {
  const signs: readonly Accidental[] = [-1, 0, 1], count = { 1: 0, 2: 0 };
  const rules = [blank(), blank(false), { ...blank(), bulk: signs, include: ['G', 'F𝄪', 'B𝄫'], exclude: ['A♯'] }, { ...blank(), include: ['F♯', 'C♯'], exclude: ['C𝄪'] }];
  for (const letter of letters) for (const accidental of signs) for (const rule of rules) for (const size of [3, 5, 8, 15, 22]) {
    const span = move({ ...start, key: majorKey({ letter, accidental }), rule: { ...rule, linked: true } }, { letter, accidental, octave: 3 }, size);
    const source = rangeSource(soprano, { ...span, rule: { ...span.rule, linked: rule.linked } }), played = runningPreset(source), kept = storedForm(source);
    assert.equal(labels(openSaved(kept)), labels(played)); assert.equal(kept.collection!.version, fitsStorage(played) ? 1 : 2); count[kept.collection!.version]++;
    assert.equal(JSON.stringify(storedForm(kept)), JSON.stringify(kept));
    const shuffled = { ...source, collection: { ...source.collection!, include: [...source.collection!.include].reverse(), exclude: [...source.collection!.exclude].reverse() } };
    assert.equal(JSON.stringify(storedForm(shuffled)), JSON.stringify(kept), 'the order of taps leaves no trace');
    assert.deepEqual(plain(parseBackup(JSON.stringify({ ...emptySnapshot(), customPresets: [{ ...kept, id: 'custom-x' }] })).customPresets), plain([{ ...kept, id: 'custom-x' }]));
  }
  assert.ok(count[1] > 100 && count[2] > 100, JSON.stringify(count));
});

test('a saved range, its history and its scores survive a reload, a backup and a restore', async () => {
  const { store, factory } = await connected(work()), before = exported(store);
  const kept = [store.savePreset(storedForm(gSharp()), 'My G♯'), store.savePreset(storedForm(fMajor()), 'My F')];
  await store.flush();
  for (const source of kept) { await play(store, openSaved(source)); await play(store, openSaved(source), 0, true); }
  await store.close();
  const { data, text } = await reopened(factory);
  assert.deepEqual(data.customPresets, [...before.customPresets, ...JSON.parse(JSON.stringify(kept))]); assert.deepEqual(kept.map(p => p.name), ['My G♯', 'My F']);
  for (const [i, source] of kept.entries()) for (const activity of ['practice', 'challenge'] as const) {
    const id = fingerprint(openSaved(source), false, activity); assert.equal(JSON.parse(id)[1], i ? 1 : 2);
    if (activity === 'practice') assert.equal(Object.values<Json[]>(data.profiles[0].contexts.find((c: Json) => c.fingerprint === id).notes).flat().length, 12);
    assert.equal(data.profiles[0].results.filter((r: Json) => r.context === id).length, 1, activity);
  }
  for (const row of [...before.profiles[0].contexts, ...before.profiles[0].results]) assert.ok([...data.profiles[0].contexts, ...data.profiles[0].results].some(other => JSON.stringify(other) === JSON.stringify(row)));
  assert.deepEqual(data.profiles.slice(1), before.profiles.slice(1));
  const other = await connected(); await other.store.replace(parseBackup(text)); assert.equal(other.store.export(), text); await other.store.close();
  assert.equal((await reopened(other.factory)).text, text);
});
test('with Tug closed, a version 2 round records nothing, as before', async () => {
  const { store, factory } = await connected(work(), undefined, false), before = store.export();
  await play(store, openSaved(rows[0]!.source)); assert.equal(store.export(), before);
  assert.deepEqual(store.myRanges(), store.data.customPresets); await store.close(); assert.equal((await reopened(factory)).text, before);
  assert.equal(new NotesStore().tugRanges, false, 'closed unless the build opens it');
});
test('the range being tried is one working copy: never a preset, never over earlier work', async () => {
  const { store } = await connected(work()), before = exported(store).customPresets;
  assert.equal(gSharp().id, workingRange); assert.notEqual(workingRange, 'custom-current');
  for (const source of [gSharp(), fMajor()]) store.update(data => { const i = data.customPresets.findIndex(p => p.id === workingRange); if (i < 0) data.customPresets.push(storedForm(source)); else data.customPresets[i] = storedForm(source); });
  await store.flush(); const after = exported(store).customPresets;
  assert.equal(after.length, before.length + 1); assert.deepEqual(after.slice(0, -1), before);
  assert.ok(!store.myRanges().some(p => p.id === workingRange)); assert.equal(store.myRanges().length, store.data.customPresets.length - 1);
  assert.throws(() => store.renamePreset(workingRange, 'X')); await store.close();
});
test('renaming changes one name', async () => {
  const { store, factory } = await connected(work()), before = exported(store), id = rows[1]!.source.id;
  store.renamePreset(id, '  New name '); await store.flush(); await store.close();
  const { data } = await reopened(factory), row = before.customPresets.find((p: Json) => p.id === id); row.name = 'New name';
  assert.deepEqual(data, before);
  assert.throws(() => store.renamePreset(id, '   '), /name/); assert.throws(() => store.renamePreset('custom-later', 'X')); assert.throws(() => store.savePreset(storedForm(gSharp()), ''), /name/);
});
test('deleting takes one range with its own history, in every profile, and leaves the rest', async () => {
  const data = work(), id = rows[0]!.source.id;
  const context = { ...structuredClone(history.context), fingerprint: fingerprint(openSaved(rows[0]!.source)), notes: {} }, result = { ...structuredClone(history.result), context: context.fingerprint };
  const never = structuredClone(data); never.customPresets = never.customPresets.filter((p: Json) => p.id !== id);
  const clean = await connected(never), without = exported(clean.store); await clean.store.close();
  for (const profile of data.profiles) { profile.contexts.unshift(structuredClone(context)); profile.results.unshift(structuredClone(result)); profile.defaultPresetId = id; }
  data.configuration.presetId = id;
  const { store, factory } = await connected(data), twin = await connected(undefined, factory);
  store.removePreset(id); await store.flush();
  const memory = exported(store); await store.close();
  const after = (await reopened(factory)).data; assert.deepEqual(after, memory, 'memory and storage agree');
  assert.deepEqual(after.customPresets, without.customPresets); assert.equal(after.configuration.presetId, presets[2]!.id);
  for (const [i, profile] of after.profiles.entries()) { assert.equal(profile.defaultPresetId, presets[2]!.id); assert.deepEqual([profile.contexts, profile.results], [without.profiles[i].contexts, without.profiles[i].results]); }
  // Another open tab still has it in memory. Its old round cannot fail or bring the history back.
  await play(twin.store, openSaved(rows[0]!.source)); assert.equal(twin.store.durable, true); await twin.store.close();
  assert.deepEqual((await reopened(factory)).data, after);
});
test('a save that fails or stops partway leaves the stored work as it was', async () => {
  const { store, factory } = await connected(work()), before = (await reopened(factory)).text;
  const prototype = IDBObjectStore.prototype as any, original = prototype.put;
  prototype.put = () => { throw new Error('Disk full'); };
  try { store.savePreset(storedForm(gSharp()), 'Lost'); store.removePreset(rows[0]!.source.id); await store.flush(); } finally { prototype.put = original; }
  assert.equal(store.durable, false); assert.match(store.message, /couldn’t be saved/); await store.close();
  assert.equal((await reopened(factory)).text, before);
});
test('a full list refuses another range, still plays the working one, and changes nothing', async () => {
  const data = work(), spare = 100 - data.customPresets.length;
  data.customPresets.push(...Array.from({ length: spare }, (_, i) => ({ ...structuredClone(rows[0]!.source), id: `custom-fill-${i}` })));
  const { store } = await connected(data), before = store.export();
  assert.equal(store.rangesFull, true); assert.throws(() => store.savePreset(storedForm(gSharp()), 'One more'), /100/);
  await play(store, openSaved(storedForm(gSharp()))); await play(store, openSaved(storedForm(fMajor())));
  store.update(value => { value.configuration.selfPaced = value.configuration.selfPaced; }); await store.flush();
  assert.equal(store.durable, true); assert.equal(store.export(), before); await store.close();
});
test('the last range comes back exactly for a guest, and reaches a class whole when it can be sent', async () => {
  const values = new Map<string, string>(); (globalThis as any).localStorage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); }, removeItem: (key: string) => { values.delete(key); } };
  try {
    const { store } = await connected();
    values.set('tunotes:instrument-ranges:v1', JSON.stringify(['trumpet-bb-starter']));
    for (const [source, version] of [[gSharp(), 2], [fMajor(), 1]] as const) {
      const working = openSaved(storedForm(source)); rememberRange(store, working, true);
      let back = restoredPreset(store, personalChoice(store)!);
      assert.equal(back.id, workingRange, 'not the student’s other custom range'); assert.equal(labels(back), labels(working)); assert.equal(back.collection!.version, version);
      const saved = openSaved(store.savePreset(storedForm(source), 'Mine')); rememberRange(store, saved, true);
      back = restoredPreset(store, personalChoice(store)!); assert.deepEqual([back.id, back.name, labels(back)], [saved.id, 'Mine', labels(saved)]);
      assert.deepEqual(personalRange(store, true)!.pool, working.pool.map(pitchLabel), 'a class gets the student’s own notes');
      if (version === 2) assert.equal(personalRange(store, false), undefined, 'games ask for another range');
      else assert.deepEqual(personalRange(store, false)!.pool, working.pool.map(pitchLabel));
      store.removePreset(saved.id); assert.equal(restoredPreset(store, personalChoice(store)!).id, workingRange);
    }
    rememberRange(store, openSaved(storedForm({ ...fMajor(), instrument: 'trumpet-bb' })), true);
    assert.equal(values.get('tunotes:instrument-ranges:v1'), JSON.stringify(['trumpet-bb-starter']), 'the instrument shortcut stays');
    store.tugRanges = false; const before = values.get(personalKey); rememberRange(store, openSaved(storedForm(gSharp())), true); assert.equal(values.get(personalKey), before, 'closed: a version 2 choice is not stored');
    await store.close();
  } finally { delete (globalThis as any).localStorage; }
});
test('unread rows keep their places around a save', async () => {
  const { store } = await connected(work()), before = exported(store).customPresets;
  store.savePreset(storedForm(gSharp()), 'After'); await store.flush();
  assert.deepEqual(plain(storedPresets(store.data)).slice(0, before.length), before); assert.ok(keySignature('C')); await store.close();
});
