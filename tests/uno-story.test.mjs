import { beat as trooperBeat } from '../src/official/shared/ui/trooper/beat.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { beat } from '../src/official/shared/ui/uno/story/beat.js';
import { play } from '../src/official/shared/ui/percy-wrestle.js';
import * as stills from '../src/official/shared/ui/uno/story/stills.js';
import { sound } from './story-drawing.mjs';

test('Every still picture of Storybook Uno is complete', () => {
  const pictures = [
    stills.cardTune(),
    stills.cardNotes(),
    stills.cardDrum(),
    stills.cardGames('<path d="M0 0"/>'),
    stills.resources('<path d="M0 0"/>'),
    stills.picker(),
    stills.basking(),
    stills.underShed(),
    stills.asleep(),
    ...Object.values(stills.badge).map((draw) => draw('<path d="M0 0"/>')),
  ];
  for (const [i, svg] of pictures.entries()) {
    assert.match(svg, /^<svg [^>]*viewBox="/);
    sound(svg, 'picture ' + i);
  }
});

test('the loop of the pig wrestle joins', () => {
  // Leave out paint. A color such as #31e926 would read as a number.
  const numbers = (svg) => svg.replace(/#[0-9a-f]+/g, '').match(/-?\d+(\.\d+)?(e-?\d+)?/g).map(Number);
  const [first, last] = [numbers(play(0, true)), numbers(play(180, true))];
  assert.ok(first.every((value, i) => Math.abs(value - last[i]) < 0.02));
});

// A sitting dog's tail leaves the end of his spine, above his feet. It must not slide along the floor or start under him.
test('the tail stays joined to his back in every metronome mode', () => {
  const start = (svg, id) => {
    const tail = svg.slice(svg.indexOf(`<g id="${id}"`));
    return tail.match(/ d="M(-?[\d.]+) (-?[\d.]+)/).slice(1).map(Number);
  };
  for (const [draw, id] of [
    [beat, 'uno-tail'],
    [trooperBeat, 'trooper-tail'],
  ])
    for (const mode of ['bounce', 'sides', 'edges']) {
      const at = Array.from({ length: 40 }, (_, i) =>
        start(draw({ playing: true, mode, index: Math.floor(i / 20), fraction: (i % 20) / 20 }), id),
      );
      for (const [x, y] of at) assert.ok(y > 720 && y < 845, `${id} ${mode} starts low on his rump, above the floor: ${x} ${y}`);
      const across = at.map(([x]) => x);
      assert.ok(Math.max(...across) - Math.min(...across) < 90, `${id} ${mode} stays at his spine: ${Math.min(...across)} to ${Math.max(...across)}`);
    }
});
