import assert from 'node:assert/strict';
import test from 'node:test';
import { HandSensor, type RestedHand } from '../src/shared/input/hand-sensor.ts';

function sensor(t: test.TestContext, need = 3, thumb = need === 4, strings = false) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let now = 0; t.mock.method(performance, 'now', () => now);
  const rested: RestedHand[] = [];
  const hand = new HandSensor({ need, usual: thumb || strings ? 'left' : 'right', strings, ...(thumb ? { thumb: 3 } : {}), size: () => ({ width: 390, height: 844 }), changed() {}, rested: value => rested.push(value) });
  const wait = (ms: number) => { now += ms; t.mock.timers.tick(ms); };
  const land = (...xs: number[]) => xs.forEach((x, i) => { hand.down(i, { x, y: 600 }); wait(30); });
  const lift = (...ids: number[]) => ids.forEach(id => { hand.up(id); wait(20); });
  return { hand, rested, wait, land, lift, xs: () => rested.at(-1)!.points.map(p => p.x) };
}

test('a hand settles when every finger lifts, however unevenly', t => {
  const { hand, rested, wait, land, lift, xs } = sensor(t);
  land(280, 110, 195); wait(400); lift(1, 0); assert.equal(rested.length, 0);
  hand.down(9, { x: 111, y: 602 }); lift(9); // A bounce on the way up.
  lift(2); assert.deepEqual(xs(), [110, 195, 280]); assert.equal(rested[0]!.how, 'rested');
});
test('single taps follow the numbers on screen, so order is never guessed', t => {
  const { hand, wait, land, lift, xs, rested } = sensor(t);
  for (const x of [300, 210, 120]) { assert.equal(hand.next, [300, 210, 120].indexOf(x)); land(x); lift(0); wait(2000); }
  assert.deepEqual(xs(), [300, 210, 120]); assert.equal(rested[0]!.how, 'tapped'); assert.equal(rested[0]!.hand.hand, 'left');
});
test('two fingers and then a third still make a hand, and a whole hand beats earlier taps', t => {
  const { hand, wait, land, lift, xs } = sensor(t);
  land(110, 195); wait(1400); assert.equal(hand.slow, true); lift(0, 1); assert.equal(hand.tapped.length, 2);
  land(280); lift(0); assert.deepEqual(xs(), [110, 195, 280]);
  land(40); lift(0); land(150, 230, 310); lift(0, 1, 2); assert.deepEqual(xs(), [150, 230, 310]);
});
test('a fourth finger asks for a next step and never settles by itself', t => {
  const { hand, rested, wait, land, lift, xs } = sensor(t);
  land(70, 150, 230, 310); assert.equal(hand.trouble, 'extra'); lift(3); wait(300); assert.ok(hand.captured); lift(0, 1, 2); assert.deepEqual(xs(), [70, 150, 230]);
  land(70, 150, 230, 310); for (const id of [0, 1, 2, 3]) hand.up(id); wait(400); assert.equal(rested.length, 1); assert.equal(hand.trouble, 'extra');
});
test('palms and late touches change nothing', t => {
  const { hand, wait, land, lift, xs } = sensor(t);
  hand.down(8, { x: 200, y: 800 }, true); assert.equal(hand.trouble, 'palm');
  land(110, 195, 280); wait(400); hand.down(7, { x: 330, y: 700 }); lift(0, 1, 2); assert.deepEqual(xs(), [110, 195, 280]);
});
test('a phone that takes over keeps every spot it had', t => {
  const { hand, rested, wait, land, lift, xs } = sensor(t);
  land(110, 195); wait(200); hand.up(0, true); hand.up(1, true);
  assert.equal(hand.trouble, 'cancelled'); assert.equal(hand.tapped.length, 2);
  land(280); lift(0); assert.deepEqual(xs(), [110, 195, 280]);
  land(100, 180, 260); wait(400); for (const id of [0, 1, 2]) hand.up(id, true);
  assert.deepEqual(xs(), [100, 180, 260]); assert.equal(rested.at(-1)!.interrupted, true);
});
test('four fingers without a thumb rest together or one at a time', t => {
  const { land, lift, xs, rested, wait } = sensor(t, 4, false);
  land(230, 70, 310, 150); wait(300); lift(2, 0, 1, 3); assert.deepEqual(xs(), [70, 150, 230, 310]); assert.equal(rested[0]!.how, 'rested');
});
test('four single taps keep their numbers, for valves and for strings', t => {
  const { land, lift, xs, rested, wait } = sensor(t, 4, false, true);
  for (const x of [70, 150, 230, 310]) { land(x); lift(0); wait(1000); }
  assert.deepEqual(xs(), [70, 150, 230, 310]); assert.equal(rested[0]!.how, 'tapped'); assert.equal(rested[0]!.hand.hand, 'left');
});
