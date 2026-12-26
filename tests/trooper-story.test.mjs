import assert from 'node:assert/strict';
import { test } from 'node:test';
import { perform, state } from '../src/official/shared/ui/trooper/acting.js';
import { beat } from '../src/official/shared/ui/trooper/beat.js';
import { foreman } from '../src/official/shared/ui/trooper/foreman.js';
import { guard } from '../src/official/shared/ui/trooper/guard.js';
import * as stills from '../src/official/shared/ui/trooper/stills.js';
import { sound } from './story-drawing.mjs';

const steps = (n, fn) => Array.from({ length: n }, (_, i) => fn(i / (n - 1)));

test('Every still picture of Storybook Trooper is complete', () => {
  for (const [name, draw] of Object.entries(stills)) sound(draw(), name);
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
