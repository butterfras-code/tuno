import test from 'node:test';
import assert from 'node:assert/strict';
import { score, note } from './score-test-support.ts';
import { buildCountingPlan } from '../src/music/counting/plan.ts';
import { defaultCountingPreferences } from '../src/music/counting/preferences.ts';
import { enterToken, evaluateAnswer, initializeAnswer, toggleUnit } from '../src/music/counting/answer.ts';
import type { CountingAnswer } from '../src/music/counting/answer.ts';
import { clueFor, isBlank, spotsLeft } from '../src/apps/rhythm-walk/clues.ts';
import type { CountToken } from '../src/music/counting/vocabulary.ts';

const plan = buildCountingPlan(score([{ meter: [4, 4], notes: [note('half'), note('quarter', { kind: 'rest' }), note('eighth'), note('eighth')] }]), defaultCountingPreferences);
function right(): CountingAnswer {
  let answer = initializeAnswer(plan);
  for (const c of plan.counts) answer = enterToken(plan, answer, c.id, c.expectedToken);
  for (const u of plan.units) {
    if (u.expectedRest) answer = toggleUnit(plan, answer, u.counts[0]!.id, 'restMarked');
    if (u.durationApplicable) answer = toggleUnit(plan, answer, u.counts[0]!.id, 'durationIndicated');
  }
  return answer;
}
const clues = (answer: CountingAnswer, again = false) => spotsLeft(plan, evaluateAnswer(plan, answer)).map(spot => clueFor(plan, answer, spot, again));
const at = (index: number) => plan.counts[index]!;
const wrongToken = (index: number, token: CountToken) => enterToken(plan, right(), at(index).id, token);

test('a right answer leaves no spot, and a blank one is recognized', () => {
  assert.deepEqual(clues(right()), []);
  assert.equal(isBlank(initializeAnswer(plan)), true);
  assert.equal(isBlank(enterToken(plan, initializeAnswer(plan), at(0).id, '1')), false);
  assert.equal(isBlank(toggleUnit(plan, initializeAnswer(plan), at(0).id, 'restMarked')), false);
});
test('a wrong number on a beat asks which beat it is', () => {
  assert.deepEqual(clues(wrongToken(2, '2')), ['Which beat of the measure is this on?']);
  assert.deepEqual(clues(wrongToken(1, '4')), ['The note is still going. Which beat is it now?']);
});
test('a wrong count after the beat asks where the note starts', () => {
  assert.deepEqual(clues(wrongToken(4, '4')), ['Is this on the beat, or between two beats?']);
});
test('a missing rest mark and a missing connection ask different questions, in one spot for each note', () => {
  const noRest = toggleUnit(plan, right(), at(2).id, 'restMarked'), noLine = toggleUnit(plan, right(), at(1).id, 'durationIndicated');
  assert.deepEqual(clues(noRest), ['The count is right. But it’s missing something.']);
  assert.deepEqual(clues(noLine), ['These counts are right. But they’re missing something.']);
  assert.deepEqual(clues(noRest, true), ['How would you show a silence?']);
  assert.deepEqual(clues(noLine, true), ['How would you show one long note?']);
  // Once the count was changed, nothing says it is right until the next Check.
  assert.equal(clueFor(plan, noRest, spotsLeft(plan, evaluateAnswer(plan, noRest))[0]!, false, false), 'It’s missing something.');
  const both = enterToken(plan, noRest, at(2).id, '1');
  assert.deepEqual(spotsLeft(plan, evaluateAnswer(plan, both)).map(s => s.problems), [['tokens', 'rests']]);
});
test('a rest mark on a note that sounds is not called missing', () => {
  const extra = toggleUnit(plan, right(), at(3).id, 'restMarked');
  for (const again of [false, true]) assert.doesNotMatch(clues(extra, again)[0]!, /missing|show a silence/);
});
test('no clue gives the count away, and another miss changes the question', () => {
  for (const [index, count] of plan.counts.entries()) {
    const answer = enterToken(plan, right(), count.id, '');
    const first = clues(answer)[0]!, second = clues(answer, true)[0]!;
    assert.notEqual(first, second, String(index));
    for (const text of [first, second]) assert.doesNotMatch(text, /\d|&|\+/);
  }
});
