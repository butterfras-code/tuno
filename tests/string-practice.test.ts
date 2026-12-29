import assert from 'node:assert/strict';
import test from 'node:test';
import { parsePitch } from '../src/apps/tunotes/domain/notation.ts';
import { fingeringFor } from '../src/apps/tunotes/domain/fingering.ts';
import { requiredPlacement, exercisePlacements, onString, placementCorrection, StringCoach } from '../src/apps/tunotes/domain/string-practice.ts';
import { stringFingerings } from '../src/apps/tunotes/domain/string-fingering.ts';
import { stringRange } from '../src/apps/tunotes/domain/tug-range.ts';
import { sequenceProblem, targetChoices } from '../src/apps/tunotes/domain/playability.ts';
import { Practice } from '../src/apps/tunotes/engine/practice.ts';
import { Challenge, defaultTimed } from '../src/apps/tunotes/engine/challenge.ts';
import { RoundTally } from '../src/apps/tunotes/engine/round-outro.ts';

const violin = fingeringFor('violin')!;
const f = parsePitch('F4');
test('every string has a focused, playable range, including short top strings', () => {
  for (const chart of stringFingerings) for (const string of chart.strings!) {
    const { pool } = stringRange(chart.instrument, string);
    assert.ok(pool.length >= 3);
    assert.ok(pool.every(p => onString(chart, p, string)));
    assert.equal(sequenceProblem(pool, { chart }), '');
    assert.deepEqual(targetChoices(pool, { chart }, pool[0]), pool);
  }
  assert.equal(onString(violin, f, 'A'), false);
  assert.equal(onString(violin, f, 'D'), true);
  assert.ok(sequenceProblem([parsePitch('D6')], { chart: violin }));
  assert.throws(() => stringRange('cello', 'E'));
});
test('a different finger, open string, other string or legitimate alternate gets no cue', () => {
  for (const code of ['D:1', 'D:0', 'A:2', 'D:2-']) assert.equal(placementCorrection(violin, f, code), undefined);
  for (const code of ['D:4', 'A:0']) assert.equal(placementCorrection(violin, parsePitch('A4'), code), undefined);
  assert.equal(placementCorrection(violin, f, 'D:2')?.placement, '2-');
  assert.equal(placementCorrection(fingeringFor('double-bass')!, parsePitch('Eb3'), 'D:1@first')?.position, 'half');
});
test('one cue per question, with no recorded miss or extra time, in Practice and Challenge', () => {
  const preset = { ...stringRange('violin', 'D'), pool: [f] };
  const options = { inputFingering: () => violin };
  let now = 0;
  for (const session of [new Practice(preset, false, () => now, Math.random, options),
    new Challenge(preset, defaultTimed, () => now, Math.random, options)]) {
    if (session instanceof Challenge) session.startPlaying();
    const coach = new StringCoach();
    const answer = () => {
      if (!coach.correction(session.token, violin, session.pitch, 'D:2'))
        session.answer(session.token, { kind: 'fingering', instrument: 'violin', code: 'D:2' });
    };
    const start = session.activeMs;
    answer(); assert.equal(session.attempts, 0);
    now += 750; answer();
    assert.equal(session.activeMs, start + 750);
    assert.equal(session.attempts, 1); assert.equal(session.correct, 0);
    assert.ok(coach.correction({ session: session.session, prompt: session.prompt + 1 }, violin, f, 'D:2'));
  }
});

test('a scored miss in Correct Only retains the question, a new repeated note earns a fresh cue', () => {
  const preset = { ...stringRange('violin', 'D'), pool: [f, parsePitch('G4')] };
  let now = 0;
  const session = new Practice(preset, false, () => now, () => 0,
    { adaptive: true, continueAfter: 'correct', inputFingering: () => violin });
  const coach = new StringCoach();
  const cue = () => coach.correction({ session: session.session, prompt: session.correct }, violin, session.pitch, 'D:2');
  assert.ok(cue());
  for (const code of ['D:2', 'D:2-']) {
    assert.equal(cue(), undefined);
    session.answer(session.token, { kind: 'fingering', instrument: 'violin', code });
    now += 1000;
    assert.ok(session.advance(session.token));
  }
  assert.equal(session.correct, 1);
  assert.deepEqual(session.pitch, f);
  assert.ok(cue());
});

