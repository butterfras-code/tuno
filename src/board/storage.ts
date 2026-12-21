import { validate, type Board } from './model.ts';

export async function openBoard() {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('tuno.board', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('boards');
    request.onsuccess = () => resolve(request.result);
    request.onerror = request.onblocked = () => reject(new Error('Storage unavailable'));
  });
  const saved = await new Promise<{ board: Board; time: number } | undefined>((resolve, reject) => {
    const request = db.transaction('boards').objectStore('boards').get('current');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  if (saved) validate(saved.board);
  return {
    saved,
    write(board: Board, failed: () => void) {
      try {
        const tx = db.transaction('boards', 'readwrite');
        tx.onabort = failed;
        tx.objectStore('boards').put({ board, time: Date.now() }, 'current');
        // Explicitly commit before the document can be detached on refresh.
        tx.commit();
      } catch {
        failed();
      }
    },
  };
}
