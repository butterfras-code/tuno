import assert from 'node:assert/strict';
import { test } from 'node:test';
import { perform, picture, state, asleep } from '../src/official/shared/ui/trooper/acting.js';
import { beat } from '../src/official/shared/ui/trooper/beat.js';
import { drummer } from '../src/official/shared/ui/trooper/drum.js';
import { attitude, foreman, lasts } from '../src/official/shared/ui/trooper/foreman.js';
import { guard, leaves, GONE } from '../src/official/shared/ui/trooper/guard.js';
import { wiggle, LENGTH } from '../src/official/shared/ui/trooper/wiggle.js';
import * as stills from '../src/official/shared/ui/trooper/stills.js';

// The live drawings patch attributes in place. He changes drawing when he lies down, stands or walks, and the
// actor starts over there. Everywhere else the elements and their attributes have to stay the same.
const shape = (svg) =>
  [...svg.matchAll(/<([a-zA-Z]+)([^>]*)>/g)]
    .map(([, name, attributes]) => name + ' ' + [...attributes.matchAll(/([\w:-]+)="/g)].map(([, key]) => key).join(' '))
    .join('\n');
function sound(name, frames, drawings) {
  const shapes = new Set();
  for (const [i, frame] of frames.entries()) {
    assert.doesNotMatch(frame, /NaN|undefined|Infinity/, `${name} ${i}`);
    const ids = [...frame.matchAll(/ id="([^"]+)"/g)].map(([, id]) => id);
    assert.equal(new Set(ids).size, ids.length, `${name} ${i} ids are unique`);
    for (const [, id] of frame.matchAll(/url\(#([^)]+)\)/g)) assert.ok(ids.includes(id), `${name} ${i} missing paint ${id}`);
    shapes.add(shape(frame));
  }
  assert.ok(shapes.size <= drawings, `${name} uses ${shapes.size} drawings`);
  // Two drawings with as many elements as each other could be patched into one another by mistake.
  const counts = [...shapes].map((s) => s.split('\n').length);
  assert.equal(new Set(counts).size, counts.length, `${name} drawings can be told apart: ${counts}`);
}
const steps = (n, fn) => Array.from({ length: n }, (_, i) => fn(i / (n - 1)));

test('Storybook Trooper is a sound drawing at every moment of every live scene', () => {
  const call = { duration: 600, contact: 333, lead: 0, raised: 1, quiet: false };
  const cues = [];
  for (const from of [asleep, state('rest'), state('beg'), state('happy')])
    for (const value of ['sleep', 'rest', 'wag', 'beg', 'catch', 'happy', 'idle'])
      for (const long of [false, true]) {
        const story = perform({ ...call, value, long, from, reward: long ? undefined : { duration: 450 } });
        const end = Math.min(story.end, 61000);
        cues.push(...steps(value === 'idle' ? 61 : 23, (t) => picture(story.at(t * end).pose, '0 0 1 1')));
      }
  // tuNotes keeps its own node inside his head, so this one can never start over.
  sound('performer', cues, 1);
  sound(
    'metronome',
    ['bounce', 'sides', 'edges'].flatMap((mode) =>
      steps(21, (t) =>
        beat({ playing: t > 0, mode, index: Math.floor(t * 4), fraction: (t * 4) % 1, accent: t, tap: t, look: t, dial: 60 * t }),
      ),
    ),
    1,
  );
  sound('drummer', steps(21, (t) => drummer({ left: t, right: 1 - t, blink: t })), 1);
  sound(
    'guard',
    steps(41, (t) =>
      guard({ clock: 4000 * t, tired: t, dizzy: 1 - t, joy: t, bark: t < 0.5 ? 800 * t : -1, bonk: t < 0.5 ? -1 : 900 * t }),
    ),
    1,
  );
  const going = steps(60, (t) => leaves(t * (GONE - 1), 3000 * t));
  sound('going home, seated', going.map((frame) => frame.seated), 2);
  sound('going home, walking', going.map((frame) => frame.moving), 3);
  sound('wiggle', steps(80, (t) => wiggle(t * LENGTH)), 3);
  sound(
    'foreman',
    ['idle', 'focused', 'anticipate', 'encourage', 'happy', 'excited', 'celebrate'].flatMap((mood) =>
      steps(9, (t) =>
        foreman({ tool: '<path d="M0 0"/>', helmet: '<path d="M0 0"/>', pose: attitude(mood), mood, bounce: t, time: lasts(mood) * t, blink: t }),
      ),
    ),
    3,
  );
  sound('stills', Object.values(stills).map((draw) => draw()), 3);
});

test('Trooper settles from every cue, and his treat lands once', () => {
  for (const value of ['sleep', 'rest', 'wag', 'beg', 'catch', 'happy']) {
    const story = perform({ duration: 600, contact: 333, lead: 0, raised: 1, quiet: false, value, long: true, from: state('rest') });
    assert.ok(Number.isFinite(story.end), value);
    const flights = steps(120, (t) => story.at(t * story.end).flight);
    if (value !== 'catch') assert.ok(flights.every((f) => f === -1), value + ' throws nothing');
    else {
      assert.ok(flights.every((f, i) => f >= (flights[i - 1] ?? 0)), 'his treat never turns back');
      assert.equal(flights.at(-1), 1);
    }
  }
});

// UnoMet draws its own tail, and once lost his far hind leg with the resting one.
test('Trooper has all four legs in every sitting scene', () => {
  const legs = ['leg-near', 'leg-far', 'haunch-near', 'hind-far'];
  const scenes = {
    sitting: stills.welcome(),
    guarding: guard({}),
    'on site': foreman({ tool: '', helmet: '' }),
    ...Object.fromEntries(['bounce', 'sides', 'edges'].map((mode) => [mode, beat({ playing: true, mode, fraction: 0.3 })])),
  };
  for (const [name, svg] of Object.entries(scenes))
    for (const leg of legs) assert.ok(svg.includes(`id="trooper-${leg}"`), `${name} is missing ${leg}`);
});

test('his side wag whips across the floor from one side of him to the other', () => {
  const tail = (index, fraction) => {
    const svg = beat({ playing: true, mode: 'sides', index, fraction });
    const d = svg.slice(svg.indexOf('<g id="trooper-tail"')).match(/ d="([^"]+)"/)[1].match(/-?[\d.]+/g).map(Number);
    return { x: d.filter((_, i) => i % 2 === 0), y: d.filter((_, i) => i % 2) };
  };
  assert.ok(Math.max(...tail(0, 0).x) > 860, 'on one beat it reaches out past his haunch');
  assert.ok(Math.min(...tail(1, 0).x) < 110, 'on the next it shows past his far front leg');
  for (let i = 0; i < 40; i++) assert.ok(Math.min(...tail(Math.floor(i / 20), (i % 20) / 20).y) > 690, `it stays down on the floor (${i})`);
});
