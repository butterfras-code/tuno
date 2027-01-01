/** Edits still being written when the page closes belong to the board they came from. */
import 'fake-indexeddb/auto';
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory } from 'fake-indexeddb';
import { fresh, type Board } from '../src/board/model.ts';
import { openBoard } from '../src/board/storage.ts';

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});
const holding = (...cast: Board['cast']): Board => ({ ...fresh(), cast });
const names = (page: Awaited<ReturnType<typeof openBoard>>) => page.library.entries.map((e) => e.name);

test('closing the page during an autosave keeps one board with the last edit', async () => {
  const page = await openBoard();
  const id = page.library.entries[0]!.id;
  // Leave before the page hears that its save finished.
  const saving = page.save(id, holding('Percy'));
  page.recover!(id, holding('Ollie'));
  await saving;
  const next = await openBoard();
  assert.equal(next.recovered, false);
  assert.deepEqual(names(next), ['My board']);
  assert.deepEqual(next.saved.board.cast, ['Ollie']);
});

test('closing the page after another tab saved keeps both versions', async () => {
  const page = await openBoard();
  const other = await openBoard();
  const id = page.library.entries[0]!.id;
  await other.save(id, holding('Daisy'));
  // This save is refused, so its edit must not replace the other tab's.
  const refused = assert.rejects(page.save(id, holding('Percy')), /conflict/);
  page.recover!(id, holding('Ollie'));
  await refused;
  const next = await openBoard();
  assert.equal(next.recovered, true);
  assert.deepEqual(names(next), ['My board', 'Recovered · My board']);
  assert.deepEqual(next.saved.board.cast, ['Daisy']);
  assert.deepEqual((await next.read(next.library.entries[1]!.id)).board.cast, ['Ollie']);
});

test('closing the page during a delete does not bring the board back', async () => {
  const page = await openBoard();
  const first = page.library.entries[0]!;
  const spare = { id: crypto.randomUUID(), name: 'Period 2' };
  await page.change({ ...page.library, entries: [first, spare] }, new Map([[spare.id, holding('Daisy')]]));
  // Leave with unsaved edits, before the page hears that its delete finished.
  const deleting = page.change({ ...page.library, entries: [spare] }, new Map(), first.id);
  page.recover!(first.id, holding('Percy'));
  await deleting;
  for (let visit = 0; visit < 2; visit++) {
    const next = await openBoard();
    assert.equal(next.recovered, false);
    assert.deepEqual(names(next), ['Period 2']);
    assert.deepEqual(next.saved.board.cast, ['Daisy']);
  }
});

test('edits another tab held to a deleted board are dropped', async () => {
  const page = await openBoard();
  const first = page.library.entries[0]!;
  const spare = { id: crypto.randomUUID(), name: 'Period 2' };
  await page.change({ ...page.library, entries: [first, spare] }, new Map([[spare.id, holding('Daisy')]]));
  const other = await openBoard();
  await page.change({ ...page.library, entries: [spare] }, new Map(), first.id);
  await assert.rejects(other.save(first.id, holding('Percy')), /conflict/);
  other.recover!(first.id, holding('Percy'));
  const next = await openBoard();
  assert.equal(next.recovered, false);
  assert.deepEqual(names(next), ['Period 2']);
});

/** Every record in the database, by key. */
const keys = () => new Promise<string[]>((resolve) => {
  indexedDB.open('tuno.board').onsuccess = (e) => {
    const db = (e.target as IDBOpenDBRequest).result, all = db.transaction('boards').objectStore('boards').getAllKeys();
    all.onsuccess = () => { db.close(); resolve(all.result.map(String)); };
  };
});
const drafts = async () => (await keys()).filter((key) => key.startsWith('draft:')).length;

test('a copy kept with each edit goes when the edit is saved', async () => {
  const page = await openBoard();
  const id = page.library.entries[0]!.id;
  await page.recover!(id, holding('Percy'));
  await page.recover!(id, holding('Ollie'));
  assert.equal(await drafts(), 1);
  await page.save(id, holding('Ollie'));
  assert.equal(await drafts(), 0);
  const next = await openBoard();
  assert.equal(next.recovered, false);
  assert.deepEqual(names(next), ['My board']);
});

test('deleting a board deletes the edits another tab was keeping for it', async () => {
  const page = await openBoard();
  const first = page.library.entries[0]!;
  const spare = { id: crypto.randomUUID(), name: 'Period 2' };
  await page.change({ ...page.library, entries: [first, spare] }, new Map([[spare.id, holding('Daisy')]]));
  const other = await openBoard(), third = await openBoard();
  await other.recover!(first.id, holding('Percy'));
  await third.recover!(spare.id, holding('Ollie'));
  await page.change({ ...page.library, entries: [spare] }, new Map(), first.id);
  assert.equal(await drafts(), 1, 'only the edits to the board that stays');
});
