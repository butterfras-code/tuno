import { magnets } from '../src/board/snap.ts';
import { restingPlace } from '../src/board/yard.ts';
import { arrange, intersects, layout, place } from '../src/board/geometry.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  destination,
  elapsed,
  fit,
  fresh,
  nextClass,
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

test('placement uses a smaller empty opening before overflowing, without moving neighbors', () => {
  const b = fresh();
  b.items.push({ box: { x: 0, y: 0, w: 0.75, h: 1 }, data: tools.announcement.initial() });
  const initial = structuredClone(b);
  const t = place(b.items, 'timer', 1200, 500);
  assert.equal(t.auto, undefined);
  assert.equal(fit(t, 1200, 500).w, 288);
  assert.deepEqual(b, initial);
  assert(!intersects(t.box, b.items[0]!.box));
  b.items.push(t);
  const another = place(b.items, 'whiteboard', 1200, 500);
  assert(another.auto);
  b.items.push(another);
  validate(JSON.parse(JSON.stringify(b)));
  assert.throws(() => validate({ ...b, items: [{ ...another, auto: false }] }));
});

test('fit, stack, fold and return preserve the intended order, overlaps and geometry', () => {
  const b = sample();
  const first = b.items[0]!,
    second = b.items[1]!;
  second.box = { ...first.box, x: 0.1 };
  const pair = [first, second];
  const before = structuredClone(pair);
  const start = layout(pair, 1300, 600);
  assert(!start.stacked);
  assert(intersects(start.boxes.get(first)!, start.boxes.get(second)!));
  const narrow = layout(pair.slice().reverse(), 380, 510);
  assert(narrow.stacked);
  assert.equal(narrow.boxes.get(first)!.y, 0);
  assert(!intersects(narrow.boxes.get(first)!, narrow.boxes.get(second)!));
  assert.deepEqual(layout(pair, 1300, 600), start);
  assert.deepEqual(pair, before);
});
test('Arrange and adaptive projection keep dense boards usable, deterministic and valid', () => {
  const b = sample();
  while (b.items.length < 24) b.items.push(place(b.items, b.items.length % 2 ? 'whiteboard' : 'timer', 1320, 600));
  for (const n of [1, 3, 6, 8, 12, 24])
    for (const [W, H] of [
      [300, 285],
      [370, 548],
      [745, 720],
      [815, 224],
      [1240, 430],
      [1320, 600],
      [1850, 910],
      [3740, 1940],
    ] as const) {
      const items = structuredClone(b.items.slice(0, n));
      const before = structuredClone(items);
      const result = arrange(items, W, H);
      assert.deepEqual(result, arrange(items, W, H));
      assert.deepEqual(before, items);
      for (const [i, box] of result) {
        i.box = box;
        delete i.auto;
      }
      validate({ ...b, items });
      const { boxes, stacked } = layout(items, W, H);
      assert.equal(boxes.size, n);
      for (const [i, r] of boxes) {
        assert(r.x >= -1e-5 && r.y >= -1e-5 && r.x + r.w <= W + 1e-5 && (stacked || r.y + r.h <= H + 1e-5));
        assert(r.w >= tools[i.data.kind].minW - 1e-5 && r.h >= tools[i.data.kind].minH - 1e-5);
        for (const [other, p] of boxes) if (other !== i) assert(!intersects(p, r), n + ' at ' + W + 'x' + H);
      }
      if (n <= 8 && W >= 1320) assert(!stacked);
    }
});
test('snap follows edges, equal gutters, centers and size with release hysteresis and bypass', () => {
  const a = { x: 20, y: 30, w: 150, h: 160 },
    b = { x: 450, y: 260, w: 200, h: 200 };
  const drag = magnets(a, [b], 1000, 800, 100, 100, false);
  assert.equal(drag({ ...a, x: 283 }, 6).box.x, 288);
  assert.equal(drag({ ...a, x: 295 }, 6).box.x, 288);
  assert.equal(drag({ ...a, x: 320 }, 6).box.x, 320);
  assert.equal(drag({ ...a, x: 478 }, 6).box.x, 475);
  assert.equal(drag({ ...a, x: 478 }, 0).box.x, 478);
  assert.equal(drag({ ...a, y: 4 }, 6).box.y, 0);
  const resize = magnets(a, [b], 1000, 800, 100, 100, true);
  assert.equal(resize({ ...a, w: 196 }, 6).box.w, 200);
  assert.equal(resize({ ...a, w: 973 }, 10).box.w, 980);
});
test('visitors have separate footprints, respect the dock and can retreat', () => {
  const objects = [{ x: 0, y: 0, w: 700, h: 370 }];
  for (const buddy of ['Uno', 'Percy', 'Daisy', 'Ollie', 'Trooper'] as const) {
    const r = restingPlace(buddy, 1320, 600, objects)!;
    assert(r && r.y + r.h <= 600 && r.x + r.w <= 1320 && !objects.some((p) => intersects(r, p)));
    objects.push(r);
  }
  assert.equal(restingPlace('Percy', 1320, 600, [{ x: 0, y: 0, w: 1320, h: 600 }]), undefined);
});
