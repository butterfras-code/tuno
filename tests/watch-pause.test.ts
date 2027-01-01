import assert from 'node:assert/strict';
import test from 'node:test';
import { createContext, runInContext } from 'node:vm';
import { pausing, stoppableClock, type StoppableClock } from '../src/watch/frame/clock.ts';
import { speakers, type Speakers } from '../src/watch/frame/sound.ts';

/** A browser whose sound needs `stopping` ms to stop and `starting` ms to say that it runs again. Its clock moves `step` ms
 * at a time, and jumps `burst` ms soon after it starts, as real ones do. */
async function frame({ stopping, starting, step = 10, burst = 8 }: { stopping: number; starting: number; step?: number; burst?: number }) {
  let time = 1000;
  const alarms: { at: number; run: () => void }[] = [];
  const later = (run: () => void, ms = 0) => { alarms.push({ at: time + ms, run }); return alarms.length; };
  class FakeAudio extends EventTarget {
    state = 'running';
    destination = {};
    played = 0;
    since: number | undefined = time;
    get exact() { return this.played + (this.since === undefined ? 0 : time - this.since); }
    get currentTime() { return Math.floor(this.exact / step) * step / 1000; }
    createGain() { return { gain: { value: 0, setTargetAtTime() {} }, connect() {} }; }
    suspend() { return new Promise<void>(done => later(() => { this.played = this.exact; this.since = undefined; done(); }, stopping)); }
    resume() { this.since ??= time; later(() => { this.played += burst; }, starting + 5); return new Promise<void>(done => later(done, starting)); }
    async close() {}
  }
  class Param {}
  for (const name of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime', 'setValueCurveAtTime', 'cancelScheduledValues']) Object.assign(Param.prototype, { [name]() {} });
  class Source { start() {} stop() {} }
  class FakeEvent { get timeStamp() { return time; } }
  const window: Record<string, unknown> = { AudioContext: FakeAudio, setTimeout: later, clearTimeout() {}, requestAnimationFrame: (draw: (time: number) => void) => later(() => draw(time), 1000 / 60) };
  const scope = createContext({ window, setTimeout: later, performance: { now: () => time }, Event: FakeEvent, AudioParam: Param, AudioScheduledSourceNode: Source, CSSAnimation: class {},
    document: { getAnimations: () => [], documentElement: { classList: { add() {}, remove() {} } } } });
  const inside = (code: string) => runInContext(code, scope) as unknown;
  /** Real time passes, and everything due in it happens in order. */
  const pass = async (ms: number) => {
    const end = time + ms;
    for (;;) {
      for (let i = 0; i < 20; i++) await null;
      const next = alarms.filter(item => item.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      alarms.splice(alarms.indexOf(next), 1);
      time = Math.max(time, next.at);
      next.run();
    }
    time = end;
  };
  // The frame's own, which stands still with the picture.
  globalThis.requestAnimationFrame = draw => (window.requestAnimationFrame as typeof requestAnimationFrame)(draw);
  const starts = inside(`(${speakers})()`) as Promise<Speakers>;
  await pass(1000);
  const output = await starts, clock = inside(`(${stoppableClock})()`) as StoppableClock;
  const audio = new output.Context(), now = () => inside('performance.now()') as number;
  /** How far the sound is ahead of the picture, in the middle of its steps. */
  const lead = async () => { const all: number[] = []; for (let i = 0; i < 60; i++) { await pass(1); all.push(audio.currentTime * 1000 - now()); } return all.reduce((sum, one) => sum + one) / all.length; };
  const together = pausing(clock, output);
  together.learn();
  await pass(400);
  return { clock, output, pass, now, together, lead };
}
const near = (actual: number, wanted: number, what: string) => assert.ok(Math.abs(actual - wanted) < 7, `${what}: ${actual} is not about ${wanted}`);

test('a pause keeps the sound and the picture together, however long the sound takes to stop and start', async () => {
  for (const speed of [1, 2]) {
    const { clock, output, together, pass, now, lead } = await frame({ stopping: 35, starting: 20 });
    clock.speed(speed); output.speed(speed);
    const before = await lead();
    for (let i = 1; i <= 6; i++) {
      await pass(400);
      together.stop();
      const held = now();
      await pass(1600);
      assert.equal(now(), held, 'Time stands still');
      void together.go();
      await pass(400);
      near(await lead(), before, `The lead after pause ${i} at ${speed}×`);
    }
  }
});

test('a pause while the sound is still starting holds', async () => {
  const { together, pass, now, lead } = await frame({ stopping: 35, starting: 20 });
  const before = await lead();
  together.stop();
  const held = now();
  await pass(500);
  void together.go();
  await pass(5);
  together.stop();
  await pass(500);
  assert.equal(now(), held);
  void together.go();
  await pass(300);
  assert.ok(now() > held + 200, 'It goes on');
  near(await lead(), before, 'The lead');
});
