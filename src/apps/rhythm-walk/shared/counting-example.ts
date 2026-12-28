import { add, compare, divide, fraction, multiply } from '../../../music/fraction.ts';
import type { Fraction } from '../../../music/fraction.ts';
import { deriveMeasure, duration, score } from '../../../music/measure.ts';
import type { RhythmEvent, RhythmMeasure } from '../../../music/measure.ts';
import { normalizeAnswer } from '../../../music/counting/answer.ts';
import type { CountingPlan } from '../../../music/counting/plan.ts';
import { displayCount } from '../../count-writing/input.ts';
import { exampleChoices, selectedMeters } from './generation.ts';
import type { GenerationSettings } from './generation.ts';
import { meterPolicy, syncopated } from './meter.ts';

export function modelAnswer(plan: CountingPlan) {
  return normalizeAnswer(plan, {
    counts: Object.fromEntries(plan.counts.map(c => [c.id, c.expectedToken])),
    units: Object.fromEntries(plan.units.map(u => [u.id, { restMarked: u.expectedRest, durationIndicated: u.durationApplicable }])),
  });
}

export function countingSummary(plan: CountingPlan) {
  const bars = plan.source.measures.map((_, i) => plan.counts.filter(c => c.measure === i));
  const counts = bars.find(bar => bar.some(c => !/^\d$/.test(c.expectedToken))) ?? bars[0]!;
  const first = counts.findIndex(c => !/^\d$/.test(c.expectedToken));
  let start = first < 4 ? 0 : first;
  while (start > 0 && !/^\d$/.test(counts[start]!.expectedToken)) start--;
  const tokens = counts.slice(start).map(c => displayCount(c.expectedToken, plan.preferences.offbeat));
  while (tokens.join(' ').length > 15) tokens.pop();
  return tokens.join(' ');
}

const priority = new Map([
  ['triplet', 5], ['16th', 5], ['dot', 5], ['rest', 5], ['half', 3], ['eighth', 2],
]);

/** Cover distinct counting decisions first. A second bar earns its space only
 * when it introduces a new value, a rest or a tie. No preference affects music. */
export function countingExample(settings: GenerationSettings) {
  const options = { vocabulary: false, rests: false, long: false, dotted: false, sixteenths: false };
  const examples = selectedMeters(settings).map(meter => {
    const policy = meterPolicy(meter);
    const choices = exampleChoices(settings, meter);
    const long = multiply(policy.pulse, fraction(2));
    const visited = new Set<string>();
    // Walk every reachable placement, including choices omitted from the example.
    function visit(position: Fraction, used: number, bar: number) {
      if (!compare(position, policy.length)) return;
      const key = [bar, position, used].join(':');
      if (visited.has(key)) return;
      visited.add(key);
      for (const choice of choices(position, used, bar)) {
        for (const n of choice.events) {
          options.rests ||= n.kind === 'rest';
          options.dotted ||= !!n.dots && (!policy.compound || n.type === 'quarter');
          options.long ||= compare(duration(n), long) >= 0;
          options.sixteenths ||= n.type === '16th';
          options.vocabulary ||= !policy.compound && !n.timeModification &&
            (n.type === 'eighth' || n.type === '16th' || (n.type === 'quarter' && !!n.dots));
        }
        visit(add(position, choice.length), used + choice.sync, bar);
      }
    }
    visit(fraction(0), 0, 0);
    visit(fraction(0), 0, 1);
    // A quarter tied to an eighth follows the dotted choice, even with no dotted notes selected.
    const tiedDot = !!settings.ties && !policy.compound && settings.ingredients.includes('quarter') && settings.ingredients.includes('eighth');
    const dotted = options.dotted;
    options.dotted ||= tiedDot;
    const seen = new Set<string>();
    const bars: RhythmMeasure[] = [];
    let tied = false;
    for (let bar = 0; bar < 2; bar++) {
      const before = seen.size;
      const notes: RhythmEvent[] = [];
      let used = 0;
      for (let at = fraction(0); compare(at, policy.length) < 0;) {
        const candidates = choices(at, used, bar).map(choice => {
          const features = new Set<string>();
          for (const n of choice.events) {
            if (n.kind === 'rest') features.add('rest');
            if (n.dots) features.add('dot');
            if (n.timeModification) features.add('triplet');
            else if (n.kind !== 'rest') features.add(n.type);
          }
          // Prefer a clear, sounded opening and a single example of silence.
          let rank = 0;
          for (const f of features) if (!seen.has(f)) rank += priority.get(f) ?? 1;
          if (features.has('rest') && seen.has('rest')) rank -= 20;
          if (features.has('dot') && seen.has('dot')) rank -= 2;
          if (!rank) rank -= choice.events.length;
          return { choice, rank, features };
        });
        const { choice, features } = candidates.sort((a,b) => b.rank - a.rank)[0]!;
        features.forEach(f => seen.add(f));
        notes.push(...choice.events);
        at = add(at, choice.length);
        used += choice.sync;
      }
      const measure = { meter: policy.meter, notes };
      if (tiedDot && !dotted && !tied) {
        // Put a quarter just before an eighth on a beat, so the tie shows what the dotted choice does.
        const events = deriveMeasure(measure).events;
        const eighth = events.findIndex(e => e.kind === 'note' && e.written.type === 'eighth' && !e.written.timeModification && divide(e.start, fraction(1, 4))[1] === 1);
        const quarter = events.findIndex((e,i) => i > eighth && e.kind === 'note' && e.written.type === 'quarter');
        if (eighth >= 0 && quarter >= 0) notes.splice(eighth, 0, ...notes.splice(quarter, 1));
      }
      if (settings.ties && !tied) {
        const events = deriveMeasure(measure).events;
        const pairs = events.filter((a,i) => {
          const b = events[i+1];
          return b && [a,b].every(e => e.kind === 'note' && !e.written.timeModification) &&
            !syncopated(a.start, add(a.duration,b.duration), policy.pulse);
        });
        const total = (a: typeof pairs[number]) => add(a.duration, events[a.index+1]!.duration);
        const pair = (tiedDot && !dotted ? pairs.find(a => compare(total(a), fraction(3, 8)) === 0) : undefined) ??
          pairs.find(a => compare(total(a), long) >= 0) ?? pairs[0];
        if (pair) {
          notes[pair.index] = { ...pair.written, tieNext:true };
          options.long ||= tiedDot || compare(total(pair), long) >= 0;
          seen.add('tie'); tied = true;
        }
      }
      if (seen.size > before) bars.push(measure);
    }
    return { bars, coverage: seen.size };
  });
  const best = examples.sort((a,b) => b.coverage - a.coverage)[0]!;
  return { source: score(best.bars), options };
}
