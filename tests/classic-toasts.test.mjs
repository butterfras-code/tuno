// The five Classic super toasts: whole at every moment, and the same buddy from the first frame to the last.
import assert from 'node:assert/strict';
import { test } from 'node:test';

const names = ['uno', 'percy', 'trooper', 'daisy', 'ollie'];
const tags = /<[a-zA-Z][^>]*>[^<]*(?:<\/[^<]*)*/g;
const shape = (tag) => tag.replace(/(?<! id)="[^"]*"/g, '').replace(/>[^<]+/g, '>');
const drawing = (svg) => svg.match(/^\s*<svg[^>]* data-drawing="([^"]+)"/)?.[1];

for (const name of names) {
  const film = await import(`../src/official/shared/ui/classic-pack/toasts/${name}.js`);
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
