import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blankAnswer } from './legacy/count-evaluation.ts';
import { passageGrid } from './legacy/count-passage.ts';
import { derivePassage } from './score-test-support.ts';
import { defaultGeneration, generateExercise as generateScore, generationIssue, ingredients } from '../src/apps/count-writing/generation.ts';
import { meterPolicy, meters, syncopated } from '../src/apps/count-writing/meter.ts';
import { readableRestPlacement } from '../src/apps/count-writing/notation-policy.ts';
import { compare } from '../src/music/fraction.ts';

const generateExercise = (...args: Parameters<typeof generateScore>) => generateScore(...args).measures;
function seeded(seed: number) { return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; }; }
// The original eight ingredients occupy the low byte. Exercise empty and single
// pools, pitched/rest-only pools, matched note/rest pairs and mixed pools locally.
const sampledMasks = [0, 1, 2, 4, 8, 16, 32, 64, 128, 0x0f, 0xf0, 0x11, 0x22, 0x44, 0x88, 0x55, 0xaa, 0xff];
const masks = process.env.TUNO_EXHAUSTIVE_GENERATION === '1'
  ? Array.from({ length: 256 }, (_, mask) => mask)
  : sampledMasks;
const ingredientKeys = ingredients.map((ingredient) => {
  const { id: _id, tieNext: _tie, ...expected } = ingredient.event;
  return JSON.stringify(expected);
});

export type SweepMeter = (typeof meters)[number];

/** Runs the bounded and exact rhythm-generation sweep for a single meter across all subsets and modes. */
export function testMeterSweep(meter: SweepMeter) {
  test(`${meter} meter, lengths and pattern modes are bounded and exact across ${masks.length} ingredient subsets`, () => {
    assert.deepEqual(defaultGeneration().meters, ['4/4']);
    assert.equal(defaultGeneration().measures, 2);
    const policy = meterPolicy(meter);
    const size = meter === '2/4' ? 4 : meter === '4/4' ? 8 : 6;
    for (const mask of masks) {
      const selectedIndices = ingredients.flatMap((_, i) => (mask & (1 << i)) ? [i] : []);
      const selectedIds = selectedIndices.map(i => ingredients[i]!.id);
      const selectedKeys = new Set(selectedIndices.map(i => ingredientKeys[i]!));
      for (const allowUnintuitiveNotation of [false, true]) {
        for (const measures of [1, 2, 3, 4]) {
          const offsets = Array.from({ length: measures }, (_, i) => i * size);
          for (const mode of [0, 1, 2, 3]) {
            const settings = { meters: [meter], measures, ingredients: selectedIds, ties: !!(mode & 1), syncopation: !!(mode & 2), allowUnintuitiveNotation };
            if (generationIssue(settings)) { assert.throws(() => generateExercise(settings, seeded(mask))); continue; }
            const source = generateExercise(settings, seeded(mask + measures));
            assert.deepEqual(source, generateExercise(settings, seeded(mask + measures)));
            const derived = derivePassage(source), grid = passageGrid(source);
            assert.deepEqual(grid.offsets, offsets);
            assert.equal(grid.slots.length, size * measures);
            source.forEach((bar, i) => {
              assert.equal(compare(derived.measures[i]!.length, policy.length), 0);
              assert.equal(blankAnswer(bar).symbols.length, size);
              assert.equal(grid.grids[i]!.slots[0]!.symbol, '1');
              derived.measures[i]!.events.forEach(e => {
                const { id: _id, tieNext: _, ...mods } = e.written;
                assert.ok(selectedKeys.has(JSON.stringify(mods)));
                assert.ok(allowUnintuitiveNotation || readableRestPlacement(e.written, e.start, meter));
              });
            });
            const perBar = Array<number>(measures).fill(0);
            derived.attacks.forEach(a => { if (syncopated(a.start, a.duration, policy.pulse)) perBar[a.sources[0]!.measure]!++; });
            assert.ok(perBar.every(n => n <= (settings.syncopation ? 1 : 0)));
            assert.ok(derived.attacks.filter(a => a.sources.length > 1).length <= (settings.ties ? 1 : 0));
          }
        }
      }
    }
  });
}
