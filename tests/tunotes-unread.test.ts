/** Saved work that this version cannot read stays out of the app and out of harm. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { IDBFactory } from 'fake-indexeddb';
import { Practice } from '../src/apps/tunotes/engine/practice.ts';
import { presets } from '../src/apps/tunotes/domain/presets.ts';
import { DATABASE_NAME, openRepository } from '../src/apps/tunotes/persistence/database.ts';
import { connectNotesStore } from '../src/apps/tunotes/persistence/session.ts';
import { NotesStore, STORAGE_KEY, emptySnapshot, parseBackup, serialize, validateSnapshot, type Snapshot } from '../src/apps/tunotes/persistence/store.ts';
import { freeId, unreadMessage, unreadNotice, unreadPreset } from '../src/apps/tunotes/persistence/unread.ts';
import { canonical } from '../src/shared/canonical.ts';
import { personalChoice } from '../src/apps/tunotes/persistence/class-range.ts';

type Json = Record<string, any>;
const fixtureText = readFileSync(new URL('./fixtures/musical-model/saved-work-v7.json', import.meta.url), 'utf8');
const current = (): Json => JSON.parse(fixtureText);
/** A range, a result and history that a later version could write. Each is in the middle of its list, not at the end. */
const newerRange = { id: 'custom-newer', name: 'F double sharp study', clef: 'treble', range: ['F##4', 'C5'], futureRule: { scale: 'melodic-minor' } };
function fromNewer() {
  const data = current(), profile = data.profiles[0];
  data.customPresets.splice(2, 0, newerRange);
  profile.results.splice(1, 0, { ...profile.results[0], at: profile.results[0].at + 1, scale: 'melodic-minor' });
  profile.contexts.splice(1, 0, { ...profile.contexts[0], fingerprint: profile.contexts[0].fingerprint.replace('F4', 'F𝄪4'), updated: profile.contexts[0].updated });
  profile.defaultPresetId = 'custom-newer'; data.configuration.presetId = 'custom-newer';
  return data;
}
const rowsOf = (data: Json) => ({ range: data.customPresets.find((p: Json) => p.id === 'custom-newer'), result: data.profiles[0].results.find((r: Json) => 'scale' in r), context: data.profiles[0].contexts.find((c: Json) => c.fingerprint.includes('𝄪')) });
const memory = (raw?: string) => {
  const values = new Map<string, string>(raw === undefined ? [] : [[STORAGE_KEY, raw]]);
  return { values, getItem: (key: string) => values.get(key) ?? null, setItem(key: string, value: string) { values.set(key, value); }, removeItem(key: string) { values.delete(key); } };
};
async function connected(data?: Json, factory = new IDBFactory()) {
  const storage = memory(data && JSON.stringify(data));
  const session = await connectNotesStore(storage, undefined, factory);
  return { store: session.store, storage, factory };
}
/** The records as stored, without this app's reader. */
async function rawDatabase(factory: IDBFactory): Promise<{ state: Json; profiles: Json[] }> {
  const wait = <T>(r: IDBRequest<T>) => new Promise<T>((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
  const db = await wait(factory.open(DATABASE_NAME)), tx = db.transaction(['meta', 'profiles']);
  assert.equal(db.version, 1);
  const [state, profiles] = await Promise.all([wait(tx.objectStore('meta').get('state')), wait(tx.objectStore('profiles').getAll())]);
  db.close(); return { state, profiles };
}
const hasKey = (value: unknown, key: string): boolean => !!value && typeof value === 'object' && (key in value || Object.values(value).some(v => hasKey(v, key)));
function play(store: NotesStore, id = 'seat-1', count = 3) {
  const preset = presets[0]!, round = new Practice(preset, true); store.beginRound(round, id);
  for (let i = 0; i < count; i++) { round.answer(round.token, round.pitch); store.observe(id, preset, round.last!, false, undefined, round); round.advance(round.token, true); }
  round.finish(); store.record(id, round);
}

test('saved work from today opens with nothing set aside and saves the same bytes', async () => {
  const opened = parseBackup(fixtureText), text = serialize(opened);
  assert.deepEqual(canonical(JSON.parse(text)), canonical(current()));
  assert.ok(!hasKey(opened, 'unread'));
  assert.equal(serialize(parseBackup(text)), text);
  const { store, factory } = await connected(current());
  try {
    assert.equal(store.durable, true); assert.equal(store.export(), text);
    const { state, profiles } = await rawDatabase(factory);
    assert.equal(JSON.stringify(canonical(state.customPresets)), JSON.stringify(canonical(current().customPresets))); assert.deepEqual(profiles.find(row => row.value.id === 'seat-1')!.value.contexts, opened.profiles[0]!.contexts);
  } finally { await store.close(); }
});

test('one unreadable range, result and history entry leave every other piece of work in use', () => {
  const opened = parseBackup(JSON.stringify(fromNewer())), plain = parseBackup(fixtureText);
  assert.deepEqual(opened.customPresets, plain.customPresets);
  assert.deepEqual(opened.profiles[0]!.results, plain.profiles[0]!.results); assert.deepEqual(opened.profiles[0]!.contexts, plain.profiles[0]!.contexts);
  assert.deepEqual(opened.profiles[1], plain.profiles[1]);
  assert.equal(opened.configuration.presetId, 'custom-newer'); assert.equal(opened.profiles[0]!.defaultPresetId, 'custom-newer');
  assert.equal(unreadMessage(unreadPreset(opened, 'custom-newer')!, 'tuNotes'), '“F double sharp study” needs a newer version of tuNotes.');
  assert.deepEqual(JSON.parse(serialize(opened)).customPresets, fromNewer().customPresets, 'ranges keep their order');
});

test('set-aside work is deeply equal after play, save, reload, export and import', async () => {
  const first = await connected(fromNewer()), expected = rowsOf(fromNewer());
  const { store, factory } = first;
  assert.equal(store.durable, true); assert.equal(store.message, '');
  play(store);
  store.update(data => { data.profiles[0]!.name = 'Renamed'; data.customPresets[0] = { ...data.customPresets[0]!, name: 'Edited' }; data.configuration.selfPaced = true; });
  await store.flush(); assert.equal(store.durable, true); assert.equal(store.message, '');
  const { state, profiles } = await rawDatabase(factory), row = profiles.find(value => value.value.id === 'seat-1')!;
  assert.deepEqual(rowsOf({ customPresets: state.customPresets, profiles: [row.value] }), expected);
  assert.ok(!hasKey([state, profiles], 'unread'), 'the in-memory name is never saved');
  assert.equal(row.resultIds.length, row.value.results.length); assert.equal(new Set(row.resultIds).size, row.resultIds.length);
  assert.equal(row.value.results.length, 4); assert.equal(row.value.defaultPresetId, 'custom-newer'); assert.equal(state.configuration.presetId, 'custom-newer');
  await store.close();

  const again = await connected(undefined, factory);
  assert.equal(again.store.data.profiles[0]!.name, 'Renamed'); assert.equal(again.store.data.profiles[0]!.results.length, 3);
  const backup = again.store.export(); assert.ok(!hasKey(JSON.parse(backup), 'unread'));
  assert.equal(JSON.parse(backup).schemaVersion, 7); assert.deepEqual(rowsOf(JSON.parse(backup)), expected);
  await again.store.close();

  const other = await connected();
  await other.store.replace(parseBackup(backup)); assert.equal(other.store.durable, true);
  assert.equal(other.store.export(), backup); await other.store.close();
});

test('a result keeps its saved ID when a set-aside result sits before it', async () => {
  const { store, factory } = await connected(fromNewer());
  const ids = async () => { const row = (await rawDatabase(factory)).profiles.find(value => value.value.id === 'seat-1')!; return new Map(row.value.results.map((result: Json, i: number) => [JSON.stringify(result), row.resultIds[i]])); };
  try {
    const before = await ids(); play(store); await store.flush(); const after = await ids();
    assert.equal(before.size, 3); assert.equal(after.size, 4);
    for (const [result, id] of before) assert.equal(after.get(result), id);
  } finally { await store.close(); }
});

test('two tabs save beside set-aside work, and a tab that cannot see it cannot replace it', async () => {
  const a = await connected(fromNewer()), b = await connected(undefined, a.factory);
  try {
    play(a.store); play(b.store, 'seat-2'); a.store.update(data => { data.customPresets[0] = { ...data.customPresets[0]!, name: 'From tab A' }; }); b.store.update(data => { data.customPresets[1] = { ...data.customPresets[1]!, name: 'From tab B' }; });
    await Promise.all([a.store.flush(), b.store.flush()]);
    const repository = await openRepository(a.factory, emptySnapshot), saved = await repository.read();
    // A stale tab may still hold its own range with the same ID.
    const { ignored } = await repository.commit([{ id: 'stale', generation: saved.generation, mutation: { kind: 'presets', before: [], after: [{ ...saved.data.customPresets[0]!, id: 'custom-newer' }] } }]);
    assert.equal(ignored, true); repository.close();
    const { state, profiles } = await rawDatabase(a.factory);
    assert.deepEqual(state.customPresets.map((p: Json) => p.name).slice(0, 3), ['From tab A', 'From tab B', 'F double sharp study']);
    assert.deepEqual(rowsOf({ customPresets: state.customPresets, profiles: [profiles.find(row => row.value.id === 'seat-1')!.value] }), rowsOf(fromNewer()));
  } finally { await a.store.close(); await b.store.close(); }
});

test('the earlier single-record storage keeps set-aside work too', () => {
  const storage = memory(JSON.stringify(fromNewer())), store = new NotesStore(storage);
  assert.equal(store.durable, true);
  store.update(data => { data.profiles[0]!.name = 'Renamed'; }); store.flush();
  assert.deepEqual(rowsOf(JSON.parse(storage.values.get(STORAGE_KEY)!)), rowsOf(fromNewer()));
  assert.ok(!hasKey(JSON.parse(storage.values.get(STORAGE_KEY)!), 'unread'));
});

test('practice from a shared link saves nothing to the chosen range and keeps set-aside work', async () => {
  const { store, factory } = await connected(fromNewer());
  store.beginSharedSession(); store.update(data => { data.configuration.presetId = presets[3]!.id; }); play(store);
  await store.close(); const { state } = await rawDatabase(factory);
  assert.equal(state.configuration.presetId, 'custom-newer'); assert.deepEqual(state.customPresets[2], newerRange);
});

test('a reused range ID moves aside instead of replacing a set-aside range', () => {
  const data = current(); data.customPresets.push({ ...newerRange, id: 'custom-current' }, { ...newerRange, id: 'custom-current-local' });
  const opened = parseBackup(JSON.stringify(data));
  assert.equal(freeId(opened, 'custom-current'), 'custom-current-local-local'); assert.equal(freeId(opened, 'custom-warmup'), 'custom-warmup');
});

test('a repeated or built-in ID never hides the range that can be read', () => {
  const data = current(), built = { ...data.customPresets[0], id: presets[4]!.id, name: 'Copy' }, repeat = { ...data.customPresets[0], name: 'Repeat' };
  data.customPresets.push(built, repeat);
  const opened = parseBackup(JSON.stringify(data));
  assert.equal(opened.customPresets.length, 5); assert.equal(opened.customPresets[0]!.name, 'Warmup in F');
  assert.equal(unreadPreset(opened, presets[4]!.id), undefined); assert.equal(unreadPreset(opened, 'custom-warmup'), undefined);
  assert.deepEqual(JSON.parse(serialize(opened)).customPresets, data.customPresets);
});

test('damaged work and newer work get different messages', () => {
  const data = current();
  data.customPresets.push({ ...data.customPresets[0], id: 'custom-broken', name: 'Broken', range: ['Q4', 'C5'] }, 7, { ...newerRange, id: 'custom-later-editor', name: 'Later editor', futureRule: undefined, range: ['C4', 'C5'], content: 'all', key: data.customPresets[0].key, accidentals: 'key-only', editorVersion: 3 });
  const opened = parseBackup(JSON.stringify(data));
  assert.deepEqual(opened.unread!.map(entry => unreadMessage(entry, 'tuNotes')), ['“Broken” can’t be opened.', 'A saved range can’t be opened.', '“Later editor” needs a newer version of tuNotes.']);
  assert.equal(unreadNotice(parseBackup(fixtureText), 'tuNotes'), '');
  assert.equal(unreadNotice(parseBackup(JSON.stringify(fromNewer())), 'tuNotes'), '“F double sharp study” needs a newer version of tuNotes. 2 practice records can’t be opened here. Nothing was removed. Backups include it.');
});

test('full lists keep set-aside work, and a full range list says so before it saves', async () => {
  const data = current(), profile = data.profiles[0], result = profile.results[0];
  profile.results = Array.from({ length: 100 }, (_, i) => ({ ...result, at: result.at + i, ...(i % 2 ? {} : { scale: 'dorian' }) }));
  data.customPresets.push(...Array.from({ length: 95 }, (_, i) => ({ ...newerRange, id: `custom-newer-${i}` })));
  const { store, factory } = await connected(data);
  try {
    assert.equal(store.data.profiles[0]!.results.length, 50);
    for (let i = 0; i < 60; i++) play(store, 'seat-1', 1);
    assert.throws(() => store.update(next => { next.customPresets.push({ ...next.customPresets[0]!, id: 'custom-extra' }); }), /oversized/);
    await store.flush(); assert.equal(store.durable, true, store.message);
    const row = (await rawDatabase(factory)).profiles.find(value => value.value.id === 'seat-1')!;
    assert.deepEqual(row.value.results.filter((r: Json) => 'scale' in r), profile.results.filter((r: Json) => 'scale' in r));
    assert.equal(row.value.results.length, 150); assert.equal(row.resultIds.length, 150);
    await store.refresh(); assert.equal(store.durable, true); assert.equal(store.data.profiles[0]!.results.length, 100);
    assert.equal(parseBackup(store.export()).profiles[0]!.results.length, 100);
  } finally { await store.close(); }
});

test('a whole file from a newer version, an unknown profile field and a smuggled in-memory field are still refused', () => {
  assert.throws(() => parseBackup(JSON.stringify({ ...current(), schemaVersion: 8 })), /This backup needs a newer version of/);
  assert.throws(() => parseBackup(JSON.stringify({ ...current(), extra: 1 })), /unsupported fields/);
  const profile = current(); profile.profiles[0].streak = 1; assert.throws(() => parseBackup(JSON.stringify(profile)), /unsupported fields/);
  assert.throws(() => parseBackup(JSON.stringify({ ...current(), unread: [] })), /unsupported fields/);
  const nested = current(); nested.profiles[0].unread = { results: [], contexts: [] }; assert.throws(() => parseBackup(JSON.stringify(nested)), /unsupported fields/);
  const older = { ...current(), schemaVersion: 6, unread: [] }; assert.throws(() => parseBackup(JSON.stringify(older)), /unsupported fields/);
  // An older file is rewritten in today's format, so it must be fully understood first.
  const broken = { appId: 'tunotes', schemaVersion: 6, profiles: [], customPresets: [newerRange], configuration: emptySnapshot().configuration };
  assert.throws(() => parseBackup(JSON.stringify(broken)));
});

test('the app itself still cannot save an invalid range', () => {
  const bad = parseBackup(fixtureText); (bad.customPresets[0] as unknown as Json).range = ['F##4', 'C5'];
  assert.throws(() => validateSnapshot(bad)); const store = new NotesStore(); assert.throws(() => store.update(data => { data.customPresets.push(newerRange as unknown as Snapshot['customPresets'][number]); }));
});

test('deleting a profile removes its set-aside history, and only its own', async () => {
  const { store, factory } = await connected(fromNewer());
  store.update(data => { data.profiles.splice(1, 1); }); await store.flush();
  assert.deepEqual(rowsOf({ customPresets: (await rawDatabase(factory)).state.customPresets, profiles: (await rawDatabase(factory)).profiles.map(row => row.value) }), rowsOf(fromNewer()));
  store.update(data => { data.profiles.splice(0, 1); data.configuration.profileId = null; }); await store.flush(); await store.close();
  const { state, profiles } = await rawDatabase(factory);
  assert.deepEqual(profiles, []); assert.deepEqual(state.customPresets[2], newerRange);
});

test('a set-aside choice is not passed over for another saved range', () => {
  const storage = memory(); storage.setItem('tunotes:yard-guard-settings', JSON.stringify({ presetId: presets[5]!.id }));
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  try {
    const data = fromNewer(); data.configuration.remember = false; data.configuration.profileId = null;
    const store = new NotesStore(memory(JSON.stringify(data)));
    assert.equal(personalChoice(store), undefined);
    store.update(next => { next.configuration.presetId = 'custom-warmup'; });
    assert.equal(personalChoice(store)!.localId, 'custom-warmup');
  } finally { if (before) Object.defineProperty(globalThis, 'localStorage', before); else delete (globalThis as Json).localStorage; }
});

test('history for a set-aside range stays readable when only the range is newer', () => {
  const data = current(), profile = data.profiles[0], source = data.customPresets.find((p: Json) => p.id === 'custom-warmup');
  source.futureRule = { scale: 'dorian' };
  const opened = parseBackup(JSON.stringify(data));
  assert.equal(opened.customPresets.length, 4); assert.equal(opened.profiles[0]!.unread, undefined);
  assert.equal(opened.profiles[0]!.contexts.length, profile.contexts.length); assert.equal(opened.profiles[0]!.defaultPresetId, 'custom-warmup');
});

const twin = { ...newerRange, id: 'custom-warmup', name: 'Newer warmup' };
/** Both rows, in stored order, without this app's reader. */
const twins = (rows: Json[]) => rows.filter(row => row.id === 'custom-warmup');
for (const [order, at] of [['before', 0], ['after', 3]] as const) test(`editing a range keeps a set-aside range with the same ID stored ${order} it`, async () => {
  const data = current(); data.customPresets.splice(at, 0, twin);
  const original = twins(data.customPresets).find(row => row !== twin)!, count = data.customPresets.length;
  const expected = (name: string) => order === 'before' ? [twin, { ...original, name }] : [{ ...original, name }, twin];
  const rename = (store: NotesStore, name: string) => store.update(next => { const i = next.customPresets.findIndex(p => p.id === 'custom-warmup'); next.customPresets[i] = { ...next.customPresets[i]!, name }; });
  const a = await connected(data), b = await connected(undefined, a.factory);
  const same = async (name: string, label: string) => {
    const { state } = await rawDatabase(a.factory);
    assert.deepEqual(canonical(JSON.parse(JSON.stringify(twins(state.customPresets)))), canonical(expected(name)), label); assert.equal(state.customPresets.length, count, label);
  };
  rename(a.store, 'Edited'); await a.store.flush(); assert.equal(a.store.message, ''); await same('Edited', 'save');
  // A second tab, opened before the edit, saves its own edit and its own practice.
  rename(b.store, 'Edited in tab B'); play(b.store); play(a.store); await Promise.all([a.store.flush(), b.store.flush()]); await same('Edited in tab B', 'two tabs');
  assert.equal(b.store.message, ''); await a.store.close(); await b.store.close();

  const again = await connected(undefined, a.factory);
  assert.equal(again.store.data.customPresets.find(p => p.id === 'custom-warmup')!.name, 'Edited in tab B'); assert.deepEqual(again.store.data.unread!.map(entry => entry.raw), [twin]);
  rename(again.store, 'After reload'); await again.store.flush(); await same('After reload', 'reload');
  const backup = again.store.export(); await again.store.close();
  assert.deepEqual(canonical(twins(JSON.parse(backup).customPresets)), canonical(expected('After reload')));

  const other = await connected(); await other.store.replace(parseBackup(backup)); rename(other.store, 'After import'); await other.store.close();
  assert.deepEqual(canonical(JSON.parse(JSON.stringify(twins((await rawDatabase(other.factory)).state.customPresets)))), canonical(expected('After import')));

  const single = memory(JSON.stringify(data)), earlier = new NotesStore(single); rename(earlier, 'Edited'); earlier.flush();
  assert.deepEqual(canonical(twins(JSON.parse(single.values.get(STORAGE_KEY)!).customPresets)), canonical(expected('Edited')), 'the earlier single-record storage');
});

test('practice stays in the history entry that was in use when a repeated entry is set aside', async () => {
  const data = current(), profile = data.profiles[0], fingerprintOf = (c: Json) => c.fingerprint;
  // Two readable entries for one range. The first is in use. Practice makes it the most recent.
  { const seed = await connected(); seed.store.update(next => { next.profiles.push({ id: 'seat-1', name: 'Seat 1', results: [], contexts: [], defaultPresetId: next.configuration.presetId }); }); play(seed.store, 'seat-1', 1); await seed.store.flush();
    const [entry] = JSON.parse(seed.store.export()).profiles[0].contexts; await seed.store.close();
    profile.contexts = [{ ...entry, updated: 1 }, { ...entry, updated: 2, notes: { ...entry.notes, ...Object.fromEntries(Object.entries(entry.notes as Json).map(([k, v]) => [k, [...v, ...v]])) } }]; }
  const repeat = structuredClone(profile.contexts[1]), { store, factory } = await connected(data);
  play(store, 'seat-1', 5); await store.close();
  const again = await connected(undefined, factory);
  try {
    const seat = again.store.data.profiles[0]!;
    assert.deepEqual(seat.unread!.contexts.map(entry => entry.raw), [repeat], 'the repeated entry is still the one set aside');
    assert.equal(seat.contexts.length, 1); assert.equal(fingerprintOf(seat.contexts[0]!), repeat.fingerprint); assert.equal(Object.values(seat.contexts[0]!.notes).flat().length, 6);
  } finally { await again.store.close(); }
});
