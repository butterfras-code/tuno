import { checkLibrary, initialLibrary, type Library } from './library.ts';
import { fresh, validate, type Board } from './model.ts';

type Saved = { board: Board; time: number };
type Writes = Map<string, Board>;
export type Storage = {
  library: Library;
  saved: Saved;
  skipped?: string;
  read: (id: string) => Promise<Saved>;
  save: (id: string, board: Board) => Promise<void>;
  change: (next: Library, writes: Writes, remove?: string) => Promise<void>;
};
const record = (board: Board): Saved => ({ board, time: Date.now() });
function checked(saved: Saved) {
  if (!saved || !Number.isFinite(saved.time)) throw Error('Missing board');
  validate(saved.board);
  return saved;
}
function done(tx: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? Error('Storage unavailable'));
  });
}
export async function openBoard(): Promise<Storage> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('tuno.board', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('boards');
    request.onsuccess = () => resolve(request.result);
    request.onerror = request.onblocked = () => reject(new Error('Storage unavailable'));
  });
  db.onversionchange = () => db.close();
  function transaction() {
    return db.transaction('boards', 'readwrite');
  }
  // The catalog is ordered by last use. Move the old record and write its
  // index atomically. On abort even the original 'current' key is intact.
  const tx = transaction(),
    table = tx.objectStore('boards');
  const catalog = table.get('library');
  let library: Library;
  catalog.onsuccess = () => {
    if (catalog.result !== undefined) {
      library = catalog.result;
      return;
    }
    const legacy = table.get('current');
    legacy.onsuccess = () => {
      try {
        const saved = legacy.result === undefined ? record(fresh()) : checked(legacy.result);
        library = initialLibrary();
        table.put(saved, library.entries[0]!.id);
        table.put(library, 'library');
        table.delete('current');
      } catch {
        tx.abort();
      }
    };
  };
  await done(tx);
  const index = checkLibrary(library!);
  let revision = index.revision;
  function read(id: string) {
    return new Promise<Saved>((resolve, reject) => {
      const r = db.transaction('boards').objectStore('boards').get(id);
      r.onerror = () => reject(r.error);
      r.onsuccess = () => {
        try {
          resolve(checked(r.result));
        } catch (e) {
          reject(e);
        }
      };
    });
  }
  async function save(id: string, board: Board) {
    const t = transaction();
    t.objectStore('boards').put(record(board), id);
    const complete = done(t);
    t.commit();
    return complete;
  }
  async function change(next: Library, writes: Writes, remove?: string) {
    const t = transaction(),
      store = t.objectStore('boards');
    const r = store.get('library');
    next.revision = crypto.randomUUID();
    r.onsuccess = () => {
      if (r.result?.revision !== revision) {
        t.abort();
        return;
      }
      try {
        for (const [id, board] of writes) store.put(record(board), id);
        if (remove) store.delete(remove);
        store.put(next, 'library');
      } catch {
        t.abort();
      }
    };
    await done(t);
    revision = next.revision;
  }
  // A malformed active record should not make healthy classes unreachable.
  // Retain the unreadable record and never overwrite it with a blank board.
  for (const item of index.entries) {
    const saved = await read(item.id).catch(() => undefined);
    if (!saved) continue;
    const skipped = item !== index.entries[0] ? index.entries[0]!.name : undefined;
    if (skipped) index.entries = [item, ...index.entries.filter((e) => e !== item)];
    return { library: index, saved, save, read, change, skipped };
  }
  db.close();
  throw Error('No readable board');
}
// Keep the same workflow available for this tab when storage is blocked.
// Never write a temporary library over an unreadable one.
export function temporary(): Storage {
  const library = initialLibrary(),
    saved = record(fresh());
  const boards = new Map([[library.entries[0]!.id, saved]]);
  async function save(id: string, board: Board) {
    boards.set(id, record(structuredClone(board)));
  }
  return {
    library,
    saved,
    save,
    read: async (id) => structuredClone(checked(boards.get(id)!)),
    change: async (_, writes, remove) => {
      for (const [id, b] of writes) await save(id, b);
      if (remove) boards.delete(remove);
    },
  };
}
