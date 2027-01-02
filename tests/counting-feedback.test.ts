import test from 'node:test';
import assert from 'node:assert/strict';
import { score, note } from './score-test-support.ts';
import { buildCountingPlan } from '../src/music/counting/plan.ts';
import { defaultCountingPreferences } from '../src/music/counting/preferences.ts';
import { evaluateAnswer, initializeAnswer, enterToken, toggleUnit, type CountingEvaluation } from '../src/music/counting/answer.ts';
import { countingScore, countingProblems } from '../src/apps/rhythm-walk/counting-feedback.ts';
const plan = buildCountingPlan(score([{ meter: [4,4], notes: [note('half', { kind: 'rest' }), note('half', {tieNext:true})] }, { meter: [4,4], notes: [note('half'), note('half')] }]), defaultCountingPreferences);
test('partial credit counts every applicable token and unit once, including cross-bar ties', () => {
  let answer = initializeAnswer(plan);
  const initial = countingScore(evaluateAnswer(plan, answer), plan);
  const expectedTotal = plan.counts.length + plan.units.filter(u => u.expectedRest).length + plan.units.filter(u => u.durationApplicable).length;
  assert.equal(initial.total, expectedTotal);
  const first = plan.counts[0]!;
  answer = enterToken(plan, answer, first.id, first.expectedToken);
  answer = toggleUnit(plan, answer, first.id, 'restMarked');
  const partial = countingScore(evaluateAnswer(plan, answer), plan);
  assert.equal(partial.correct, initial.correct + 2);
  assert.equal(partial.total, initial.total);
  const tied = plan.units.find(u => u.symbolIds.length === 2)!;
  assert.equal(evaluateAnswer(plan, answer).duration.items.filter(i => i.id === tied.id).length, 1);
});
test('edits mark only their aspect pending and leave the confirmed evaluation untouched', () => {
  const checked = initializeAnswer(plan), result = evaluateAnswer(plan, checked), before = countingScore(result, plan);
  const id = plan.counts[0]!.id;
  const edited = enterToken(plan, checked, id, '1');
  const problems = countingProblems(plan, result, checked, edited);
  assert.equal(problems.find(p => p.dimension === 'tokens' && p.item.id === id)?.state, 'edited');
  assert.equal(problems.find(p => p.dimension === 'rests' && p.item.countIds.includes(id))?.state, 'missing');
  assert.deepEqual(countingScore(result, plan), before);
  assert.equal(countingScore(evaluateAnswer(plan, edited), plan).correct, before.correct + 1);
});
test('corrected answers resolve all independent errors on reassessment', () => {
  let answer = initializeAnswer(plan);
  for (const c of plan.counts) answer = enterToken(plan, answer, c.id, c.expectedToken);
  for (const u of plan.units) {
    if (u.restApplicable && u.expectedRest) answer = toggleUnit(plan, answer, u.counts[0]!.id, 'restMarked');
    if (u.durationApplicable) answer = toggleUnit(plan, answer, u.counts[0]!.id, 'durationIndicated');
  }
  const result = evaluateAnswer(plan, answer);
  assert.equal(countingScore(result, plan).percent, 100);
  assert.equal(countingScore(result, plan).bones, 5);
  assert.deepEqual(countingProblems(plan, result, answer, answer), []);
});
test('counting tiers use exact point ratios, including fractional boundaries and perfection', () => {
  function result(correct: number, total: number): CountingEvaluation {
    return { tokens: { verdict: 'incorrect', items: Array.from({length:total}, (_,i) => ({id:`count:0:${i}/1`,verdict:i<correct?'correct':'incorrect',countIds:[],symbolIds:[],labels:[]})) }, rests:{verdict:'not-applicable',items:[]},duration:{verdict:'not-applicable',items:[]} } as CountingEvaluation;
  }
  for (const [correct, bones] of [[0,0],[199,0],[200,1],[201,1],[399,1],[400,2],[401,2],[599,2],[600,3],[601,3],[799,3],[800,4],[801,4],[999,4],[1000,5]]) {
    assert.equal(countingScore(result(correct!,1000), plan).bones,bones, `${correct}/1000`);
  }
  assert.deepEqual(countingScore(result(15,16), plan), {correct:15,total:16,percent:93.75,bones:4});
  assert.equal(countingScore(result(16,16), plan).bones,5);
  const omitted = buildCountingPlan(score([{meter:[4,4],notes:[note('whole',{kind:'rest'})]}]), {...defaultCountingPreferences,includeRests:false});
  assert.deepEqual(countingScore(evaluateAnswer(omitted,initializeAnswer(omitted)), omitted),{correct:0,total:0,percent:null,bones:null});
});


test('short-note Connect and Rest mistakes survive editing and are corrected only on Check', () => {
  const p = buildCountingPlan(score([{meter:[4,4], notes:[note('quarter'),note('quarter'),note('quarter'),note('quarter')]}]), defaultCountingPreferences);
  let answer = initializeAnswer(p);
  for (const c of p.counts) answer = enterToken(p, answer, c.id, c.expectedToken);
  const baseline = evaluateAnswer(p, answer), c = p.counts[0]!, u = c.unitId;
  assert.equal(baseline.duration.verdict, 'not-applicable');
  answer = toggleUnit(p, answer, c.id, 'durationIndicated');
  answer = toggleUnit(p, answer, c.id, 'restMarked');
  answer = enterToken(p, answer, p.counts[1]!.id, p.counts[1]!.expectedToken);
  assert.deepEqual(JSON.parse(JSON.stringify(answer)).units[u], {restMarked:true, durationIndicated:true});
  const result = evaluateAnswer(p, answer), summary = countingScore(result, p);
  assert.equal(result.duration.items[0]!.verdict, 'incorrect');
  assert.equal(result.rests.items[0]!.verdict, 'incorrect');
  assert.equal(summary.correct, countingScore(baseline, p).correct);
  assert.equal(summary.total, countingScore(baseline, p).total + 2);
  assert.equal(countingProblems(p, result, answer, answer).find(x=>x.dimension==='duration')?.state, 'incorrect');
  const correction = toggleUnit(p, answer, c.id, 'durationIndicated');
  assert.equal(countingProblems(p, result, answer, correction).find(x=>x.dimension==='duration')?.state, 'edited');
  assert.equal(evaluateAnswer(p, correction).duration.verdict, 'not-applicable');
});

test('an ordinary note left unmarked earns nothing, so four blank quarters score nothing', () => {
  const p = buildCountingPlan(score([{meter:[4,4], notes:[note('quarter'),note('quarter'),note('quarter'),note('quarter')]}]), defaultCountingPreferences);
  assert.deepEqual(countingScore(evaluateAnswer(p, initializeAnswer(p)), p), { correct: 0, total: 4, percent: 0, bones: 0 });
});
