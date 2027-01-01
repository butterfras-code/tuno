import { entry, checkLibrary, initialLibrary, type Library } from './library.ts';
import { fresh, restoreBoard, type Board } from './model.ts';

type Saved = { board: Board; time: number };
type Writes = Map<string, Board>;
export type Storage = {
  library: Library;
  saved: Saved;
  skipped?: string;
  temporary?: boolean;
  /** Keep unsaved edits beside the saved board. The next save takes them away again. */
  recover?: (id: string, board: Board) => Promise<void>;
  recovered?: boolean;
  damagedDraft?: boolean;
  read: (id: string) => Promise<Saved>;
  save: (id: string, board: Board) => Promise<void>;
  change: (next: Library, writes: Writes, remove?: string) => Promise<void>;
};
const record = (board: Board): Saved => ({ board, time: Date.now() });
function checked(saved: Saved) {
  if (!saved || !Number.isFinite(saved.time)) throw Error('Missing board');
  restoreBoard(saved.board);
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
  let library: Library,
    recovered = false,
    damagedDraft = false;
  // The final edit may arrive just before the document is detached. Fold
  // pending snapshots into the catalog in this same startup transaction.
  // A stale revision becomes a separate copy, never a destructive overwrite.
  const drafted = IDBKeyRange.bound('draft:', 'draft;');
  function drafts() {
    const cursor = table.openCursor(drafted);
    cursor.onsuccess = () => {
      const c = cursor.result;
      if (!c) return;
      const v = c.value;
      try {
        checked(v);
      } catch {
        // Leave unknown or newer draft formats untouched for recovery.
        damagedDraft = true;
        c.continue();
        return;
      }
      const original = library.entries.find((i) => i.id === v.id);
      // A board leaves the catalog only when a teacher deletes it. Edits another tab still held must not bring it back.
      if (!original) {
        c.delete();
        c.continue();
        return;
      }
      const own = library.revision === v.revision || v.unconfirmed?.includes(library.revision);
      if (own) {
        table.put(v, original.id);
      } else {
        const copy = entry('Recovered · ' + original.name, library.entries);
        library.entries.push(copy);
        table.put(v, copy.id);
        recovered = true;
      }
      library.revision = crypto.randomUUID();
      table.put(library, 'library');
      c.delete();
      c.continue();
    };
  }
  catalog.onsuccess = () => {
    if (catalog.result !== undefined) {
      try {
        library = checkLibrary(catalog.result);
      } catch {
        tx.abort();
        return;
      }
      drafts();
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
  const draftKey = 'draft:' + crypto.randomUUID();
  // The page can close after a save reaches the database but before it hears back.
  // Name those saves in the draft, so this tab's own work is not taken for another tab's.
  const unconfirmed = new Set<string>();
  function recover(id: string, board: Board) {
    const t = transaction();
    t.objectStore('boards').put({ ...record(board), id, revision, unconfirmed: [...unconfirmed] }, draftKey);
    t.commit();
    return done(t);
  }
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
  // A single optimistic writer per library. Serialize the revision check and
  // writes inside the same transaction, including ordinary content autosaves.
  function save(id: string, board: Board) {
    return change(undefined, new Map([[id, board]]));
  }
  async function change(next: Library | undefined, writes: Writes, remove?: string) {
    const t = transaction(),
      store = t.objectStore('boards');
    const r = store.get('library'),
      token = crypto.randomUUID();
    let reason: unknown;
    unconfirmed.add(token);
    r.onsuccess = () => {
      if (r.result?.revision !== revision) {
        reason = new Error('conflict');
        t.abort();
        return;
      }
      try {
        for (const [id, board] of writes) store.put(record(board), id);
        if (remove) {
          store.delete(remove);
          // Edits another tab was still holding to this board go with it.
          store.openCursor(drafted).onsuccess = (e) => {
            const c = (e.target as IDBRequest<IDBCursorWithValue | null>).result;
            if (c?.value?.id === remove) c.delete();
            c?.continue();
          };
        }
        store.delete(draftKey);
        store.put({ ...(next ?? r.result), revision: token }, 'library');
      } catch (error) {
        reason = error;
        t.abort();
      }
    };
    try {
      await done(t);
    } catch (error) {
      throw reason ?? error;
    } finally {
      unconfirmed.delete(token);
    }
    revision = token;
  }
  // A malformed active record should not make healthy classes unreachable.
  // Retain the unreadable record and never overwrite it with a blank board.
  for (const item of index.entries) {
    const saved = await read(item.id).catch(() => undefined);
    if (!saved) continue;
    const skipped = item !== index.entries[0] ? index.entries[0]!.name : undefined;
    if (skipped) index.entries = [item, ...index.entries.filter((e) => e !== item)];
    return { library: index, saved, save, read, change, skipped, recover, recovered, damagedDraft };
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
    temporary: true,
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
