// Steph, Carl and the other squirrels on the branch in Yard Guard.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PAINT } from '../src/official/shared/ui/squirrels/design.js';
import { perched } from '../src/official/shared/ui/squirrels/perch.js';
import { strangers } from '../src/official/shared/ui/squirrels/stranger.js';

const picture = (who, ...pose) => (who === 'stranger' ? strangers(...pose) : perched(who, ...pose));
const every = ['steph', 'carl', 'stranger'].flatMap((who) => [0, 0.5, 1].flatMap((reach) => [false, true].map((heavy) => [who, reach, heavy])));
const shape = (svg, part) => svg.match(new RegExp(`data-part="${part}"[^]*?<path d="([^"]+)"`))[1];

test('every pose is one complete drawing, with ids of its own', () => {
  for (const [who, reach, heavy] of every) {
    const svg = picture(who, reach, heavy), where = `${who} ${reach} ${heavy}`;
    assert.ok(!/NaN|undefined/.test(svg), where);
    const ids = [...svg.matchAll(/\sid="([^"]+)"/g)].map(([, id]) => id);
    assert.equal(new Set(ids).size, ids.length, where);
    for (const [, id] of svg.matchAll(/(?:url\(|href=")#([^)"]+)/g)) assert.ok(ids.includes(id), `${where}: ${id}`);
  }
});

test('they differ in ears, tail and coat, so color is not the only clue', () => {
  const [steph, carl] = ['steph', 'carl'].map((who) => perched(who));
  for (const part of ['ear-near', 'tail']) assert.notEqual(shape(steph, part), shape(carl, part), part);
  assert.ok(steph.includes(PAINT.steph.coat) && !steph.includes(PAINT.carl.coat));
  assert.ok(carl.includes(PAINT.carl.coat) && !carl.includes(PAINT.steph.coat));
});

test('letting go looks different from holding on', () => {
  for (const who of ['steph', 'carl', 'stranger']) for (const heavy of [false, true]) assert.notEqual(picture(who, 0, heavy), picture(who, 1, heavy));
});

test('a later squirrel shares no outline or coat with Steph or Carl', () => {
  const outlines = (svg) => new Set([...svg.matchAll(/<path d="([^"]+)"/g)].map(([, d]) => d));
  const stranger = strangers();
  for (const who of ['steph', 'carl']) {
    const known = outlines(perched(who));
    assert.ok(![...outlines(stranger)].some((d) => known.has(d)), who);
    assert.ok(!stranger.includes(PAINT[who].coat), who);
  }
});

// The actors need a browser to paint, so read which picture each arrival asks for.
test('Steph and Carl come once each, and everyone after them is the plain squirrel', async () => {
  const asked = new Map(), drawn = [];
  const saved = { Image: globalThis.Image, Path2D: globalThis.Path2D, document: globalThis.document };
  globalThis.Path2D = class {};
  globalThis.Image = class { complete = true; naturalWidth = 1; };
  globalThis.document = { createElement: () => ({ getContext() { return { drawImage: (picture) => asked.set(this, picture.src) }; } }) };
  try {
    const { createYardActors } = await import('../src/official/apps/tunotes/ui/yard-guard-actors.ts');
    const actors = createYardActors();
    const brush = { getTransform: () => ({ a: 1, b: 0 }), drawImage: (canvas) => drawn.push(asked.get(canvas)) };
    for (let index = 0; index < 10; index++) actors.squirrel(brush, 0, false, index);
  } finally {
    Object.assign(globalThis, saved);
  }
  const src = (svg) => 'data:image/svg+xml,' + encodeURIComponent(svg);
  assert.deepEqual(drawn, [src(perched('steph', 0, false)), src(perched('carl', 0, false)), ...Array(8).fill(src(strangers(0, false)))]);
});
