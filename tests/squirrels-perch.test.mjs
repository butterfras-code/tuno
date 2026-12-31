// Steph and Carl on the branch in Yard Guard.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PAINT } from '../src/official/shared/ui/squirrels/design.js';
import { perched } from '../src/official/shared/ui/squirrels/perch.js';

const every = ['steph', 'carl'].flatMap((who) => [0, 0.5, 1].flatMap((reach) => [false, true].map((heavy) => [who, reach, heavy])));
const shape = (svg, part) => svg.match(new RegExp(`data-part="${part}"[^]*?<path d="([^"]+)"`))[1];

test('every pose is one complete drawing, with ids of its own', () => {
  for (const [who, reach, heavy] of every) {
    const svg = perched(who, reach, heavy), where = `${who} ${reach} ${heavy}`;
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
  for (const who of ['steph', 'carl']) for (const heavy of [false, true]) assert.notEqual(perched(who, 0, heavy), perched(who, 1, heavy));
});
