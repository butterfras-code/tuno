// Reads a story drawing the way the live host has to: one name, one shape.
import assert from 'node:assert/strict';

export const nameOf = (svg) => svg.match(/^<svg [^>]*?data-drawing="([^"]+)"/)?.[1];
/** Every element with its id, its attribute names and where it closes, so a piece nested differently shows too. */
export const shape = (svg) => svg.replace(/(?<! id)="[^"]*"/g, '').replace(/>[^<]+/g, '>');

/** Paint that exists, ids used once, and no broken numbers. */
export function sound(svg, where) {
  assert.doesNotMatch(svg, /NaN|undefined|Infinity/, where);
  const ids = [...svg.matchAll(/ id="([^"]+)"/g)].map(([, id]) => id);
  assert.equal(new Set(ids).size, ids.length, `${where}: ids are unique`);
  for (const [, id] of svg.matchAll(/url\(#([^)]+)\)/g)) assert.ok(ids.includes(id), `${where}: missing paint ${id}`);
}

/** Collects frames from every scene. The first frame of a name sets the shape that every other one must have. */
export function drawings() {
  const known = new Map();
  return {
    names: () => [...known.keys()].sort(),
    see(svg, where) {
      const name = nameOf(svg);
      assert.ok(name, `${where}: a live drawing needs a data-drawing name`);
      const now = shape(svg),
        first = known.get(name);
      if (!first) {
        sound(svg, where);
        known.set(name, { shape: now, where });
      } else if (first.shape !== now) {
        const [a, b] = [first.shape, now].map((s) => s.split('<'));
        const at = b.findIndex((line, i) => line !== a[i]);
        assert.fail(`"${name}" has two shapes. ${first.where}: ${a[at]}. ${where}: ${b[at]} (tag ${at}). Hide a piece, never leave it out.`);
      }
      assert.ok(!/NaN|undefined|Infinity/.test(svg), `${where}: broken number`);
    },
  };
}

/** One frame of a 60 Hz screen. Nothing a student could see falls between two samples. */
export const FRAME_MS = 16;
export function run(seen, where, end, frame, step = FRAME_MS) {
  for (let t = 0; t <= end; t += step) seen.see(frame(t), `${where} at ${t}`);
}
