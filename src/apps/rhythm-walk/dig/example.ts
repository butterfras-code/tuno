import { add, compare, fraction } from '../../../music/fraction.ts';
import { duration, note, score } from '../../../music/measure.ts';
import type { RhythmEvent, RhythmMeasure } from '../../../music/measure.ts';
import type { RhythmScore } from '../../../music/score.ts';
import { countingExample } from '../shared/counting-example.ts';
import { exampleChoices } from '../shared/generation.ts';
import type { GenerationSettings } from '../shared/generation.ts';
import type { CountMeter } from '../shared/meter.ts';

const same = (a: RhythmEvent, b: RhythmEvent) => a.kind === b.kind && a.type === b.type && (a.dots ?? 0) === (b.dots ?? 0) && Boolean(a.timeModification) === Boolean(b.timeModification);
/** Whether the level itself could write this bar. */
function writable(settings: GenerationSettings, { meter, notes }: RhythmMeasure, bar: number): boolean {
  const choices = exampleChoices(settings, meter.join('/') as CountMeter);
  const from = (index: number, position: ReturnType<typeof fraction>, used: number): boolean => index === notes.length ||
    choices(position, used, bar).some(({ events, length, sync }) => events.every((e, i) => notes[index + i] && same(e, notes[index + i]!)) &&
      from(index + events.length, add(position, length), used + sync));
  return from(0, fraction(0), 0);
}
/** The shared worked example. Where the level uses dotted quarters and the example has none, one opens its last bar,
 * because the dotted choice is a common reason to change the counting. */
export function digExample(settings: GenerationSettings): RhythmScore {
  const { source } = countingExample(settings), bars = source.measures;
  if (!settings.ingredients.includes('dotted-quarter') || bars.some(b => b.meter[1] === 8 || b.notes.some(n => n.dots && n.type === 'quarter'))) return source;
  const last = bars.at(-1)!, half = fraction(1, 2);
  const free = last.notes.filter((n, i) => n.kind !== 'rest' && !n.dots && !n.timeModification && !n.tieNext && !last.notes[i - 1]?.tieNext && ['quarter', 'eighth', 'half'].includes(n.type));
  for (const order of [['quarter', 'eighth'], ['eighth', 'quarter'], ['half']]) {
    const spare = new Set<RhythmEvent>(); let sum = fraction(0);
    for (const n of order.flatMap(type => free.filter(f => f.type === type))) {
      const next = add(sum, duration(n));
      if (compare(next, half) <= 0) { spare.add(n); sum = next; }
    }
    if (compare(sum, half)) continue;
    const bar = { meter: last.meter, notes: [note('quarter', { dots: 1 }), note('eighth'), ...last.notes.filter(n => !spare.has(n))] };
    if (writable(settings, bar, 1)) return score([...bars.slice(0, -1), bar]);
  }
  return source;
}
