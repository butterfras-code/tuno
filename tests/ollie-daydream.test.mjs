// Ollie's daydream: he becomes a tiger, roars, and is himself again before he has finished.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cast, dream, HELD, LENGTH, maw, REVEAL } from '../src/official/shared/ui/ollie/dream.js';

/** The tiger's own scale: 1 is Ollie's size. */
const size = (ms) => Number(dream(ms).match(/<g display="[a-z]+"><g transform="translate\([^)]*\) scale\(([\d.]+)\)/)[1]);
const tigerShows = (ms) => /<g display="inline"><g transform="translate/.test(dream(ms));

test('he grows to about twice his size in three puffs and is back in a third of a second', () => {
  assert.equal(size(2000), 1);
  let puffs = 0, rising = false, was = 1;
  for (let t = 2200; t <= 4200; t += 20) {
    const now = size(t);
    if (now > was + 0.01 && !rising) { puffs++; rising = true; }
    if (now < was - 0.001) rising = false;
    was = now;
  }
  assert.equal(puffs, 3);
  assert.ok(Math.abs(size(5000) - 1.93) < 0.02);
  assert.ok(size(6350) > 1.9 && size(6640) === 1);
});

test('someone is always on stage, and he is himself at both ends', () => {
  for (let t = 0; t <= LENGTH; t += 16) assert.ok(cast(t).on || tigerShows(t), `nobody at ${t}`);
  for (const t of [0, 1500, 7000, 9700, LENGTH]) assert.ok(cast(t).on && !tigerShows(t), `himself at ${t}`);
  for (const t of [2600, HELD, 6500]) assert.ok(!cast(t).on && tigerShows(t), `the tiger at ${t}`);
});

test('he goes on roaring with his eyes shut, then looks, then composes himself', () => {
  assert.ok(cast(7200).mouth === 1 && cast(7200).pose.blink === 1);
  assert.ok(cast(8300).pose.blink === 0 && cast(8300).pose.upper > 20, 'his eyes pop open');
  assert.ok(cast(9200).pose.gazeY > 0.5, 'he checks his paws');
  assert.ok(cast(9700).mouth === 0);
});

test('the message comes as his jaw drops, and stays long enough to read', () => {
  assert.ok(REVEAL >= 4980 && REVEAL <= 5100 && REVEAL < HELD);
  assert.ok(LENGTH - REVEAL > 5000);
});

// The collar's lowest point, in the tiger's own units. His chin is at about 250 and the floor at 451.
const lowest = (ms) => {
  const band = dream(ms).match(/<path d="([^"]+)" fill="#83c9e3" opacity="1"/)[1];
  return Math.max(...[...band.matchAll(/ (-?[\d.]+)(?=[LZ])/g)].map(([, y]) => Number(y)));
};
test('his collar stays at his neck from the first puff to the last', () => {
  let was = lowest(2250);
  for (let t = 2250; t < 6700; t += 16) {
    const now = lowest(t);
    // His open jaw presses it down while he roars.
    assert.ok(now < (t > 4980 ? 314 : 298), `${t}: ${now} is his chest`);
    assert.ok(Math.abs(now - was) < 14, `${t}: it jumps from ${was} to ${now}`);
    was = now;
  }
});

test('the tiger wears his collar just below the ruff', () => {
  const low = lowest(4500);
  assert.ok(low > 286 && low < 298, `${low}`);
});

test('a frame depends only on its time, and two open mouths keep their own clips', () => {
  const first = dream(3000);
  dream(6500);
  assert.equal(dream(3000), first);
  assert.match(maw(1, 'a'), /id="a-maw0"/);
  assert.match(maw(0.5, 'b'), /url\(#b-maw1\)/);
});
