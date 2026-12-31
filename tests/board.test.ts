import { shares } from '../src/board/edges.ts';
import { solo } from '../src/board/solo.ts';
import { stageScale } from '../src/ui/tuner/room.ts';
import { placement, ledgers, geometry } from '../src/board/stamps.ts';
import { templates, starter, duplicate, imported, uniqueName } from '../src/board/library.ts';
import { sheet } from '../src/board/paper.ts';
import { magnets } from '../src/board/snap.ts';
import { homeRect, middle, nearestPlace, restingPlace } from '../src/board/yard.ts';
import { arrange, compactZoom, evenGrid, tightWrap, wrap, intersects, layout, place } from '../src/board/geometry.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  destination,
  elapsed,
  missedQuietly,
  fit,
  fresh,
  nextAlarm,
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
test('board import validates all registered kinds and rejects unsupported content', () => {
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
  assert(another.compact && !another.auto);
  assert(compactZoom(another, fit(another, 1200, 500)) >= 0.8);
  assert(!layout([...b.items, another], 1200, 500).stacked);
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
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 24])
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
        // The narrowest phone gives a ticket its whole width.
        if (W >= 600 && H >= 340) {
          assert(!stacked);
          assert.deepEqual(r, fit(i, W, H));
        } else {
          assert(stacked);
          assert(r.w >= Math.min(W, tools[i.data.kind].minW) - 1e-5 && r.h >= tools[i.data.kind].minH - 1e-5);
        }
        for (const [other, p] of boxes) if (other !== i) {
          // If the plan needed a larger canvas, only the control minimums may overlap.
          assert(stacked ? !intersects(p, r) : !intersects(other.box, i.box), n + ' at ' + W + 'x' + H);
        }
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
  for (const buddy of ['Uno', 'Percy', 'Daisy', 'Ollie', 'Trooper', 'Squirrels'] as const) {
    const r = restingPlace(buddy, 1320, 600, objects)!;
    assert(r && r.y + r.h <= 600 && r.x + r.w <= 1320 && !objects.some((p) => intersects(r, p)));
    objects.push(r);
  }
  assert.equal(restingPlace('Percy', 1320, 600, [{ x: 0, y: 0, w: 1320, h: 600 }]), undefined);
});

test('a placed buddy is saved, and a board without one reads and writes as before', () => {
  const b = sample();
  assert(!('spots' in b));
  const placed = { ...b, spots: { Uno: { x: 0.4, y: 1 } } };
  assert.deepEqual(validate(JSON.parse(JSON.stringify(placed))), placed);
  for (const scale of [2, 3]) {
    const spot = { x: 0.5, y: 0.5, scale };
    validate({ ...b, spots: { Uno: spot } });
    const buddy = homeRect(spot, 1320, 600);
    assert.equal(buddy.w, 162 * scale);
    assert(wrap([place([], 'timer', 1320, 600)], 1320, 600, [buddy]));
  }
  const sized = { ...b, spots: { Uno: { x: 0.4, y: 1, scale: 1.5 } } };
  assert.deepEqual(imported(JSON.parse(JSON.stringify(sized)), 'Period 1')[0]!.board, sized);
  assert.equal(homeRect(sized.spots.Uno, 1320, 600).w, 243);
  for (const spots of [
    { Uno: { x: 0.4, y: 1, scale: 0.49 } },
    { Uno: { x: 0.4, y: 1, scale: 4.01 } },
    null,
    [],
    { Daisy: { x: 0.5, y: 0.5 } },
    { Uno: { x: 1.2, y: 0.5 } },
    { Uno: { x: 0.5 } },
    { Uno: { x: 0.5, y: 0.5, w: 1 } },
  ])
    assert.throws(() => validate({ ...b, spots }));
});

test('a mixed yard keeps the pair as one buddy alongside independent widget choices', () => {
  const board = sample();
  board.cast = ['Squirrels', 'Ollie', 'Uno', 'Percy', 'Trooper', 'Daisy'];
  board.spots = { Squirrels: { x: .3, y: .4 }, Percy: { x: .5, y: .8 } };
  for (const { data } of board.items) {
    if (data.kind === 'timer' || data.kind === 'metronome') data.buddy = 'Squirrels';
    if (data.kind === 'tuner') data.buddy = 'Daisy';
  }
  const file = JSON.parse(JSON.stringify(portable(board, false)));
  assert.deepEqual(validate(file), board);
  assert.throws(() => validate({ ...file, cast: [...file.cast, 'Squirrels'] }));
  assert.throws(() => validate({ ...file, cast: ['Steph', 'Carl'] }));
});

