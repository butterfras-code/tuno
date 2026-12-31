import assert from 'node:assert/strict';
import test from 'node:test';
import { fitPartials, PARTIAL_HEADING, readReach } from '../src/apps/tunotes/engine/partial-fit.ts';

const screen = { width: 390, height: 844 }, area = { left: 8, top: 60, width: 374, height: 600 };

test('a reach reads the same swiped up or down, and a tap is not one', () => {
  const up = readReach([[300, 600], [320, 300]], screen);
  assert.deepEqual(up, readReach([[320, 300], [300, 600]], screen));
  assert.equal(readReach([[300, 600], [310, 580]], screen), undefined);
});

test('the rail stays in its area, apart from the music, wherever the hand reached', () => {
  const small = { left: 8, top: 60, width: 260, height: 170 };
  for (const space of [area, small]) for (const side of ['left', 'right'] as const) for (const x of [undefined, 0, .3, .5, .8, 1]) for (const [top, bottom] of [[0, .2], [.3, .7], [.8, 1], [0, 1]] as const) {
    const { rail, reading, ...fit } = fitPartials(space, side, screen, x === undefined ? undefined : { x, top, bottom });
    assert.ok(rail.left >= space.left - .01 && rail.left + rail.width <= space.left + space.width + .01);
    assert.ok(rail.top >= space.top + PARTIAL_HEADING - .01 && rail.top + rail.height <= space.top + space.height + .01);
    assert.ok(reading.width >= 180, 'room for the music');
    assert.ok(fit.side === 'left' ? rail.left + rail.width <= reading.left + .01 : reading.left + reading.width <= rail.left + .01);
    if (x === undefined) assert.equal(fit.side, side);
  }
});

test('a comfortable reach is kept as swiped', () => {
  const { side, rail } = fitPartials(area, 'left', screen, readReach([[330, 560], [330, 260]], screen));
  assert.equal(side, 'right');
  assert.deepEqual([rail.left + rail.width / 2, rail.top, rail.height].map(Math.round), [330, 260, 300]);
});
