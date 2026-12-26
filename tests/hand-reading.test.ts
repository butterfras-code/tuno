import assert from 'node:assert/strict';
import test from 'node:test';
import { dist, readHand, withoutStray, type XY } from '../src/shared/input/hand-reading.ts';
import { MIN, settleHand } from '../src/shared/input/hand-space.ts';

const tall = { width: 390, height: 844 }, wide = { width: 844, height: 390 };
const at = (...points: [number, number][]): XY[] => points.map(([x, y]) => ({ x, y }));
/** Labels in reading order: left to right, or top to bottom for a side grip. */
const reads = (points: XY[], size = tall, usual: 'left' | 'right' = 'right', thumb?: number, strings = false) => {
  const hand = readHand(points, size, usual, thumb, strings), side = hand.edge === 'left' || hand.edge === 'right';
  return [hand.edge, hand.hand, hand.order.map((touch, i) => ({ label: i === thumb ? 'T' : String(i + 1), k: side ? points[touch]!.y : points[touch]!.x })).sort((a, b) => a.k - b.k).map(item => item.label).join('')].join(' ');
};

test('finger 1 follows the playing hand around the screen, in any landing order (B04)', () => {
  const row = at([110, 640], [195, 610], [280, 635]);
  for (const order of [[0, 1, 2], [2, 0, 1], [1, 2, 0]]) assert.equal(reads(order.map(i => row[i]!)), 'bottom right 123');
  assert.equal(reads(row, tall, 'left'), 'bottom left 321');
  assert.equal(reads(at([290, 400], [276, 480], [290, 560])), 'right right 321');
  assert.equal(reads(at([100, 400], [114, 480], [100, 560])), 'left right 123');
  assert.equal(reads(at([640, 100], [626, 180], [640, 260]), wide), 'right right 321');
  assert.equal(reads(at([190, 640], [215, 560], [290, 505])), 'right right 321', 'a diagonal reach from the lower right');
  // The very middle says nothing about the side, so the usual hand decides.
  for (const usual of ['right', 'left'] as const) assert.match(reads(at([195, 340], [195, 420], [195, 500]), tall, usual), new RegExp(`^${usual} ${usual}`));
});

test('a horn thumb is found by where it sits, and shows which hand it is', () => {
  assert.equal(reads(at([290, 600], [205, 570], [125, 600], [330, 700]), tall, 'left', 3), 'bottom left 321T');
  assert.equal(reads(at([330, 700], [125, 600], [290, 600], [205, 570]), tall, 'left', 3), 'bottom left 321T');
  assert.equal(reads(at([110, 600], [195, 570], [280, 600], [60, 700]), tall, 'left', 3), 'bottom right T123');
  const flat = readHand(at([60, 600], [150, 596], [240, 598], [330, 602]), tall, 'left', 3);
  assert.equal(flat.flat, true, 'four in a row is only a guess'); assert.deepEqual(flat.order, [2, 1, 0, 3]);
});

test('four valves and four string fingers read like three, whatever lands first (B04)', () => {
  const row = at([70, 640], [150, 605], [230, 600], [310, 630]), side = at([300, 300], [284, 380], [286, 460], [310, 540]), left = side.map(p => ({ x: 390 - p.x, y: p.y }));
  for (const order of [[0, 1, 2, 3], [3, 1, 0, 2], [2, 3, 1, 0]]) {
    const land = (points: XY[]) => order.map(i => points[i]!);
    assert.equal(reads(land(row)), 'bottom right 1234'); assert.equal(reads(land(side)), 'right right 4321');
    // Strings use the left hand. Beside the screen the index finger is at the top on either side.
    assert.equal(reads(land(row), tall, 'left', undefined, true), 'bottom left 4321');
    assert.equal(reads(land(side), tall, 'left', undefined, true), 'right left 1234'); assert.equal(reads(land(left), tall, 'left', undefined, true), 'left left 1234');
  }
});

test('one touch far from the hand is a stray, and a neighboring fourth finger is not', () => {
  assert.deepEqual(withoutStray(at([370, 90], [110, 640], [195, 610], [280, 635]), 3), [1, 2, 3]);
  assert.equal(withoutStray(at([70, 600], [150, 600], [230, 600], [310, 600]), 3), undefined);
});

test('valves stay put when they can, and never move without a reason', () => {
  const stage = { left: 0, top: 0, right: 390, bottom: 844 }, up = { x: 0, y: -1 };
  const good = at([110, 640], [195, 610], [280, 635]), kept = settleHand(good, up, stage);
  assert.deepEqual(kept.points, good); assert.deepEqual(kept.moved, [false, false, false]); assert.equal(kept.region.place, 'above');
  const close = settleHand(at([150, 640], [178, 632], [205, 640]), up, stage);
  assert.ok(close.points.every((p, i) => close.points.slice(i + 1).every(q => dist(p, q) >= 51.9)));
  assert.ok(close.points.every((p, i) => dist(p, at([150, 640], [178, 632], [205, 640])[i]!) < 30), 'only as far as needed');
});

test('wherever a hand lands, valves are big enough, on screen and clear of the music', () => {
  for (const [width, height] of [[390, 844], [844, 390], [360, 640], [400, 650], [320, 568], [640, 360]] as const) {
    const stage = { left: 0, top: 0, right: width, bottom: height };
    for (let x = 0; x <= width; x += width / 8) for (let y = 0; y <= height; y += height / 8) for (const f of [{ x: 0, y: -1 }, { x: -1, y: 0 }, { x: 1, y: 0 }, { x: -.7, y: -.7 }]) for (const spread of [[-1, 0, 1], [-1.5, -.5, .5, 1.5]]) {
      const raw = spread.map(i => ({ x: x - f.y * i * 70, y: y + f.x * i * 70 }));
      const { points, size, region } = settleHand(raw, f, stage), where = `${width}x${height} ${x},${y} ${f.x},${f.y}`;
      assert.ok(size >= MIN, where);
      for (const [i, p] of points.entries()) {
        assert.ok(p.x - size / 2 >= 0 && p.y - size / 2 >= 0 && p.x + size / 2 <= width && p.y + size / 2 <= height, `${where} on screen`);
        for (const q of points.slice(i + 1)) assert.ok(dist(p, q) >= MIN, `${where} apart`);
        assert.ok(p.x + size / 2 <= region.left || p.x - size / 2 >= region.right || p.y + size / 2 <= region.top || p.y - size / 2 >= region.bottom, `${where} off the music`);
      }
      assert.ok(region.right - region.left >= 300 && region.bottom - region.top >= 250, `${where} room to read: ${JSON.stringify(region)}`);
    }
  }
});
