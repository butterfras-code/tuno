import test from 'node:test';
import assert from 'node:assert/strict';
import { Activity, defaultPreferences, presets } from '../src/apps/rhythm-walk/activity.ts';
import { Capture } from '../src/apps/rhythm-walk/capture.ts';
import { assessAttempt } from '../src/apps/rhythm-walk/assessment.ts';
import type { CountingFeedbackContext } from '../src/apps/rhythm-walk/counting-feedback.ts';
import { InvitationPolicy, earnedInvitation } from '../src/apps/rhythm-walk/invitation.ts';
import type { PlayStyle } from '../src/apps/rhythm-walk/play-policy.ts';
import { successfulTake } from '../src/apps/rhythm-walk/results.ts';
import { TreatBagState } from '../src/apps/rhythm-walk/rewards.ts';
import type { CountId } from '../src/music/counting/plan.ts';
import { evaluateAnswer, type CountingAnswer } from '../src/music/counting/answer.ts';
import type { CountToken } from '../src/music/counting/vocabulary.ts';

const score = presets.find(p => p.id === 'quarters')!.score;
const write = (answer: CountingAnswer, id: CountId, token: CountToken): CountingAnswer => ({ ...answer, counts: { ...answer.counts, [id]: token } });
function context(mode: 'write' | 'tap', last: CountToken = '4'): CountingFeedbackContext {
  const activity = new Activity(defaultPreferences(), score);
  const plan = activity.countingPlan;
  const answer = plan.counts.reduce((all, count, index) => write(all, count.id, index === 7 ? last : String(index % 4 + 1) as CountToken), activity.countingAnswer);
  return { plan, answer, checked: answer, result: evaluateAnswer(plan, answer), mode, nextIssue: null, navigate() {}, check() {}, next() {}, retryPerformance() {} };
}
function played(style: PlayStyle = 'tap', beats = 8) {
  const capture = new Capture({ id: 'quarters', label: '', description: '', score }, 120, false, undefined, undefined, style);
  capture.plan.notes.slice(0, beats).forEach(note => {
    capture.input('down', 'keyboard', note.start, note.start * 1000);
    const up = note.start + (note.end - note.start) * .85;
    capture.input('up', 'keyboard', up, up * 1000);
  });
  const record = capture.advance(capture.plan.captureEnd)!;
  const bag = new TreatBagState();
  bag.finish(record, assessAttempt(record));
  return bag;
}

test('only a perfect, current count check earns the tap invitation', () => {
  const none = new TreatBagState(), perfect = context('write');
  assert.equal(earnedInvitation(none, false, perfect), 'tap');
  assert.equal(earnedInvitation(none, false, context('write', '1')), null);
  assert.equal(earnedInvitation(none, false, { ...perfect, checked: null, result: null }), null);
  const edited = write(perfect.answer, perfect.plan.counts[0]!.id, '2');
  assert.equal(earnedInvitation(none, false, { ...perfect, answer: edited }), null, 'edits await another check');
  assert.equal(earnedInvitation(played('tap', 3), false, perfect), 'tap', 'a rough take leaves something to try');
  assert.equal(earnedInvitation(played(), false, perfect), null, 'already tapped well');
});

test('successfulTake is the bar for the hold invitation', () => {
  const tap = context('tap'), good = played(), rough = played('tap', 3);
  assert(successfulTake(good.completed!.record, good.completed!.assessment));
  assert(!successfulTake(rough.completed!.record, rough.completed!.assessment));
  assert.equal(earnedInvitation(good, false, tap), 'hold');
  assert.equal(earnedInvitation(rough, false, tap), null);
  assert.equal(earnedInvitation(new TreatBagState(), false, tap), null);
  assert.equal(earnedInvitation(good, true, tap), null, 'interrupted');
  assert.equal(earnedInvitation(played('hold'), false, tap), null, 'already Tap + Hold');
  good.begin();
  assert.equal(earnedInvitation(good, false, tap), null, 'an earlier take is not a new success');
});

test('a microphone take never leads to an invitation', () => {
  const bag = played(), take = bag.completed!;
  bag.completed = { ...take, record: { ...take.record, microphone: {} as never } };
  assert.equal(earnedInvitation(bag, false, context('tap')), null);
});

test('declining is remembered for the visit and classes never see an offer', () => {
  const visit = new InvitationPolicy(['tap', 'hold']);
  assert.equal(visit.offer('tap', 'tap'), 'tap');
  assert.equal(visit.offer('hold', 'tap'), 'hold');
  assert.equal(visit.offer('hold', 'hold'), null, 'the student already uses Tap + Hold');
  assert.equal(visit.offer(null, 'tap'), null);
  visit.decline();
  assert.equal(visit.offer('tap', 'tap'), null);
  assert.equal(visit.offer('hold', 'tap'), null);
  assert.equal(new InvitationPolicy(['tap', 'hold']).offer('tap', 'tap'), 'tap', 'a new visit starts fresh');
  assert.equal(new InvitationPolicy([]).offer('tap', 'tap'), null, 'Class Mode and shared activities');
  const link = new InvitationPolicy(['tap']);
  assert.equal(link.offer('tap', 'tap'), 'tap', 'a link whose teacher allowed the tap');
  assert.equal(link.offer('hold', 'tap'), null, 'the teacher agreed only to tapping');
});
