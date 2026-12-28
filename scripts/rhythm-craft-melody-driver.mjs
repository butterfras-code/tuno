// Plays melodic Rhythm Craft with a real pointer, reading the puzzle only from the drawn blueprint.
import assert from 'node:assert/strict';

/** B♭ trumpet, written C4–C5 in C major, as tuNotes saves it. */
export const trumpet = {"expansionPools": [["B3"], ["D5"], ["A3"], ["E5"], ["G3"], ["F5"], ["F♯3"], ["G5"], ["A5"], ["B5"], ["C6"]], "source": {"id": "trumpet-bb-one-octave", "name": "B♭ Trumpet — 1 octave", "clef": "treble", "range": ["C4", "C5"], "content": "lines-and-spaces", "key": {"tonic": {"letter": "C", "accidental": 0, "octave": 4}, "fifths": 0, "mode": "major"}, "exactRange": true, "accidentals": "key-only", "instrument": "trumpet-bb", "expansion": ["F#3", "C6"]}, "pool": ["C4", "D4", "E4", "F4", "G4", "A4", "B4", "C5"], "adaptive": false, "showKeySignature": true};
export const LOW = 60;                                  // Written C4, the bottom of the range.
const WHITE = [0, 2, 4, 5, 7, 9, 11, 12];         // Half steps above C4, in staff order.
const TYPES = { 16: ['whole', 0], 12: ['half', 1], 8: ['half', 0], 6: ['quarter', 1], 4: ['quarter', 0], 3: ['eighth', 1], 2: ['eighth', 0], 1: ['16th', 0] };

/** Onset, length and staff step of every block, from its drawn position. */
export async function target(page) {
  const drawn = await page.evaluate(() => {
    const svg = document.querySelector('.rc-blueprint-svg');
    return { unit: +svg.dataset.unit, base: Math.max(...[...svg.querySelectorAll('.rc-bp-pitch-notch')].map(l => +l.getAttribute('y1'))),
      meter: document.querySelector('.rc-stage-meta').textContent.split(' ')[0].split('/').map(Number),
      blocks: [...svg.querySelectorAll('[data-bp-kind]')].map(g => ({ kind: g.dataset.bpKind, measure: +g.dataset.bpMeasure, x: +g.dataset.bpX, w: +g.dataset.bpW, y: +g.dataset.bpY, h: +g.dataset.bpH })) };
  });
  const bar = drawn.meter[0] * 16 / drawn.meter[1];
  return drawn.blocks.map(b => {
    const from = (b.x - 64 - b.measure * 436) / 420 * bar, start = Math.round(from), length = Math.round(from + b.w / 420 * bar) - start;
    const height = b.kind === 'note' ? (drawn.base - b.y) / drawn.unit : 0, half = Math.round(height);
    if (b.kind === 'note') {
      assert.ok(Math.abs(height - half) < 0.02 && WHITE.includes(half), `a block sits a whole number of half steps up: ${height}`);
      assert.ok(Math.abs(b.h / drawn.unit - 2) < 0.02, 'a block is two half steps tall at every volume');
    }
    return { ...b, bar, start, half, step: WHITE.indexOf(half) - 2, type: TYPES[length][0] };
  });
}
/** A point on the staff: sixteenths from the barline, and staff steps from the bottom line. */
export const point = (page, { measure, start, bar, step }) => page.evaluate(([m, s, b, p]) => {
  const svg = document.querySelector('.rc-notation-svg'), r = svg.getBoundingClientRect(), view = svg.viewBox.baseVal, k = r.width / view.width;
  const bottom = Math.max(...[...svg.querySelectorAll('.rc-staff-line')].map(l => +l.getAttribute('y1')));
  return { x: r.left + (64 + m * 436 + (s + 0.35) * 420 / b - view.x) * k, y: r.top + (bottom - p * 7) * k, step: 7 * k };
}, [measure, start, bar, step]);
export async function pull(page, from, to) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 10 });
  await page.mouse.up();
}
export const middle = async locator => { const b = await locator.boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
export async function place(page, item) {
  await pull(page, await middle(page.locator(`[data-piece-key="${item.kind}:${item.type}"]`)), await point(page, item.kind === 'note' ? item : { ...item, step: 4 }));
}
