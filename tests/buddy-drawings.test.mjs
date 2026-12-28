// Every live Storybook drawing outside the companion hosts, sampled closely enough to catch a piece that shows for a few hundredths of a second.
// tests/buddy-companions.test.mjs does the same for the tuner, tuNotes and Show & Tail.
// The casts come from the contract, so a buddy added to a table is tested here without being named.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { beats } from '../src/official/shared/ui/storybook/beats.ts';
import { drummers } from '../src/official/shared/ui/storybook/drummers.ts';
import { foremen } from '../src/official/shared/ui/storybook/foremen.ts';
import { guards } from '../src/official/shared/ui/storybook/guards.ts';
import { play } from '../src/official/shared/ui/percy-wrestle.js';
import { wiggle, LENGTH } from '../src/official/shared/ui/trooper/wiggle.js';
import { LENGTH as ZOOMIES, zoomies } from '../src/official/shared/ui/daisy/zoomies.js';
import { dream, LENGTH as DAYDREAM } from '../src/official/shared/ui/ollie/dream.js';
import { drawings, nameOf, run, shape, sound } from './story-drawing.mjs';

const pulse = (t, every) => Math.max(0, Math.sin(t / every));
const names = (cast, scene, extra = []) => [...Object.keys(cast).map((id) => `${id.toLowerCase()}/${scene}`), ...extra].sort();

test('each buddy keeps one drawing on the beat, in every mode', () => {
  const seen = drawings();
  for (const [id, beat] of Object.entries(beats))
    for (const mode of ['bounce', 'sides', 'edges'])
      run(seen, `${id} ${mode}`, 2000, (t) =>
        beat({
          playing: t > 200, still: t > 1700, mode, index: Math.floor(t / 500), fraction: (t % 500) / 500,
          accent: pulse(t, 300), tap: pulse(t, 90), look: pulse(t, 200), dial: 60 * Math.sin(t / 300), blink: pulse(t, 60),
        }));
  assert.deepEqual(seen.names(), names(beats, 'beat'));
});

test('each buddy keeps one drawing at the drum', () => {
  const seen = drawings();
  for (const [id, drum] of Object.entries(drummers))
    run(seen, `${id} drum`, 1000, (t) => drum({ left: pulse(t, 60), right: pulse(t, 85), blink: pulse(t, 50) }));
  assert.deepEqual(seen.names(), names(drummers, 'drum'));
});

test('each foreman keeps his shape between any two moods', () => {
  const seen = drawings();
  const moods = ['idle', 'focused', 'anticipate', 'encourage', 'happy', 'excited', 'celebrate'];
  const mix = (a, b, t) => (Array.isArray(b) ? b.map((v, i) => a[i] + (v - a[i]) * t) : a + (b - a) * t);
  for (const [id, { attitude, lively, lasts, foreman }] of Object.entries(foremen))
    for (const was of moods)
      for (const mood of moods) {
        const [from, to] = [attitude(was), attitude(mood)],
          length = lasts?.(mood) ?? 1676;
        run(seen, `${id} ${was} to ${mood}`, was === 'idle' ? length + 260 : 300, (t) =>
          foreman({
            tool: '<path d="M0 0"/>', helmet: '<path d="M0 0"/>', mood, blink: pulse(t, 60),
            pose: Object.fromEntries(Object.keys(to).map((key) => [key, mix(from[key], to[key], Math.min(1, t / 260))])),
            bounce: t < length ? lively(mood) : 0, time: lively(mood) && t < length ? t : 0,
          }));
      }
  assert.deepEqual(seen.names(), names(foremen, 'foreman', ['trooper/foreman/standing']));
});

test('each guard keeps his shapes on watch and on the way home', () => {
  const seen = drawings();
  for (const [id, { guard, leaves, GONE }] of Object.entries(guards)) {
    for (const state of ['tired', 'dizzy', 'joy']) {
      run(seen, `${id} ${state}`, 1500, (t) =>
        guard({
          [state]: 1 - Math.exp(-t / 180), clock: t, glad: state === 'joy' ? t : -1,
          bark: t < 420 ? t : -1, bonk: t > 300 && t < 1200 ? t - 300 : -1,
        }));
      seen.see(guard({ [state]: 1, still: true, glad: state === 'joy' ? 0 : -1 }), `${id} still ${state}`);
    }
    run(seen, `${id} good news`, 9000, (t) => guard({ joy: 1, clock: t, glad: t, bark: t % 2000 < 420 ? t % 2000 : -1 }));
    run(seen, `${id} getting up`, GONE, (t) => leaves(t, 5000 + t).seated);
    run(seen, `${id} going home`, GONE, (t) => leaves(t, 5000 + t).moving);
  }
  assert.deepEqual(seen.names(), names(guards, 'guard', ['daisy/walk', 'trooper/guard/standing', 'trooper/walk', 'uno/trot']));
});

test('the specials keep their shapes too', () => {
  const seen = drawings();
  run(seen, 'wiggle', LENGTH, wiggle);
  run(seen, 'zoomies', ZOOMIES, zoomies);
  run(seen, 'daydream', DAYDREAM, dream);
  run(seen, 'pig wrestle, in frames', 180, (frame) => play(frame, true), 0.25);
  assert.deepEqual(seen.names(), ['daisy/zoomies', 'ollie/daydream', 'percy/wrestle', 'trooper/wiggle', 'trooper/wiggle/standing']);
});

test('Trooper stands and sits in one drawing without crossfading the two poses', () => {
  for (const t of [940, 960, 6430, 6450]) {
    const svg = wiggle(t);
    assert.equal(nameOf(svg), 'trooper/wiggle/standing');
    assert.equal(svg.match(/id="[^"]*trooper-head"/g)?.length, 1);
    assert.doesNotMatch(svg, /trooper-seated-/);
    sound(svg, `Trooper unfolding at ${t}`);
  }
});

test('a mistake in a drawing is caught, nesting included', () => {
  const good = '<svg data-drawing="a"><g id="x"><path d="M0"/></g><g id="y"></g></svg>';
  const mistakes = {
    'moved to another group': '<svg data-drawing="a"><g id="x"></g><path d="M0"/><g id="y"></g></svg>',
    'nested one deeper': '<svg data-drawing="a"><g id="x"><path d="M0"/><g id="y"></g></g></svg>',
    'left out': '<svg data-drawing="a"><g id="x"></g><g id="y"></g></svg>',
    'another attribute': '<svg data-drawing="a"><g id="x"><path d="M0" opacity="1"/></g><g id="y"></g></svg>',
    'another id': '<svg data-drawing="a"><g id="x"><path d="M0"/></g><g id="z"></g></svg>',
  };
  for (const [what, bad] of Object.entries(mistakes)) {
    const seen = drawings();
    seen.see(good, 'first');
    assert.throws(() => seen.see(bad, 'second'), /two shapes/, what);
  }
  assert.throws(() => drawings().see('<svg><g></g></svg>', 'unnamed'), /needs a data-drawing name/);
  assert.equal(shape(good), shape(good.replace('M0', 'M9 9')), 'moving is not a new shape');
  assert.equal(nameOf(good), 'a');
});
