import { strToU8, zipSync } from 'fflate';
import { paint, png } from './frame.js';

// A separate record per comment avoids rewriting every picture on each edit.
// Blob snapshots can be shared by IndexedDB without base64 in localStorage.
export async function openNotebook(project) {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('studio.feedback.' + project, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('notes', { keyPath: 'id' });
    request.onerror = request.onblocked = reject;
    request.onsuccess = () => resolve(request.result);
  });
  db.onversionchange = () => db.close();
  function run(mode, action) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction('notes', mode);
      const request = action(tx.objectStore('notes'));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
  }
  // Some private WebKit sessions allow IndexedDB, but refuse Blob records.
  // Retain the native Blob path elsewhere and keep existing notebooks readable.
  let storeBytes = false;
  const buffers = new WeakMap();
  async function persist(note) {
    if (!hasContent(note)) return run('readwrite', store => store.delete(note.id));
    if (!storeBytes || !note.image) {
      try {
        return await run('readwrite', store => store.put(note));
      } catch (error) {
        if (!note.image || !['UnknownError', 'DataCloneError'].includes(error?.name)) throw error;
        storeBytes = true;
      }
    }
    if (!buffers.has(note.image)) buffers.set(note.image, await note.image.arrayBuffer());
    return run('readwrite', store => store.put({ ...note, image: buffers.get(note.image) }));
  }
  // Finish an older conversion before applying a later edit or deletion.
  let pending = Promise.resolve();
  return {
    async read() {
      await pending;
      const notes = await run('readonly', store => store.getAll());
      for (const note of notes) {
        if (note.image instanceof ArrayBuffer) note.image = new Blob([note.image], { type: 'image/png' });
      }
      return notes.sort((a,b) => a.created.localeCompare(b.created));
    },
    write(note) {
      const entry = { ...note, marks: [...note.marks] };
      const saved = pending.then(() => persist(entry));
      pending = saved.catch(() => {});
      return saved;
    },
    close: () => pending.then(() => db.close()),
  };
}

export const hasContent = note => !!(note.text.trim() || note.marks.length);

// Rebuilding a prototype can change the drawing without changing its label.
// Never attach fresh feedback to a stale snapshot.
export async function sameView(note, capture) {
  if (!note?.image || note.image.size !== capture.image?.size ||
      JSON.stringify(note.view) !== JSON.stringify(capture.view) ||
      JSON.stringify(note.viewport) !== JSON.stringify(capture.viewport)) return false;
  const [before, after] = await Promise.all([note.image.arrayBuffer(), capture.image.arrayBuffer()]);
  const pixels = new Uint8Array(after);
  return new Uint8Array(before).every((value, i) => value === pixels[i]);
}

const filename = index => String(index + 1).padStart(3, '0') + '.png';
const percent = n => Math.round(100 * n) + '%';
function describe({ tool, points }) {
  const position = p => p.map(percent).join(', ');
  if (points.length === 1) return 'Circle at ' + position(points[0]);
  if (tool === 'arrow') return 'Arrow from ' + position(points[0]) + ' to ' + position(points.at(-1));
  const range = i => {
    const values = points.map(p => p[i]);
    return percent(Math.min(...values)) + '–' + percent(Math.max(...values));
  };
  return 'Drawing at ' + range(0) + ', ' + range(1);
}

export function transcript(project, notes, files = false) {
  return project + ' feedback\n\n' + notes.map(({ view, text, marks, image }, index) => [
    [index + 1 + '. ' + view.page, view.title, view.detail].filter(Boolean).join(' · '),
    text.trim(), ...marks.map(describe), files && image && filename(index),
  ].filter(Boolean).join('\n')).join('\n\n');
}

async function markedImage({ image, marks }) {
  if (!marks.length) return image;
  const bitmap = await createImageBitmap(image);
  const canvas = document.createElement('canvas');
  paint(canvas, bitmap, marks);
  bitmap.close();
  return png(canvas);
}

export async function archive(project, notes) {
  const files = { 'notes.txt': strToU8(transcript(project, notes, true)) };
  const entries = [];
  for (const [index, note] of notes.entries()) {
    const { image, ...metadata } = note;
    const file = image ? filename(index) : null;
    if (file) files[file] = new Uint8Array(await (await markedImage(note)).arrayBuffer());
    entries.push({ ...metadata, image: file });
  }
  const report = { project, coordinates: 'Fractions of image width and height from top left', notes: entries };
  files['feedback.json'] = strToU8(JSON.stringify(report, null, 2));
  return new Blob([zipSync(files, { level: 0 })], { type: 'application/zip' });
}
