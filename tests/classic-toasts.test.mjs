// The six Classic super toasts: whole at every moment, and the same buddy from the first frame to the last.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { toasts } from '../src/official/shared/ui/classic-pack/toasts/index.ts';
test('each practice buddy has a Classic super toast', () =>
  assert.deepEqual(Object.keys(toasts), ['Uno', 'Percy', 'Trooper', 'Daisy', 'Ollie', 'Squirrels']));

const tags = /<[a-zA-Z][^>]*>[^<]*(?:<\/[^<]*)*/g;
const shape = (tag) => tag.replace(/(?<! id)="[^"]*"/g, '').replace(/>[^<]+/g, '>');
const drawing = (svg) => svg.match(/^\s*<svg[^>]* data-drawing="([^"]+)"/)?.[1];

for (const [id, film] of Object.entries(toasts)) {
  const name = id.toLowerCase();
  // They are told how much floor shows. The default, a phone and a very wide board.
  const floors = [undefined, 200, 1600];

  test(`${name}: every frame is whole and keeps its parts`, () => {
    for (const half of floors) {
      const shapes = new Map();
      for (let t = 0; t <= film.LENGTH; t += 16) {
        const svg = film.draw(t, half);
        assert.doesNotMatch(svg, /NaN|undefined|Infinity/, `${name} at ${t}`);
        const id = drawing(svg);
        assert.ok(id?.startsWith(`classic/${name}/`), `${name} at ${t} has a name`);
        const now = svg.match(tags).map(shape).join('\n');
        if (!shapes.has(id)) shapes.set(id, now);
        assert.ok(shapes.get(id) === now, `${id} changed shape at ${t}`);
        const ids = [...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
        assert.equal(new Set(ids).size, ids.length, `${name} at ${t} repeats an id`);
      }
    }
  });

  test(`${name}: a frame depends only on its time`, () => {
    const first = film.draw(1234);
    film.draw(film.LENGTH);
    assert.equal(film.draw(1234), first);
  });

  test(`${name}: long enough to enjoy, with a picture for reduced motion`, () => {
    assert.ok(film.LENGTH >= 6000 && film.LENGTH <= 12000);
    assert.ok(film.HELD >= 0 && film.HELD <= film.LENGTH);
    if (film.REVEAL) assert.ok(film.REVEAL < film.LENGTH);
  });
}

// Check in floor coordinates. The return pass flips the dog and shrinks her.
test('Daisy pushes off with the hind foot planted, then lands without slipping on either pass', async () => {
  const { draw } = await import('../src/official/shared/ui/classic-pack/toasts/daisy.js');
  for (const half of [200, 640, 1600]) {
    for (const [start, end] of [[480, 580], [1520, 2880], [3140, 4500]]) {
      let previous, samples = 0;
      for (let t = start; t <= end; t += 8) {
        const svg = draw(t, half);
        const [, x, scale, side] = svg.match(/id="daisy-pass" transform="translate\(([^ ]+) [^)]+\) rotate\(0\) scale\(([^)]+)\) scale\(([^ ]+) 1\)/);
        const [, heel, height, tilt] = svg.match(/id="daisy-near-hind-leg-paw" transform="translate\(([^ ]+) ([^)]+)\) rotate\(([^)]+)\)/);
        if (+height < 277.99 || +tilt !== 0) {
          previous = undefined;
          continue;
        }
        const floor = +x + (+heel - 212) * scale * side;
        if (previous !== undefined) {
          assert.ok(Math.abs(floor - previous) < 0.1, `hind foot slid at ${t} on floor ${half}`);
          samples++;
        }
        previous = floor;
      }
      assert.ok(samples >= 5, `missing contact after ${start} on floor ${half}`);
    }
  }
});

test('Trooper unfolds and settles through the jump instead of swapping out the rear legs at the peak', async () => {
  const { draw } = await import('../src/official/shared/ui/classic-pack/toasts/trooper.js');
  for (const peak of [1100, 7020]) {
    const poses = [peak - 60, peak, peak + 60].map(t => draw(t).match(/id="trooper-foot1" transform="translate\(([^ ]+) ([^)]+)\)/));
    assert.ok(poses.every(Boolean));
    assert.doesNotMatch(draw(peak === 1100 ? 1000 : 7150), /trooper-folded|<g opacity="0\.\d+" transform=/);
    assert.notEqual(poses[0][2], poses[2][2], 'near hind paw changes level through the jump');
    assert.ok(Math.abs(poses[0][2] - poses[1][2]) < 24);
  }
});

test('Percy has the same grip on both sides of the landing', async () => {
  const { draw } = await import('../src/official/shared/ui/classic-pack/toasts/percy.js');
  for (const part of ['pig', 'far-paw', 'near-paw']) {
    const position = new RegExp(`id="percy-${part}" transform="translate\\(([^ ]+) ([^)]+)\\)`);
    const [a, b] = [589, 590].map(t => draw(t).match(position));
    assert.ok(Math.hypot(a[1] - b[1], a[2] - b[2]) < 1, part);
  }
});

test('Percy extends both back feet while rolling onto his back', async () => {
  const { draw } = await import('../src/official/shared/ui/classic-pack/toasts/percy.js');
  // Toe positions at the end of the seated drawing, in the rolling drawing's coordinates.
  for (const [side, startX, startY] of [['near', 348, 183], ['far', 290, 192]]) {
    const leg = new RegExp(`id="percy-${side}-hind-leg" transform="translate\\(([^ ]+) ([^)]+)\\) rotate\\(([^)]+)\\) scale\\(([^)]+)\\)`);
    const foot = new RegExp(`id="percy-${side === 'far' ? 'far-' : ''}hind-paw" transform="translate\\(([^ ]+) ([^)]+)\\)`);
    let x = startX, y = startY;
    for (let t = 590; t <= 958; t += 16) {
      const svg = draw(t);
      const [, hipX, hipY, turn, scale] = svg.match(leg);
      const [, px, py] = svg.match(foot);
      const a = turn * Math.PI / 180;
      const nextX = +hipX + scale * (px * Math.cos(a) - py * Math.sin(a));
      const nextY = +hipY + scale * (px * Math.sin(a) + py * Math.cos(a));
      assert.ok(Math.hypot(nextX - x, nextY - y) < 15, `${side} paw jumped at ${t} ms`);
      if (t === 686) assert.ok(nextY < startY - 24, `${side} paw waited for the roll to end`);
      x = nextX;
      y = nextY;
    }
    assert.ok(Math.hypot(x - startX, y - startY) > 40, `${side} leg stayed folded`);
  }
});