test('a buddy goes to the nearest free place and comes home when the way is clear', () => {
  const spot = { x: 0.5, y: 0.5 },
    home = homeRect(spot, 1320, 600);
  assert.deepEqual(nearestPlace(home, 1320, 600, []), home);
  assert.deepEqual(middle(home, 1320, 600), spot);
  const tool = { x: 400, y: 100, w: 400, h: 400 };
  const beside = nearestPlace(home, 1320, 600, [tool])!;
  assert(!intersects(beside, tool));
  assert.equal(beside.x, 805, 'the right side is nearer than the left');
  // Stepping past a tool keeps going the same way.
  const left = nearestPlace(home, 1320, 600, [tool], (r) => r.x < home.x)!;
  assert(left.x + left.w <= 400);
  assert.equal(nearestPlace(home, 1320, 600, [{ x: 0, y: 0, w: 1320, h: 600 }]), undefined);
});

test('Arrange leaves room for placed buddies and never overlaps or squeezes a tool', () => {
  const kinds: Kind[] = ['announcement', 'timer', 'metronome', 'whiteboard', 'picker'];
  const spots = [{ x: 0.1, y: 0.9 }, { x: 0.5, y: 0.5 }, { x: 0.9, y: 0.1 }, { x: 0.7, y: 0.95 }];
  const [W, H] = [1500, 820];
  for (let n = 1; n <= kinds.length; n++) {
    const items = kinds.slice(0, n).map((kind) => place([], kind, W, H));
    for (const some of [...spots.map((s) => [s]), spots.slice(0, 2)]) {
      const pets = some.map((s) => homeRect(s, W, H));
      const boxes = [...wrap(items, W, H, pets)!].map(([{ data }, b]) => {
        const r = { x: b.x * W, y: b.y * H, w: b.w * W, h: b.h * H };
        assert(r.w >= tools[data.kind].minW - 0.01 && r.h >= tools[data.kind].minH - 0.01, data.kind);
        assert(r.x >= -0.01 && r.y >= -0.01 && r.x + r.w <= W + 0.01 && r.y + r.h <= H + 0.01);
        return r;
      });
      assert.equal(boxes.length, n);
      for (const [i, r] of boxes.entries()) {
        assert(!pets.some((p) => intersects(r, p, 5)), `${n} tools with a buddy at ${JSON.stringify(some)}`);
        assert(!boxes.slice(i + 1).some((b) => intersects(r, b)));
      }
    }
    // No placements keeps the usual arrangement. An impossible layout asks first.
    const usual = [...arrange(items, W, H).values()];
    assert.deepEqual([...wrap(items, W, H, [])!.values()], usual);
    assert.equal(wrap(items, W, H, [{ x: 0, y: 0, w: W, h: H }]), undefined);
  }
});

test('the walkthrough board asks before displacing anyone, then fits a smaller selection', () => {
  const [W, H] = [1325, 500];
  const kinds: Kind[] = ['tuner', 'classroom', 'picker', 'metronome', 'whiteboard', 'announcement', 'timer', 'qr'];
  const items = kinds.map(kind => place([], kind, W, H));
  const pets = [0.68, 0.8, 0.69, 0.81, 0.7].map((y, i) => homeRect({ x: 0.09 + i * 0.204, y }, W, H));
  assert.equal(wrap(items, W, H, pets), undefined);
  const result = wrap(items.slice(0, 4), W, H, pets)!;
  assert.equal(result.size, 4);
  for (const [item, box] of result) assert(!pets.some(p => intersects(p, fit({ ...item, box }, W, H), 5)));
});

test('a short instruction leaves more height for the staff than long instructions', () => {
  const items = [place([], 'announcement', 1400, 840), place([], 'whiteboard', 1400, 840)];
  items[1]!.box.y = 0.5;
  const first = items[0]!,
    second = items[1]!;
  if (first.data.kind !== 'announcement') throw Error();
  first.data.text = 'Play together';
  const brief = arrange(items, 1400, 840);
  assert(brief.get(first)!.h < brief.get(second)!.h);
  first.data.text = 'Each section rehearses its own part before joining the group. '.repeat(5);
  assert(arrange(items, 1400, 840).get(first)!.h > brief.get(first)!.h);
});

