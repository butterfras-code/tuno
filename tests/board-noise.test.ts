import assert from 'node:assert/strict';
import test from 'node:test';
import { dock, docked, initialLibrary, starter, templates } from '../src/board/library.ts';
import { fit, fresh, tools, validate, type Board } from '../src/board/model.ts';
import { dynamicOf, levelOf, noiseRules, smoothed, type NoiseEvent } from '../src/board/noise.ts';

const LINE = 45, WAIT = 60000, QUIET = 20, LOUD = 55, SHOUT = 90, STEP = 70;
function room(most = 6) {
  const rules = noiseRules(most);
  const hear = (level: number, ms: number) => {
    const events: NoiseEvent[] = [];
    for (let t = 0; t < ms; t += STEP) events.push(...rules.hear(level, LINE, WAIT, STEP));
    return events;
  };
  return { rules, hear };
}
const count = (events: NoiseEvent[], kind: NoiseEvent) => events.filter((e) => e === kind).length;

test('levels run from a still room to a shout and name their dynamic', () => {
  assert.equal(levelOf(0), 0);
  assert.equal(levelOf(NaN), 0);
  assert.equal(levelOf(1), 100);
  assert.ok(levelOf(0.003) < levelOf(0.03));
  assert.deepEqual([0, 20, 40, 60, 80, 100].map(dynamicOf), ['pp', 'p', 'mp', 'mf', 'f', 'ff']);
  assert.ok(smoothed(0, 100, 70) > 100 - smoothed(100, 0, 70), 'rises faster than it falls');
});

test('quiet brings one buddy at once and another each minute, up to six', () => {
  const { rules, hear } = room();
  hear(QUIET, 2500);
  assert.equal(rules.buddies, 1);
  hear(QUIET, 55000);
  assert.equal(rules.buddies, 1);
  hear(QUIET, 6000);
  assert.equal(rules.buddies, 2);
  hear(QUIET, 10 * WAIT);
  assert.equal(rules.buddies, 6);
  assert.equal(rules.next(WAIT), undefined);
});

test('a dropped binder sends nobody away and keeps the minute', () => {
  const { rules, hear } = room();
  hear(QUIET, 40000);
  const before = rules.next(WAIT)!;
  assert.equal(count(hear(SHOUT, 400), 'leave'), 0);
  hear(QUIET, 2000);
  assert.equal(rules.buddies, 1);
  assert.ok(rules.next(WAIT)! < before);
});

test('loud for three seconds sends the newest away, and louder is faster', () => {
  const { rules, hear } = room();
  hear(QUIET, 5 * WAIT);
  assert.equal(rules.buddies, 5);
  const warned = hear(LOUD, 2500);
  assert.deepEqual([count(warned, 'alert'), count(warned, 'leave')], [1, 0]);
  assert.equal(count(hear(LOUD, 800), 'leave'), 1);
  const a = room(), b = room();
  a.hear(QUIET, 5 * WAIT);
  b.hear(QUIET, 5 * WAIT);
  assert.ok(count(b.hear(SHOUT, 5000), 'leave') > count(a.hear(LOUD, 5000), 'leave'));
});

test('talk with short gaps still counts as loud', () => {
  const { hear } = room();
  hear(QUIET, 3 * WAIT);
  const events: NoiseEvent[] = [];
  for (let i = 0; i < 12; i++) events.push(...hear(LOUD, 700), ...hear(QUIET, 210));
  assert.ok(count(events, 'leave') >= 1);
});

for (const seats of [1, 6]) test(`sustained noise empties all ${seats} seats and quiet brings a visitor back`, () => {
  const { rules, hear } = room(seats);
  hear(QUIET, seats * WAIT);
  assert.equal(count(hear(SHOUT, 60000), 'leave'), seats);
  assert.equal(rules.buddies, 0);
  assert.equal(rules.next(WAIT), 2000);
  assert.equal(count(hear(QUIET, 4000), 'arrive'), 1);
  assert.equal(rules.buddies, 1);
});

test('a long unbroken quiet earns toasts and liveliness, and losing a buddy starts it over', () => {
  const { rules, hear } = room();
  assert.equal(count(hear(QUIET, 7 * WAIT), 'toast'), 2);
  assert.equal(rules.lively(WAIT), 1);
  hear(LOUD, 3500);
  assert.equal(rules.streak, 0);
  assert.equal(rules.lively(WAIT), 0);
});

test('boards validate the meter, and the dock shows it without troubling older versions', () => {
  const board = fresh();
  board.items.push({ data: tools.noise.initial(), box: { x: 0, y: 0, w: 0.5, h: 0.5 } });
  assert.equal(validate(structuredClone(board)).items.length, 1);
  for (const change of [{ line: 101 }, { wait: 7 }, { extra: 1 }]) {
    const bad = structuredClone(board) as Board;
    Object.assign(bad.items[0]!.data, change);
    assert.throws(() => validate(bad));
  }
  const library = initialLibrary();
  assert.ok(docked(library).includes('noise'));
  assert.ok(!library.visible.includes('noise'));
  const away = dock(library, docked(library).filter((k) => k !== 'noise'));
  assert.ok(!docked(away).includes('noise'));
});

test('a hidden background is saved only when it is on', () => {
  const board = fresh();
  board.items.push({ box: { x: 0, y: 0, w: 1, h: 1 }, data: { ...tools.noise.initial(), bare: true } });
  assert.deepEqual(validate(JSON.parse(JSON.stringify(board))), board);
  (board.items[0]!.data as { bare: unknown }).bare = false;
  assert.throws(() => validate(board));
});

test('the Advisory starter sets the meter beside a clock over a wide message', () => {
  const template = templates.find((t) => t.name === 'Advisory')!;
  for (const [W, H] of [[1862, 853], [1325, 470], [820, 441], [374, 636]] as const) {
    const board = validate(starter(template, W, H));
    assert.deepEqual(board.cast, [], 'the meter brings the buddies');
    assert.deepEqual(board.items.map((item) => item.data.kind), ['noise', 'timer', 'announcement']);
    if (W < 600) continue;
    const [noise, clock, message] = board.items.map((item) => fit(item, W, H));
    assert(noise!.w > clock!.w && Math.abs(noise!.h - clock!.h) < 1);
    assert(noise!.x + noise!.w < clock!.x && noise!.y + noise!.h < message!.y);
    assert(Math.abs(message!.w - W) < 1 && Math.abs(message!.y + message!.h - H) < 1);
  }
});
