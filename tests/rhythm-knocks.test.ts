import test from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { note, score } from './score-test-support.ts';
import { buildCountingPlan } from '../src/music/counting/plan.ts';
import { defaultCountingPreferences } from '../src/music/counting/preferences.ts';
import { practiceFixtures } from '../src/apps/rhythm-walk/shared/fixtures.ts';
import { createKnocks, heardOnsets, onsetsOf } from '../src/apps/rhythm-walk/dig/knocks.ts';

type Bars = Parameters<typeof score>[0];
const four = (...notes: Bars[number]['notes']) => ({ meter: [4, 4] as const, notes });
const six = (...notes: Bars[number]['notes']) => ({ meter: [6, 8] as const, notes });
const plan = (bars: Bars) => buildCountingPlan(score(bars), defaultCountingPreferences);
const q = () => note('quarter'), e = () => note('eighth'), s = () => note('16th');
const triplet = () => Array.from({ length: 3 }, () => note('eighth', { timeModification: [3, 2] }));

/** Times are written in beats: quarters, or dotted quarters in 6/8. Each beat lasts half a second. */
const rhythms: [string, Bars, number[]][] = [
  ['quarters', [four(q(), q(), q(), q())], [0, 1, 2, 3]],
  ['eighths', [four(e(), e(), e(), e(), note('half'))], [0, .5, 1, 1.5, 2]],
  ['sixteenths', [four(s(), s(), s(), s(), e(), s(), s(), s(), s(), e(), q())], [0, .25, .5, .75, 1, 1.5, 1.75, 2, 2.25, 2.5, 3]],
  ['syncopation', [four(e(), q(), e(), note('half'))], [0, .5, 1.5, 2]],
  ['dotted notes', [four(note('quarter', { dots: 1 }), e(), note('eighth', { dots: 1 }), s(), q())], [0, 1.5, 2, 2.75, 3]],
  ['a tie across a beat', [four(e(), note('eighth', { tieNext: true }), e(), e(), note('half'))], [0, .5, 1.5, 2]],
  ['a tie across a barline', [four(note('half'), q(), note('quarter', { tieNext: true })), four(q(), q(), note('half'))], [0, 2, 3, 5, 6]],
  ['triplets', [four(...triplet(), q(), ...triplet(), q())], [0, 1 / 3, 2 / 3, 1, 2, 7 / 3, 8 / 3, 3]],
  ['6/8', [six(q(), e(), e(), e(), e()), six(note('quarter', { dots: 1 }), q(), e())], [0, 2 / 3, 1, 4 / 3, 5 / 3, 2, 3, 11 / 3]],
  ['rests', [four(note('quarter', { kind: 'rest' }), q(), note('eighth', { kind: 'rest' }), e(), q())], [1, 2.5, 3]],
];
for (const [name, bars, beats] of rhythms) test(`knocks sound one written note each, in time: ${name}`, () => {
  const times = onsetsOf(plan(bars)).map(onset => onset.time);
  assert.equal(times.length, beats.length);
  times.forEach((time, i) => assert.ok(Math.abs(time - beats[i]! * .5) < 1e-9, `${name}: note ${i + 1} at ${time}`));
});
test('every practice rhythm knocks once for each struck note, and never for a rest or a tied note', () => {
  for (const { id, score: source } of practiceFixtures) {
    const made = buildCountingPlan(source, defaultCountingPreferences), struck = made.symbols.filter(x => x.source.kind === 'note' && !x.tiedToPrevious);
    assert.deepEqual(onsetsOf(made).map(x => x.count), struck.map(x => x.counts[0]!.id), id);
  }
});
test('a wrong count is silent and moves nothing else', () => {
  const all = onsetsOf(plan([four(...triplet(), q(), note('half'))]));
  assert.deepEqual(heardOnsets(all, new Set([all[1]!.count])), all.filter((_, i) => i !== 1));
});