test('a free space between two neighbors has an equal-gap snap', () => {
  const snap = magnets(
    { x: 0, y: 0, w: 150, h: 150 },
    [
      { x: 0, y: 0, w: 250, h: 100 },
      { x: 650, y: 0, w: 200, h: 100 },
    ],
    1050,
    500,
    100,
    100,
    false,
  );
  assert.equal(snap({ x: 377, y: 0, w: 150, h: 150 }, 6).box.x, 375);
});
test('the logical sheet preserves circles, margins and staff positions without rewriting points', () => {
  const strokes = [{ ink: 1, width: 5, points: [-1200, 0, 5000, 5000, 11200, 10000] }];
  const original = structuredClone(strokes);
  for (const [w, h] of [
    [350, 800],
    [1800, 220],
    [1600, 900],
    [350, 800],
  ] as const) {
    const r = sheet(strokes, 2, w, h);
    assert.equal(r.w / r.h, 2);
    assert(r.x - r.w * 0.12 >= -1e-5);
    assert.equal(r.y + r.h / 2, h / 2);
  }
  assert.deepEqual(strokes, original);
  const b = sample(),
    d = b.items.find((i) => i.data.kind === 'whiteboard')!.data;
  if (d.kind !== 'whiteboard') throw Error();
  d.strokes = strokes;
  assert.throws(() => validate(b));
  d.aspect = 2;
  assert.deepEqual(validate(JSON.parse(JSON.stringify(portable(b, false)))), b);
  d.aspect = 0;
  assert.throws(() => validate(b));
});

test('the clock starter opens centered, clear of the cast, and travels as an ordinary board', () => {
  for (const [W, H] of [[1862, 925], [1325, 498], [374, 660], [384, 468]] as const) {
    const board = starter(templates[1], W, H);
    assert.equal(templates[1].name, 'Time with the Buddies');
    assert.deepEqual(board.cast, ['Uno', 'Percy', 'Trooper', 'Daisy', 'Ollie', 'Squirrels']);
    const { boxes, stacked } = layout(board.items, W, H, board.cast.length);
    assert(!stacked);
    const clock = board.items[0]!;
    assert(clock.data.kind === 'timer' && clock.data.alarm && !clock.data.since);
    const r = boxes.get(clock)!;
    assert(Math.abs(r.x + r.w / 2 - W / 2) < 1);
    assert(Math.abs(r.y + r.h / 2 - H / 2) < 1);
    const occupied = [r];
    for (const id of board.cast) {
      const spot = homeRect(board.spots![id]!, W, H);
      const next = nearestPlace(spot, W, H, occupied);
      assert.deepEqual(next, spot);
      assert(board.spots![id]!.auto);
      occupied.push(next);
    }
    assert.deepEqual(imported(portable(board, false), 'Period 1')[0]!.board, board);
  }
});

test('Arrange gives the cast one share, keeps pins and saves them in copies and downloads', () => {
  for (const [W, H] of [[1862, 854], [1325, 471], [374, 636], [384, 442]] as const) {
    const item = place([], 'announcement', W, H);
    const first = shares([item], ['Uno'], {}, W, H)!;
    const panel = first.boxes.get(item)!;
    assert(Math.abs(panel.w * panel.h - 0.5) < 0.02);
    const dog = homeRect(first.spots.Uno!, W, H);
    assert.equal(dog.w, Math.floor(Math.min(W, H, (Math.max(W, H) - 12) / 2)));
    assert.deepEqual(shares([item], ['Uno'], structuredClone(first.spots), W, H), first);
    const board = fresh();
    board.cast = ['Uno'];
    board.items = [{ ...item, pinned: true, box: panel }];
    board.spots = first.spots;
    assert.deepEqual(validate(portable(board, false)), board);
    assert.deepEqual(duplicate(board, 'all'), board);
    assert.throws(() => validate({ ...board, items: [{ ...item, pinned: false }] }));
    const again = shares(board.items, board.cast, board.spots, W, H)!;
    assert.deepEqual(again.boxes.get(board.items[0]!), panel);
    if (W < 600) continue;
    const tools = [item, place([], 'metronome', W, H)];
    const next = shares(tools, board.cast, first.spots, W, H)!;
    for (const r of next.boxes.values()) assert(Math.abs(r.w * r.h - 1 / 3) < 0.04);
    assert.deepEqual(shares(tools, board.cast, structuredClone(next.spots), W, H), next);
  }
});

