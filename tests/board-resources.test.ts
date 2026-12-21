import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fresh, validate, portable } from '../src/board/model.ts';
import { duplicate, imported } from '../src/board/library.ts';
import { resource, embedUrl, type Resources } from '../src/board/resource.ts';

const box = { x: 0, y: 0, w: 0.4, h: 0.5 };
const url = 'https://example.org/score.pdf';
const board = (data: unknown) => validate({ ...fresh(), items: [{ box, data }] });
test('legacy QR migration preserves destination and label, rejects extra fields', () => {
  const old = { kind: 'qr', label: 'Concert', url };
  assert.deepEqual(board(old).items[0]?.data, {
    kind: 'qr',
    heading: '',
    mode: 'QR code',
    entries: [resource('Concert', url)],
  });
  assert.throws(() => board({ ...old, html: '<iframe>' }));
  assert.throws(() => board({ ...old, url: 'javascript:alert(1)' }));
});
test('mixed resources survive all copy options and JSON import', () => {
  const data: Resources = {
    kind: 'qr',
    heading: 'Practice',
    mode: 'Collection',
    entries: [
      { ...resource('Concert', url), type: 'PDF', showUrl: true, display: 'Score' },
      { ...resource('Video', 'https://youtu.be/abcdefghijk'), type: 'Video', action: 'Embed' },
    ],
  };
  const b = board(data);
  for (const option of ['all', 'anonymous', 'clean'] as const) assert.deepEqual(duplicate(b, option), b);
  assert.deepEqual(imported(JSON.parse(JSON.stringify(portable(b, false))), 'music.json')[0]?.board, b);
  for (const bad of [
    { mode: 'HTML' },
    { entries: Array(25).fill(data.entries[0]) },
    ...[
      { url: 'https://teacher:pass@school.org' },
      { url: 'data:text/html,hi' },
      { action: 'script' },
      { type: 'html' },
      { description: 'x'.repeat(161) },
      { token: 'secret' },
      { showUrl: 1 },
    ].map((invalid) => ({ entries: [{ ...data.entries[0], ...invalid }] })),
  ])
    assert.throws(() => board({ ...data, ...bad }));
});
test('embed allowlist reconstructs only known paths and IDs', () => {
  const docs = 'https://docs.google.com/';
  for (const type of ['presentation', 'document', 'spreadsheets'])
    assert.equal(embedUrl(docs + type + '/d/id/edit?usp=sharing#slide=3'), docs + type + '/d/id/preview');
  assert.equal(embedUrl(docs + 'presentation/d/e/id/pub'), docs + 'presentation/d/e/id/embed');
  assert.equal(
    embedUrl('https://drive.google.com/file/d/id/view'),
    'https://drive.google.com/file/d/id/preview',
  );
  for (const href of [
    'https://youtu.be/abcdefghijk?si=abc',
    'https://www.youtube.com/watch?v=abcdefghijk&list=private',
  ])
    assert.equal(embedUrl(href), 'https://www.youtube-nocookie.com/embed/abcdefghijk');
  for (const href of [
    url,
    '<iframe src="https://youtu.be/abcdefghijk">',
    'https://docs.google.com.evil.test/document/d/id/edit',
    'https://youtu.be:9443/abcdefghijk',
    'http://youtu.be/abcdefghijk',
    docs + 'document/d/id/redirect',
    'https://youtu.be/tooShort',
  ])
    assert.equal(embedUrl(href), '');
});
