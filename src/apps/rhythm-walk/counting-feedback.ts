import type { CountingAnswer, CountingEvaluation, FeedbackItem } from '../../music/counting/answer.ts';
import type { CountingPlan, CountId, UnitId } from '../../music/counting/plan.ts';
import type { TreatBagState } from './rewards.ts';
export type CountingBones = 0 | 1 | 2 | 3 | 4 | 5;

export const countingDimensions = ['tokens', 'rests', 'duration'] as const;
export type CountingDimension = typeof countingDimensions[number];
/** Each count, real rest and connection is one point; a tied unit is never counted per bar. Leaving an ordinary note
 * without a rest mark takes no work, so it earns nothing. Marking it as a rest is still a mistake. */
export function countingScore(result: CountingEvaluation, plan: CountingPlan) {
  const rests = new Set<string>(plan.units.filter(u => u.expectedRest).map(u => u.id));
  const points = countingDimensions.flatMap(d => result[d].items.filter(i => i.verdict !== 'not-applicable'
    && !(d === 'rests' && i.verdict === 'correct' && !rests.has(i.id))));
  const total = points.length, correct = points.filter(i => i.verdict === 'correct').length;
  const percent = total ? correct / total * 100 : null;
  // Counting has its own scale. Compare point totals, never rounded display percentages.
  const bones: CountingBones | null = !total ? null : correct === total ? 5
    : Math.min(4, Math.floor(correct * 5 / total)) as CountingBones;
  return { correct, total, percent, bones };
}
export function pointChanged(dimension: CountingDimension, item: FeedbackItem, checked: CountingAnswer, current: CountingAnswer) {
  return dimension === 'tokens' ? checked.counts[item.id as CountId] !== current.counts[item.id as CountId]
    : checked.units[item.id as UnitId]?.[dimension === 'rests' ? 'restMarked' : 'durationIndicated'] !== current.units[item.id as UnitId]?.[dimension === 'rests' ? 'restMarked' : 'durationIndicated'];
}
export function countingProblems(plan: CountingPlan, result: CountingEvaluation | null, checked: CountingAnswer | null, current: CountingAnswer) {
  if (!result || !checked) return [];
  return countingDimensions.flatMap(dimension => result[dimension].items.flatMap(item => {
    if (item.verdict === 'not-applicable') return [];
    const edited = pointChanged(dimension, item, checked, current);
    if (item.verdict === 'correct' && !edited) return [];
    const unit = plan.units.find(u => u.id === item.id);
    const missing = dimension === 'tokens' ? !checked.counts[item.id as CountId]
      : dimension === 'duration' ? unit?.durationApplicable : unit?.expectedRest;
    const state = edited ? 'edited' : missing ? 'missing' : 'incorrect';
    const name = dimension === 'tokens' ? 'Count' : dimension === 'rests' ? 'Rest' : 'Connect';
    const message = edited ? `${name}: edited, awaiting check.` : dimension === 'tokens'
      ? missing ? 'Add a count at this position.' : 'Check the count at this position.'
      : dimension === 'rests' ? 'Review the rest marking for this group.'
      : unit && unit.symbolIds.length > 1 ? 'Check the connected counts for this tied note.' : 'Check the connected counts for this group.';
    return [{ dimension, item, state, name, message }];
  }));
}
export interface CountingFeedbackContext {
  plan: CountingPlan; answer: CountingAnswer; checked: CountingAnswer | null; result: CountingEvaluation | null;
  mode: 'write' | 'tap' | 'both'; navigate: (id: CountId) => void;
  check: () => void;
  next: () => void;
  nextIssue: string | null;
  showPerformance?: () => void;
  retryPerformance: () => void;
  /** Open Timing setup after a take that could not be lined up with the sound. */
  checkTiming?: () => void;
  invitation?: (state: TreatBagState, interrupted: boolean, counting: CountingFeedbackContext) => HTMLElement | null;
}

/** Points and edits differ. One Rest or Connect affects a whole unit. */
export function correctionGuide(context: CountingFeedbackContext) {
  const { plan, result, checked, answer } = context;
  const score = result && countingScore(result, plan);
  const problems = countingProblems(plan, result, checked, answer);
  const pending = problems.some(p => p.state === 'edited');
  const unresolved = problems.filter(p => p.state !== 'edited');
  const first = plan.counts.find(count => unresolved.some(p => p.item.countIds.includes(count.id)));
  const individual = unresolved.every(p => p.dimension === 'tokens');
  const n = unresolved.length;
  const location = first?.label.split(', offset')[0]?.toLowerCase();
  const headline = !score ? 'Ready to check your counts?' : !score.total ? 'No counts to check.'
    : !n ? pending ? 'Check your changes.' : 'You got them all!'
    : pending ? 'Keep going!' : n === 1 ? 'One more!'
    : !individual ? 'Let’s check your counts.' : n <= 3 ? 'Just ' + n + ' to go!' : 'Let’s fix ' + n + ' counts.';
  // Say where, not what is wrong there. The count itself asks a question.
  const hint = first ? 'Start with ' + location + '.' : '';
  return { score, problems, first, pending, headline, hint };
}
