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
