import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  destination,
  elapsed,
  fit,
  fresh,
  nextClass,
  place,
  portable,
  tools,
  validate,
  type Kind,
} from '../src/board/model.ts';

function sample() {
  const b = fresh();
  for (const k of Object.keys(tools) as Kind[]) b.items.push(place(b.items, k, 1300, 600));
  return b;
}
test('board import validates all seven kinds and rejects unsupported content', () => {
  const b = sample();
  assert.deepEqual(validate(JSON.parse(JSON.stringify(b))), b);
  for (const data of [
    { version: 2 },
    { cast: ['Daisy', 'Daisy'] },
    { items: [...b.items, b.items[2]] },
    { locked: 0 },
    { items: Array(25).fill(b.items[0]) },
  ]) {
    assert.throws(() => validate({ ...b, ...data }));
  }
  const box = { x: 0, y: 0, w: 0.3, h: 0.4 };
  for (const data of [
    { ...tools.timer.initial(), duration: NaN },
    { ...tools.timer.initial(), extra: true },
    { ...tools.whiteboard.initial(), strokes: [{ ink: 1, width: 3, points: [300] }] },
    { ...tools.qr.initial(), url: 'javascript:alert()' },
    { ...tools.picker.initial(), used: [1] },
    { ...tools.metronome.initial(), meter: 'fake' },
    { kind: '__proto__' },
  ]) {
    assert.throws(() => validate({ ...b, items: [{ data, box }] }));
  }
});
test('only HTTPS destinations without credentials can open', () => {
  for (const s of [
    'https://',
    'file:///local',
    'https://user@school.org',
    'http://school.org',
    'data:text/html,hello',
    'https://example.org/ ' + String(0),
  ])
    assert.equal(destination(s), '');
  assert.equal(destination('https://SCHOOL.org'), 'https://school.org/');
});
test('portable copies and a new class leave reusable work intact', () => {
  const b = sample();
  for (const { data } of b.items) {
    if (data.kind === 'picker') {
      data.names = ['Flutes', 'Horns'];
      data.used = [0];
    }
    if (data.kind === 'timer') {
      data.elapsed = 4000;
      data.since = Date.now() - 7000;
      assert.equal(elapsed(data, data.since + 3600000), 3604000);
    }
    if (data.kind === 'whiteboard') data.strokes.push({ ink: 0, width: 3, points: [23, 45] });
  }
  const safe = portable(b, false);
  assert.doesNotMatch(JSON.stringify(safe), /Flutes|Horns/);
  assert.match(JSON.stringify(portable(b, true)), /Flutes/);
  const original = structuredClone(b);
  nextClass(b);
  for (const [i, { box, data }] of b.items.entries()) {
    assert.deepEqual(box, original.items[i]!.box);
    if (data.kind === 'picker') {
      assert.equal(data.names.length, 2);
      assert.deepEqual(data.used, []);
    }
    if (data.kind === 'timer') assert.equal(elapsed(data), 0);
    if (data.kind === 'whiteboard') assert.equal(data.strokes.length, 0);
  }
  validate(b);
  validate(safe);
});
test('geometry fits small screens without mutating saved rectangles', () => {
  const b = sample();
  const copy = structuredClone(b);
  for (const item of b.items) {
    const { x, y, w, h } = fit(item, 300, 195);
    assert.ok(x >= 0 && y >= 0 && x + w <= 300 && y + h <= 195);
  }
  assert.deepEqual(b, copy);
});