test('one tool balances one to six automatic buddies and respects older manual spots', () => {
  for (const [W, H] of [[1862, 853], [1325, 470], [374, 636], [384, 442]] as const) {
    const board = starter(templates[1], W, H);
    for (const item of [board.items[0]!, place([], 'announcement', W, H), place([], 'tuner', W, H)]) {
      for (let n = 1; n <= board.cast.length; n++) {
        const ids = board.cast.slice(0, n);
        const plan = solo(item, W, H, ids, undefined)!;
        assert.deepEqual(solo(item, W, H, ids, plan.spots), plan);
        const r = fit({ ...item, box: plan.box, compact: plan.compact || undefined }, W, H);
        assert(Math.abs(r.x * 2 + r.w - W) < 1 && Math.abs(r.y * 2 + r.h - H) < 1);
        const pets = ids.map(id => homeRect(plan.spots[id]!, W, H));
        for (const [i, pet] of pets.entries()) {
          assert(![r, ...pets.slice(i + 1)].some(other => intersects(pet, other, 5)));
          assert(pet.w * pet.h < r.w * r.h);
        }
        if (n === 2 && W > H) assert(pets.every(pet => pet.w >= W / 4 - 25));
        if (n === 6) assert(pets.reduce((a, b) => a + b.w * b.h, 0) > W * H * 0.25);
      }
      const Uno = { x: 0.15, y: 0.15, scale: 1.25 };
      const mixed = solo(item, W, H, board.cast, { Uno })!;
      assert.deepEqual(mixed.spots.Uno, Uno);
      assert.deepEqual(solo(item, W, H, board.cast, mixed.spots), mixed);
      assert(mixed.spots.Percy!.auto);
      assert.throws(() => validate({ ...board, spots: { Uno: { ...Uno, auto: false } } }));
    }
  }
});

test('templates, duplicates and bundle imports give independent boards and paused timers', () => {
  for (const t of templates) assert.doesNotThrow(() => validate(starter(t, 350, 510)));
  const b = sample();
  for (const { data: d } of b.items) {
    if (d.kind === 'timer') d.since = Date.now() - 1000;
    if (d.kind === 'picker') {
      d.names = ['Brass'];
      d.used = [0];
    }
    if (d.kind === 'whiteboard') d.strokes.push({ width: 5, ink: 0, points: [1, 2] });
  }
  for (const mode of ['all', 'anonymous', 'clean'] as const) {
    const copy = duplicate(b, mode);
    validate(copy);
    for (const { data: d } of copy.items) {
      if (d.kind === 'timer') {
        assert.equal(d.since, 0);
        assert.equal(d.elapsed === 0, mode === 'clean');
      }
      if (d.kind === 'picker') assert.equal(d.used.length, mode === 'all' ? 1 : 0);
      if (d.kind === 'whiteboard') assert.equal(d.strokes.length, mode === 'clean' ? 0 : 1);
    }
    copy.items.length = 0;
    assert.equal(b.items.length, Object.keys(tools).length);
  }
  const raw = {
    format: 'tuno.boards',
    version: 1,
    boards: [
      { name: 'Band', board: b },
      { name: 'Band', board: fresh() },
    ],
  };
  assert.equal(imported(raw, 'backup.json').length, 2);
  assert.throws(() => imported({ ...raw, boards: [...raw.boards, { name: 'Bad', board: {} }] }, 'backup.json'));
  assert.equal(imported(b, 'Band.board.json')[0]!.name, 'Band');
  assert.equal(uniqueName('Band', [{ id: '1', name: 'band' }]), 'Band (2)');
});