test('range-wide hints include altered choices on the focused string, independent of question order', () => {
  const pool = ['E4','F4','G#4'].map(p => parsePitch(p));
  assert.deepEqual(exercisePlacements(violin, pool, 'D'), ['2-', '3+', '4-']);
  assert.deepEqual(exercisePlacements(violin, [parsePitch('Eb4')], 'D'), ['1-']);
  assert.deepEqual(exercisePlacements(violin, [parsePitch('Eb4')], 'G'), ['4+']);
  assert.deepEqual(exercisePlacements(violin, [parsePitch('E4'),parsePitch('G4')]), []);
  assert.deepEqual(exercisePlacements(fingeringFor('double-bass')!, [parsePitch('Eb3')]), []);
});

test('P12 separates attack evidence from accuracy, including a successful alternate after a cue', () => {
  const tally = new RoundTally(), coach = new StringCoach();
  const play = (prompt: number, pitch: string, code: string) =>
    coach.correction({session: 1, prompt}, violin, parsePitch(pitch), code, evidence => tally.stringAttack(evidence));
  play(1,'F4','G:2'); // F4 cannot be played on G.
  play(2,'F4','D:1');
  assert.ok(play(3,'F4','D:2'));
  assert.equal(play(3,'F4','D:2-'), undefined);
  assert.deepEqual(tally.placementDetails(), []);
  assert.ok(play(4,'F4','D:2'));
  assert.equal(play(4,'F4','D:2'), undefined);
  play(4,'F4','D:2-'); // Correct Only later success is not the coached retry.
  assert.ok(play(5,'G#4','D:3'));
  play(5,'G#4','D:4-');
  assert.deepEqual(Object.fromEntries(tally.stringAttacks), {
    'wrong-string': 1, 'wrong-finger': 1, 'wrong-placement': 4, correct: 2, alternate: 1,
  });
  assert.equal(tally.placements.get('Low 2 on D'), 2);
  assert.equal(tally.corrections.get('Low 2 on D'), 1);
  assert.equal(tally.corrections.get('High 3 on D'), 1);
  assert.deepEqual(tally.placementDetails(), [['Low 2 on D', '2 reminders. You found the note once on the next try.']]);
  assert.equal(tally.notes.size, 0);
  assert.equal(tally.modes.size, 0);
});

test('B03 a new prompt or session cannot inherit credit for correcting the previous one', () => {
  const tally = new RoundTally(), coach = new StringCoach();
  for (const [session,prompt,code] of [[1,1,'D:2'], [1,2,'D:2-'], [1,3,'D:2'], [2,3,'D:2-']] as const)
    coach.correction({session,prompt},violin,f,code,evidence => tally.stringAttack(evidence));
  assert.equal(tally.placements.get('Low 2 on D'), 2);
  assert.equal(tally.corrections.size, 0);
});

test('B03 Auto Every keeps the visible and lookahead reminders distinct even on a repeated pitch', () => {
  const tally = new RoundTally(), coach = new StringCoach();
  const play = (prompt: number, code: string) =>
    coach.correction({ session: 1, prompt }, violin, f, code, evidence => tally.stringAttack(evidence));
  assert.ok(play(1,'D:2'));
  assert.ok(play(2,'D:2'));
  assert.equal(play(1,'D:2-'), undefined);
  assert.equal(play(2,'D:2-'), undefined);
  assert.equal(tally.corrections.get('Low 2 on D'), 2);
});

test('discovery uses required movements across the range, respecting alternatives and focus', () => {
  const violin = fingeringFor('violin')!;
  const notes = (...names: string[]) => names.map(name => parsePitch(name));
  assert.equal(requiredPlacement(violin, notes('A4','D4','E4')), undefined);
  assert.equal(requiredPlacement(violin, notes('D4','F4')), '2-');
  assert.equal(requiredPlacement(violin, notes('Eb4'), 'G'), '4+');
  assert.equal(requiredPlacement(violin, notes('Eb4'), 'D'), '1-');
  assert.equal(requiredPlacement(fingeringFor('double-bass')!, notes('Eb3')), undefined);
});
