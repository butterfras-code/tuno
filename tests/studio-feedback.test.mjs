import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import { strFromU8, unzipSync } from 'fflate';
import { point } from '../studio/feedback/frame.js';
import { archive, openNotebook, sameView, transcript } from '../studio/feedback/notebook.js';

function example(id) {
  return {
    id, created: '2026-12-29T18:00:0' + id + 'Z', text: 'Move the slider.', marks: [],
    view: { page: 'Settings', title: 'Layout A vs B', detail: 'A on left', state: { left: 'open', right: 'closed' } },
    viewport: { width: 390, height: 844 }, image: new Blob(['frame']),
  };
}

test('marks stay attached to the captured picture across scaling, scrolling and out-of-bounds drags', () => {
  assert.deepEqual(point({ clientX: 170, clientY: 95 }, { left: 20, top: 70, width: 200, height: 100 }), [.75, .25]);
  assert.deepEqual(point({ clientX: 300, clientY: 10 }, { left: 0, top: -40, width: 400, height: 200 }), [.75, .25]);
  assert.deepEqual(point({ clientX: -1, clientY: 500 }, { left: 0, top: 0, width: 400, height: 200 }), [0, 1]);
});

test('two comments on one comparison survive a reload, edits and deletion without affecting another project', async () => {
  const first = example('1');
  const second = { ...example('2'), text: '', marks: [{ tool: 'pen', points: [[.75, .25]] }] };
  const editing = await openNotebook('review');
  await editing.write(second);
  await editing.write(first);
  editing.close();
  const saved = await openNotebook('review');
  const other = await openNotebook('unrelated');
  assert.deepEqual(await other.read(), []);
  const [a, b] = await saved.read();
  assert.equal(a.text, first.text);
  assert.deepEqual(b.marks, second.marks);
  assert.equal(await a.image.text(), 'frame');
  await saved.write({ ...a, text: '  ' });
  assert.deepEqual((await saved.read()).map(note => note.id), [second.id]);
  saved.close();
  other.close();
});

test('different poses, pixels and viewport sizes never reopen an old note as the current one', async () => {
  const note = example('1');
  assert.ok(await sameView(note, example('2')));
  assert.ok(!await sameView(note, { ...note, view: { ...note.view, state: { left: 'closed', right: 'open' } } }));
  assert.ok(!await sameView(note, { ...note, image: new Blob(['other']) }));
  assert.ok(!await sameView(note, { ...note, viewport: { width: 600, height: 800 } }));
});

test('a browser that refuses Blob writes can reopen old and new marks without reviving deleted notes', async t => {
  const db = await openNotebook('byte-fallback');
  const first = example('1');
  await db.write(first);
  const put = IDBObjectStore.prototype.put;
  t.mock.method(IDBObjectStore.prototype, 'put', function (entry) {
    if (entry.image instanceof Blob) throw new DOMException('Cannot store Blob', 'UnknownError');
    return put.call(this, entry);
  });
  const second = example('2');
  const third = example('3');
  const writes = [db.write(second), db.write(third)];
  second.marks.push({ tool: 'arrow', points: [[0, 0], [.8, .9]] });
  writes.push(db.write(second), db.write({ ...third, text: '' }));
  await Promise.all(writes);
  await db.close();
  const reopened = await openNotebook('byte-fallback');
  const notes = await reopened.read();
  assert.deepEqual(notes.map(note => note.id), ['1', '2']);
  assert.ok(await sameView(notes[0], first));
  assert.ok(await sameView(notes[1], second));
  assert.deepEqual(notes[1].marks, second.marks);
  assert.equal(notes[1].image.type, 'image/png');
  await reopened.close();
});

test('chat summary locates marks. ZIP links images and keeps context and text-only notes', async () => {
  const note = example('1');
  const marked = { ...note, marks: [{ tool: 'arrow', points: [[.05, .1], [.8, .75]] }] };
  assert.match(transcript('review', [marked]), /Arrow from 5%, 10% to 80%, 75%/);
  const text = { ...example('2'), view: { page: 'Export', title: 'Preview' }, image: null, text: 'Keep “Save”' };
  const zip = await archive('review', [note, text]);
  const files = unzipSync(new Uint8Array(await zip.arrayBuffer()));
  assert.deepEqual(Object.keys(files).sort(), ['001.png', 'feedback.json', 'notes.txt']);
  assert.equal(strFromU8(files['001.png']), 'frame');
  const summary = strFromU8(files['notes.txt']);
  assert.match(summary, /Settings · Layout A vs B · A on left\nMove the slider\.\n001.png/);
  assert.match(summary, /Export · Preview\nKeep “Save”/);
  const report = JSON.parse(strFromU8(files['feedback.json']));
  assert.deepEqual(report.notes, [{ ...note, image: '001.png' }, text]);
});