test('whiteboard files admit fine pen widths and validate marked strokes', () => {
  const b = fresh();
  b.items.push(place([], 'whiteboard', 1300, 600));
  const data = b.items[0]!.data;
  if (data.kind !== 'whiteboard') throw Error();
  const stroke = { ink: 0, width: 1, points: [10, 20, 30, 40] };
  data.strokes = [{ ...stroke, mark: 'arrow' }, { ...stroke, mark: 'highlight', points: [30, 40] }];
  assert.deepEqual(validate(portable(b, false)), b);
  for (const invalid of [
    { mark: 'unknown' },
    { mark: 'ellipse', points: [1, 2] },
    { mark: 'rectangle', points: [1, 2, 3, 4, 5, 6] },
    { mark: 'highlight', ink: -1 },
    { width: 0 },
  ]) {
    Object.assign(data.strokes, { 0: { ...stroke, ...invalid } });
    assert.throws(() => validate(b));
  }
});

test('engraved stamps share the logical sheet and tuNotes ledger positions', () => {
  for (const spacing of [0.3, 0.48, 0.7]) {
    const placeAt = (step: number) =>
      placement('quarter', 4222, 5000 + step * 1250 * spacing, 1, true, spacing, 'auto');
    for (let step = -12; step <= 12; step++) {
      const s = placeAt(step);
      assert.equal(s.down, step <= 0);
      assert.equal(ledgers(s).length, Math.max(0, Math.floor(Math.abs(step) / 2) - 2));
      for (const height of [230, 480, 2048]) {
        const g = geometry(s, { x: 11, y: 20, w: 1000, h: height }, spacing);
        assert.ok(Math.abs(g.y - 20 - height / 2 - step * 125 * g.scale) < 0.001);
      }
    }
    for (const [key, step] of [
      ['treble', 2],
      ['bass', -2],
    ] as const)
      assert.equal(placement(key, 0, 0, 0, true, spacing, 'auto').step, step);
    for (const n of [-4, -2, 0, 2, 4])
      assert.equal(placement('c', 1, 5000 + n * spacing * 1250, 0, true, spacing, 'auto').step, n);
  }
  assert.equal(placement('half', 1, 5000, 0, true, 0.48, 'up').down, false);
  assert.deepEqual(placement('bass', 32, 2456, 0, false, 0.48, 'auto').points, [32, 2456]);
});
test('timers and metronomes keep their own buddy, and write it only once it is chosen', () => {
  for (const kind of ['timer', 'metronome', 'tuner'] as const) {
    const plain = { ...fresh(), items: [{ box: { x: 0, y: 0, w: 0.5, h: 0.5 }, data: tools[kind].initial() }] };
    assert(!('buddy' in validate(structuredClone(plain)).items[0]!.data));
    const chosen = structuredClone(plain);
    Object.assign(chosen.items[0]!.data, { buddy: 'Ollie' });
    assert.deepEqual(validate(portable(chosen, false)), chosen);
    assert.deepEqual(duplicate(chosen, 'clean'), chosen);
    Object.assign(chosen.items[0]!.data, { buddy: 'Bob' });
    assert.throws(() => validate(chosen));
  }
  const note = { ...fresh(), items: [{ box: { x: 0, y: 0, w: 0.5, h: 0.5 }, data: { ...tools.announcement.initial(), buddy: 'Uno' } }] };
  assert.throws(() => validate(note), 'A widget without a buddy does not accept one');
});
test('accents after the first beat are optional, so older boards open as they were', () => {
  const box = { x: 0, y: 0, w: 0.5, h: 0.5 };
  const holding = (extra: object) => ({ ...fresh(), items: [{ box, data: { ...tools.metronome.initial(), ...extra } }] });
  assert(!('accents' in validate(holding({})).items[0]!.data));
  assert.deepEqual(validate(portable(holding({ accents: [2, 4] }), false)), holding({ accents: [2, 4] }));
  for (const accents of [[], [0], [7], [2, 2], [3, 1], ['1'], 'x', null])
    assert.throws(() => validate(holding({ accents })), JSON.stringify(accents));
});
test('board files accept only known stamp identities and buddy preferences', () => {
  const board = sample();
  for (const item of board.items) {
    const d = item.data;
    if (d.kind === 'tuner') Object.assign(d, { buddy: 'Percy', view: 'trail' });
    if (d.kind === 'whiteboard') d.strokes.push(placement('eighth', 2222, 5000, 0, true, 0.48, 'auto'));
  }
  assert.deepEqual(validate(portable(board, true)), board);
  const backup = { format: 'tuno.boards', version: 1, boards: [{ name: 'Strings', board }] };
  assert.deepEqual(imported(JSON.parse(JSON.stringify(backup)), 'backup.json')[0]!.board, board);
  assert.deepEqual(duplicate(board, 'all'), board);
  for (const item of board.items) {
    const d = item.data;
    if (d.kind === 'tuner')
      for (const invalid of [{ buddy: 'Bob' }, { view: 'needle' }])
        assert.throws(() => validate({ ...board, items: [{ ...item, data: { ...d, ...invalid } }] }));
    if (d.kind === 'whiteboard')
      for (const invalid of [
        { stamp: '<svg>' },
        { step: 55 },
        { step: 1 },
        { down: 1 },
        { points: [1, 2, 3, 4] },
      ])
        assert.throws(() =>
          validate({
            ...board,
            items: [{ ...item, data: { ...d, strokes: [{ ...d.strokes[0], ...invalid }] } }],
          }),
        );
  }
});

