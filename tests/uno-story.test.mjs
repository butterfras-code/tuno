import { beat as trooperBeat } from '../src/official/shared/ui/trooper/beat.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { perform, picture, state, asleep } from '../src/official/shared/ui/uno/story/acting.js';
import { beat } from '../src/official/shared/ui/uno/story/beat.js';
import { drummer } from '../src/official/shared/ui/uno/story/drum.js';
import { attitude, foreman } from '../src/official/shared/ui/uno/story/foreman.js';
import { guard } from '../src/official/shared/ui/uno/story/guard.js';
import { trot } from '../src/official/shared/ui/uno/story/trot.js';
import { play } from '../src/official/shared/ui/percy-wrestle.js';
import * as stills from '../src/official/shared/ui/uno/story/stills.js';

// The live drawings patch attributes in place. Every frame needs the same elements in the same order,
// carrying the same attributes, or a node would keep a value from an earlier pose.
const shape = (svg) =>
  [...svg.matchAll(/<([a-zA-Z]+)([^>]*)>/g)].map(
    ([, name, attributes]) =>
      name + ' ' + [...attributes.matchAll(/([\w:-]+)="/g)].map(([, key]) => key).join(' '),
  );
function steady(name, frames) {
  const expected = shape(frames[0]);
  for (const [i, frame] of frames.entries()) {
    assert.doesNotMatch(frame, /NaN|undefined|Infinity/, `${name} ${i}`);
    assert.deepEqual(shape(frame), expected, `${name} ${i}`);
  }
}
const steps = (n, fn) => Array.from({ length: n }, (_, i) => fn(i / (n - 1)));

test('Storybook Uno keeps one set of elements in every live drawing', () => {
  const call = { duration: 600, contact: 333, lead: 0, raised: 1, quiet: false };
  const cues = [];
  for (const from of [asleep, state('rest'), state('beg'), state('happy')]) {
    for (const value of ['sleep', 'rest', 'wag', 'beg', 'catch', 'happy', 'idle'])
      for (const long of [false, true]) {
        const story = perform({ ...call, value, long, from, reward: long ? undefined : { duration: 450 } });
        const end = Math.min(story.end, 61000);
        cues.push(...steps(value === 'idle' ? 61 : 23, (t) => picture(story.at(t * end).pose, '0 0 1 1')));
      }
  }
  steady('performer', cues);
  steady(
    'metronome',
    ['bounce', 'sides', 'edges'].flatMap((mode) =>
      steps(21, (t) =>
        beat({
          playing: t > 0,
          mode,
          index: Math.floor(t * 4),
          fraction: (t * 4) % 1,
          accent: t,
          tap: t,
          look: t,
          dial: 60 * t,
        }),
      ),
    ),
  );
  steady(
    'drummer',
    steps(21, (t) => drummer({ left: t, right: 1 - t, blink: t })),
  );
  steady(
    'guard',
    steps(41, (t) =>
      guard({
        clock: 4000 * t,
        tired: t,
        dizzy: 1 - t,
        joy: t,
        bark: t < 0.5 ? 800 * t : -1,
        bonk: t < 0.5 ? -1 : 900 * t,
      }),
    ),
  );
  steady(
    'trot',
    steps(41, (t) => trot(t * 2000, { run: t, sit: 1 - t })),
  );
  steady(
    'foreman',
    ['idle', 'focused', 'anticipate', 'encourage', 'happy', 'excited', 'celebrate'].flatMap((mood) =>
      steps(5, (t) =>
        foreman({
          tool: '<path d="M0 0"/>',
          helmet: '<path d="M0 0"/>',
          pose: attitude(mood),
          bounce: t,
          time: 900 * t,
          blink: t,
        }),
      ),
    ),
  );
});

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
  for (const svg of pictures) {
    assert.match(svg, /^<svg [^>]*viewBox="/);
    assert.doesNotMatch(svg, /NaN|undefined|Infinity/);
    const ids = [...svg.matchAll(/ id="([^"]+)"/g)].map(([, id]) => id);
    assert.equal(new Set(ids).size, ids.length, 'ids are unique');
    for (const [, id] of svg.matchAll(/url\(#([^)]+)\)/g)) assert.ok(ids.includes(id), 'missing paint ' + id);
  }
});

test('Percy keeps one set of elements through his whole pig wrestle, and the loop joins', () => {
  steady('percy', Array.from({ length: 361 }, (_, i) => play(i / 2, true)));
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
