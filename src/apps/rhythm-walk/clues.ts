import { compare, divide, fraction } from '../../music/fraction.ts';
import type { CountingAnswer, CountingEvaluation } from '../../music/counting/answer.ts';
import type { CountId, CountPosition, CountingPlan } from '../../music/counting/plan.ts';
import { countingDimensions } from './counting-feedback.ts';
import type { CountingDimension } from './counting-feedback.ts';

/** One place that still needs work, and every kind of problem there. */
export interface Spot { readonly count: CountPosition; readonly problems: readonly CountingDimension[] }

/** A rest mark or a connection belongs to a whole note, so it waits at that note's first count. */
export function spotsLeft(plan: CountingPlan, result: CountingEvaluation): Spot[] {
  const found = new Map<CountId, CountingDimension[]>();
  for (const dimension of countingDimensions) for (const item of result[dimension].items) {
    if (item.verdict === 'incorrect') found.set(item.countIds[0]!, [...found.get(item.countIds[0]!) ?? [], dimension]);
  }
  return plan.counts.filter(count => found.has(count.id)).map(count => ({ count, problems: found.get(count.id)! }));
}
export const isBlank = (answer: CountingAnswer): boolean => !Object.values(answer.counts).some(Boolean)
  && !Object.values(answer.units).some(unit => unit.restMarked || unit.durationIndicated);

/** A question the student can answer by looking at the music. It never says the answer. After another miss at the same
 * spot, `again` asks a more pointed one.
 * `checked` is false once the count itself was changed, because nobody has looked at it yet. */
export function clueFor(plan: CountingPlan, answer: CountingAnswer, { count, problems }: Spot, again = false, checked = true): string {
  const unit = plan.units.find(u => u.id === count.unitId)!, symbol = plan.symbols.find(s => s.source.id === count.symbolId)!;
  const compound = plan.source.measures[count.measure]!.meter[1] === 8, right = !problems.includes('tokens');
  if (!right) {
    const starts = compare(count.position, symbol.start) === 0 && !symbol.tiedToPrevious;
    const beat = compound ? 'count' : 'beat', place = divide(count.localPosition, fraction(1, compound ? 8 : 4));
    if (symbol.source.timeModification) return again ? 'Say all three parts of this beat. Which one lands here?' : 'Three notes share this beat. Which part is this?';
    if (place[1] === 1) {
      if (again) return `Go back to the barline and count each ${beat}. Which one lands here?`;
      return starts ? `Which ${beat} of the measure is this on?` : `The ${unit.expectedRest ? 'rest' : 'note'} is still going. Which ${beat} is it now?`;
    }
    if (place[1] === 2) return again ? 'This is halfway through the beat. What do you say there?' : 'Is this on the beat, or between two beats?';
    return again ? 'Say all four parts of this beat. Which one lands here?' : 'This beat has four parts. Which part is this?';
  }
  const token = answer.counts[count.id], yes = !checked ? '' : unit.counts.length > 1 ? 'These counts are right.' : token ? 'The count is right.' : '';
  const ask = (question: string) => `${yes} ${question}`.trim();
  // The counts are finished but a mark is not there yet. First say that, and only then name what to show.
  const they = unit.counts.length > 1, missing = yes ? `${yes} But ${they ? 'they’re' : 'it’s'} missing something.` : `${they ? 'They’re' : 'It’s'} missing something.`, thing = unit.expectedRest ? 'rest' : 'note';
  if (problems.includes('rests')) {
    if (unit.expectedRest) return again ? 'How would you show a silence?' : missing;
    return again ? ask('Look at the symbol. Do you play here, or wait?') : ask('Do you hear a sound here, or silence?');
  }
  if (!unit.durationApplicable) return ask(`How long does this ${thing} last?`);
  return again ? `How would you show one long ${thing}?` : missing;
}