test('hidden tools round-trip without allowing a hidden running timer', () => {
  const board = sample();
  for (const item of board.items) item.hidden = true;
  assert.deepEqual(validate(JSON.parse(JSON.stringify(portable(board, true)))), board);
  const timer = board.items.find((item) => item.data.kind === 'timer')!;
  if (timer.data.kind !== 'timer') throw Error();
  timer.data.since = Date.now();
  assert.throws(() => validate(board));
  timer.data.since = 0;
  assert.throws(() => validate({ ...board, items: [{ ...timer, hidden: 'true' }] }));
});

test('accidentals share note anchors but never add ledger lines', () => {
  const board = sample();
  const paper = board.items.find((i) => i.data.kind === 'whiteboard')!.data;
  if (paper.kind !== 'whiteboard') throw Error();
  for (const key of ['sharp', 'flat', 'natural'] as const) {
    for (const step of [-8, -3, 0, 1, 6]) {
      const y = 5000 + step * 600 + 75;
      const stamp = placement(key, 2800, y, 2, true, 0.48, 'down');
      assert.equal(stamp.step, step);
      assert.equal(stamp.points[1], placement('quarter', 3200, y, 2, true, 0.48, 'auto').points[1]);
      assert.deepEqual(ledgers(stamp), []);
      paper.strokes.push(stamp);
    }
    assert.deepEqual(placement(key, 1250, 3205, 1, false, 0.48, 'auto').points, [1250, 3205]);
  }
  assert.deepEqual(validate(JSON.parse(JSON.stringify(board))), board);
});

test('obsolete classroom pins cannot strand a board or export unvalidated data', () => {
  const b = fresh();
  b.items.push(place([], 'classroom', 1300, 600));
  const data = b.items[0]!.data;
  if (data.kind !== 'classroom') throw Error();
  Object.assign(data, { pins: [{ lesson: { version: 99, token: 'private' } }] });
  assert.throws(() => validate(b));
  const recovered = imported(b, 'Band.json')[0]!.board;
  assert.deepEqual(recovered.items[0]!.data, { kind: 'classroom', pins: [], needsSetup: true });
  assert(!JSON.stringify(portable(recovered, true)).includes('private'));
});

test('clock alarms use the next local minute and roll over at midnight', () => {
  const now = new Date(2026, 11, 31, 14, 30).getTime();
  assert.deepEqual(nextAlarm('14:31', now), new Date(2026, 11, 31, 14, 31));
  assert.deepEqual(nextAlarm('00:00', now), new Date(2027, 0, 1, 0, 0));
  assert.deepEqual(nextAlarm('14:30', now), new Date(2027, 0, 1, 14, 30));
});

test('a finish missed by more than an hour returns quietly', () => {
  assert.equal(missedQuietly(0), false);
  assert.equal(missedQuietly(3600000), false);
  assert.equal(missedQuietly(3600001), true);
});
test('unacknowledged finishes belong only to the saved board', () => {
  const board = fresh();
  const item = place([], 'timer', 1200, 600);
  board.items.push(item);
  const data = item.data;
  if (data.kind !== 'timer') throw Error();
  data.elapsed = data.duration;
  data.bell = true;
  data.missedAt = Date.now() - 7200000;
  assert.deepEqual(validate(structuredClone(board)), board);
  assert(!('missedAt' in portable(board, true).items[0]!.data));
  assert(!('missedAt' in imported(structuredClone(board), 'Timer')[0]!.board.items[0]!.data));
  for (const invalid of [{ missedAt: -1 }, { missedAt: 'now' }, { since: Date.now() }, { up: true }]) {
    assert.throws(() => validate({ ...board, items: [{ ...item, data: { ...data, ...invalid } }] }));
  }
  nextClass(board);
  assert(!('missedAt' in data));
});