/** An audio clock and an ordinary clock that the test moves. */
function sound(t: TestContext, { state = 'running', latency = 0 } = {}) {
  let ms = 1000; const started: { when: number; stopped: boolean }[] = [], gains: { value: number }[] = [];
  const nodeOf = () => ({ connect() {}, disconnect() {} });
  class FakeAudio {
    currentTime = 5; sampleRate = 48000; outputLatency = latency; state = state; destination = {};
    resume() { return Promise.resolve(); }
    createGain() { const gain = { value: 1, setTargetAtTime(value: number) { gain.value = value; }, cancelScheduledValues() {} }; gains.push(gain); return { ...nodeOf(), gain }; }
    createWaveShaper() { return { ...nodeOf(), curve: null }; }
    createBuffer() { return { copyToChannel() {} }; }
    createBufferSource() { const item = { when: 0, stopped: false }; return { ...nodeOf(), buffer: null, onended: null, start(when: number) { item.when = when; started.push(item); }, stop() { item.stopped = true; } }; }
  }
  let made: FakeAudio;
  const before = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');
  Object.defineProperty(globalThis, 'AudioContext', { configurable: true, value: class extends FakeAudio { constructor() { super(); made = this; } } });
  t.after(() => { if (before) Object.defineProperty(globalThis, 'AudioContext', before); else Reflect.deleteProperty(globalThis, 'AudioContext'); });
  t.mock.method(performance, 'now', () => ms);
  return { started, gains, audio: () => made,
    wait(seconds: number, { audioMoves = true } = {}) { ms += seconds * 1000; if (audioMoves && made?.state === 'running') made.currentTime += seconds; } };
}
const near = (actual: number, expected: number, message?: string) => assert.ok(Math.abs(actual - expected) < 1e-4, `${message ?? 'time'}: ${actual}, expected ${expected}`);
const notes = onsetsOf(plan([four(q(), q(), q(), q())]));

test('every knock is scheduled before the first beat, and the picture follows the sound that is heard', t => {
  const s = sound(t, { latency: .1 }), knocks = createKnocks(() => false); knocks.wake();
  const clock = knocks.start(notes);
  assert.equal(s.started.length, 4); [5.5, 6, 6.5, 7].forEach((time, i) => near(s.started[i]!.when, time));
  s.wait(.6); clock(); near(clock(), 0, 'the first knock leaves the speaker after the delay');
  s.wait(.5); near(clock(), .5); assert.equal(s.started.length, 4);
});
test('stopping cancels only the knocks not yet heard', t => {
  const s = sound(t), knocks = createKnocks(() => false); knocks.wake(); const clock = knocks.start(notes);
  s.wait(1.1); clock(); knocks.stop(); assert.deepEqual(s.started.map(k => k.stopped), [false, false, true, true]);
  knocks.start(notes); knocks.start(notes); assert.deepEqual(s.started.map(k => k.stopped).slice(4), [true, true, true, true, false, false, false, false], 'A new run replaces the last');
});
test('muting and unmuting during a run keep the knocks in time', t => {
  let muted = true; const s = sound(t), knocks = createKnocks(() => muted); knocks.wake(); const clock = knocks.start(notes);
  assert.equal(s.gains[0]!.value, 0); assert.equal(s.started.length, 4);
  s.wait(.8); clock(); muted = false; knocks.hush(); assert.equal(s.gains[0]!.value, 1); assert.equal(s.started.length, 4);
  muted = true; knocks.hush(); assert.equal(s.gains[0]!.value, 0); assert.ok(s.started.every(k => !k.stopped));
});
test('the picture runs without sound, and sound that starts late joins in time', t => {
  const s = sound(t, { state: 'suspended' }), knocks = createKnocks(() => false); knocks.wake(); const clock = knocks.start(notes);
  s.wait(.75); near(clock(), .25); assert.equal(s.started.length, 0);
  s.audio().state = 'running'; s.wait(.05); near(clock(), .3);
  assert.equal(s.started.length, 3, 'The first note has passed'); near(s.started[0]!.when, s.audio().currentTime + .2);
});
test('an interruption or a stuck audio clock never stops the picture', t => {
  const s = sound(t), knocks = createKnocks(() => false); knocks.wake(); const clock = knocks.start(notes);
  s.wait(.7); near(clock(), .2); s.audio().state = 'suspended';
  s.wait(.1); near(clock(), .3); assert.deepEqual(s.started.map(k => k.stopped), [false, true, true, true]);
  s.audio().state = 'running'; s.wait(.1); near(clock(), .4); assert.equal(s.started.length, 7);
  for (let i = 0; i < 20; i++) { s.wait(.05, { audioMoves: false }); clock(); }
  assert.ok(clock() > 1, 'The picture carries on when the clock reads the same time');
});
test('a browser without audio still shows the run', t => {
  const s = sound(t); Reflect.deleteProperty(globalThis, 'AudioContext'); const knocks = createKnocks(() => false); knocks.wake(); knocks.hush();
  const clock = knocks.start(notes); near(clock(), -.5); s.wait(.5); near(clock(), 0);
});