test('alarm files retain preferences without arming or accepting arbitrary sounds', () => {
  const board = fresh();
  const item = place([], 'timer', 1200, 600);
  board.items.push(item);
  const data = item.data;
  if (data.kind !== 'timer') throw Error();
  data.bell = true;
  validate(board); // Earlier files only stored the bell switch.
  data.alarm = '09:42';
  data.sound = 'Bells';
  data.since = Date.now() - 60000;
  const saved = validate(portable(board, true));
  assert.deepEqual(saved.items[0]!.data, { ...data, since: 0 });
  for (const invalid of [
    { alarm: '24:00' }, { alarm: '10:60' }, { alarm: 7 }, { sound: 'unknown' }, { up: true }, { elapsed: 1 },
  ]) {
    assert.throws(() => validate({ ...board, items: [{ ...item, data: { ...data, ...invalid } }] }));
  }
  nextClass(board);
  assert.deepEqual(board, saved);
});

test('picker attendance is validated, omitted with names and reset for next class', () => {
  const b = fresh();
  const item = place([], 'picker', 1300, 600);
  b.items.push(item);
  const picker = item.data;
  assert(picker.kind === 'picker');
  picker.names = ['Woodwinds', 'Brass'];
  picker.used = [0];
  picker.out = [1];
  assert.deepEqual(validate(portable(b, true)), b);
  assert.deepEqual(validate(portable(b, false)).items[0]?.data, tools.picker.initial());
  for (const out of [[1, 1], [0], [2], [-1], ['1'], 'all']) {
    assert.throws(() => validate({ ...b, items: [{ ...item, data: { ...picker, out } }] }));
  }
  nextClass(b);
  assert.deepEqual(picker.used, []);
  assert.equal(picker.out, undefined);
});

test('the tuner stage is enlarged on a projector, reduced in the smallest panel, and never distorted', () => {
  assert.equal(stageScale(382, 296), 1);
  assert(stageScale(3780, 1800) > 3);
  assert(stageScale(1000, 1100) > 1.5);
  const smallest = stageScale(tools.tuner.minW, tools.tuner.minH - 44);
  assert(smallest > 0.65 && smallest < 1);
});

test('a phone stacks older single tools and arranges two tools without disturbing placements', () => {
  const paper = place([], 'whiteboard', 1320, 600);
  paper.box.x = 0.5;
  const phone = layout([paper], 374, 680, 1);
  assert(phone.stacked);
  assert.equal(phone.boxes.get(paper)!.w, 374);
  const items = [place([], 'announcement', 1320, 600), place([], 'timer', 1320, 600)];
  assert.deepEqual(wrap(items, 374, 680, [homeRect({ x: 0.4, y: 0.7 }, 374, 680)]), arrange(items, 374, 680));
  assert.deepEqual(wrap([...items, paper], 374, 380, []), arrange([...items, paper], 374, 380));
});

test('an addition prefers an opening beside a pin but can temporarily cover it', () => {
  const left = { x: 0, y: 0, w: 360, h: 360 };
  const right = { ...left, x: 360 };
  const homes = () => [left, right];
  const beside = place([], 'whiteboard', 720, 360, homes, () => [left]);
  assert(!beside.auto && !intersects(fit(beside, 720, 360), left));
  const last = place([], 'whiteboard', 720, 360, homes, homes);
  assert(!last.auto && last.compact);
  assert(compactZoom(last, fit(last, 720, 360)) >= 0.8);
});

test('adding from a phone reserves the buddy on the same desktop surface as the tool', () => {
  const homes = (w: number, h: number) => [homeRect({ x: 0.35, y: 0.2 }, w, h)];
  const item = place([], 'timer', 374, 680, homes);
  assert(!intersects(fit(item, 1320, 600), homes(1320, 600)[0]!));
});

test('a wide board takes a compact gap, then overlaps only the unpinned card', () => {
  const left = { data: tools.metronome.initial(), pinned: true as const, box: { x: 0, y: 0, w: 0.5, h: 1 } };
  const right = { data: tools.timer.initial(), box: { x: 0.5, y: 0, w: 0.25, h: 1 } };
  const items = [left, right];
  const before = structuredClone(items);
  const gap = place(items, 'whiteboard', 1060, 350);
  assert(gap.compact && gap.box.x > 0.75);
  const next = place([...items, gap], 'picker', 1060, 350, undefined, () => [fit(gap, 1060, 350)]);
  assert(!next.auto && intersects(next.box, right.box));
  assert(!intersects(next.box, left.box) && !intersects(next.box, gap.box));
  assert.deepEqual(items, before);
  for (const [W, H] of [[1862, 854], [1325, 471], [700, 400]] as const) {
    const all = layout([...items, gap, next], W, H);
    assert(!all.stacked);
    for (const item of items) assert.deepEqual(all.boxes.get(item), layout([item], W, H).boxes.get(item));
  }
  assert(layout([...items, gap, next], 374, 636).stacked);
});

test('the classroom walkthrough uses the deeper space above Trooper for the whiteboard', () => {
  const W = 1862, H = 891;
  const kinds: Kind[] = ['tuner', 'classroom', 'picker', 'metronome', 'qr', 'whiteboard', 'timer', 'announcement'];
  const items = kinds.map(kind => place([], kind, W, H));
  const pets = [0.68, 0.8, 0.69, 0.81, 0.7].map((y, i) => homeRect({ x: 0.09 + i * 0.204, y }, W, H));
  const boxes = wrap(items, W, H, pets)!;
  const used = [...boxes].map(([item, box]) => fit({ ...item, box }, W, H));
  assert.equal(used.length, 8);
  assert(boxes.get(items[5]!)!.h * H > 340);
  assert(used.reduce((n, r) => n + r.w * r.h, 0) > 890000);
  for (const [i, rect] of used.entries()) {
    assert(![...pets, ...used.slice(i + 1)].some(other => intersects(rect, other, 12)));
  }
});

test('the starter clock stays wide when arranged with a metronome', () => {
  const W = 1325, H = 494;
  const board = starter(templates[1], W, H);
  const homes = (w: number, h: number) => Object.values(board.spots!).map(s => homeRect(s, w, h));
  board.items.push(place(board.items, 'metronome', W, H, homes));
  const clock = wrap(board.items, W, H, homes(W, H))!.get(board.items[0]!)!;
  assert(clock.w * W > clock.h * H);
});

test('a tighter fit keeps spots, and the overview clears every panel and buddy', () => {
  const kinds: Kind[] = ['tuner', 'classroom', 'picker', 'metronome', 'announcement', 'timer', 'qr', 'whiteboard'];
  const items = kinds.map(kind => place([], kind, 1325, 470));
  const pets = [0.68, 0.8, 0.69, 0.81, 0.7].map((y, i) => homeRect({ x: 0.09 + i * 0.204, y }, 1325, 470));
  assert(!wrap(items.slice(0, 5), 1325, 470, pets));
  const tight = tightWrap(items.slice(0, 5), 1325, 470, pets)!;
  const saved = [...tight].map(([{ data }, box]) => ({ data, box, compact: true as const }));
  assert(layout(saved, 374, 610, pets.length).stacked);
  assert(!layout(saved, 1325, 470, pets.length).stacked);
  for (const [W, H] of [[1325, 470], [1862, 891], [374, 610], [384, 416], [304, 330]] as const) {
    const { boxes, size, seats } = evenGrid(items, W, H, pets.length);
    const board = fresh();
    board.items = items.map(({ data }, i) => ({ data, box: boxes.get(items[i]!)!, compact: true }));
    validate(JSON.parse(JSON.stringify(board)));
    const result = layout(board.items, W, H, pets.length);
    assert(!result.stacked);
    const rects = [...result.boxes.values(), ...seats.map(s => homeRect({ ...s, scale: size / homeRect(s, W, H).w }, W, H))];
    for (const [i, r] of rects.entries()) {
      assert(r.x >= 0 && r.y >= 0 && r.x + r.w <= W + 0.01 && r.y + r.h <= H + 0.01);
      assert(!rects.slice(i + 1).some(other => intersects(r, other, 5)));
    }
  }
});
