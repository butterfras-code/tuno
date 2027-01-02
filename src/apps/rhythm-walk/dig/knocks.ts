import { compare } from '../../../music/fraction.ts';
import type { Fraction } from '../../../music/fraction.ts';
import { deriveScore } from '../../../music/score.ts';
import type { CountId, CountingPlan } from '../../../music/counting/plan.ts';
import { scheduleClick } from '../../../shared/audio/click.ts';
import { mixedOutput } from '../../../shared/audio/mix.ts';
import { sourcePolicy } from '../shared/meter.ts';
import { musicalSeconds } from '../timing.ts';

/** Uno always runs at 120, whatever the tempo in Perform. */
const bpm = 120;
/** One beat of run-up before the first note. */
export const runUp = 60 / bpm;

/** When a position in the passage sounds. A dotted quarter is the beat in 6/8. */
export const secondsAt = (plan: CountingPlan, position: Fraction) =>
  musicalSeconds(position, bpm, sourcePolicy(plan.source.measures[0]!).pulse);

export interface Onset { readonly time: number; readonly count: CountId }
/** One onset for each note that is struck. Rests and tied continuations have none. */
export function onsetsOf(plan: CountingPlan): Onset[] {
  return deriveScore(plan.source).attacks.map(({ start }) => ({
    time: secondsAt(plan, start), count: plan.counts.find(count => compare(count.position, start) === 0)!.id,
  }));
}
/** A wrong count stays silent, so its note leaves a gap in the rhythm. This is the only place that decides it. */
export const heardOnsets = (onsets: readonly Onset[], wrong: ReadonlySet<CountId>) => onsets.filter(onset => !wrong.has(onset.count));

/** How long the audio clock may stand still before the picture stops waiting for it. */
const stalled = .25;

/** Knocks for one run at a time. All of them are scheduled ahead on the audio clock, and the picture reads its place
 * from that clock. Without working sound the picture runs on the ordinary clock. */
export function createKnocks(muted: () => boolean) {
  let context: AudioContext | undefined, gain: GainNode | undefined, stop = () => {};
  /** Muting turns the sound down and leaves the knocks scheduled, so unmuting rejoins them in time. */
  function hush() { if (context && gain) gain.gain.setTargetAtTime(muted() ? 0 : 1, context.currentTime, .005); }
  return {
    hush,
    /** Call while handling the press, because browsers start sound only then. */
    wake() {
      if (!context && typeof AudioContext !== 'undefined') context = new AudioContext();
      void context?.resume().catch(() => { /* The picture runs without sound. */ });
    },
    stop: () => stop(),
    /** Start the run-up now. Returns a clock of the seconds heard since the first beat. */
    start(onsets: readonly Onset[]): () => number {
      stop();
      const now = () => performance.now() / 1000;
      let position = -runUp, origin = now() + runUp, zero: number | null = null, over = false;
      let clicks: { time: number; stop(): void }[] = [], seen = -1, moved = now();
      gain?.disconnect();
      const output = gain = context?.createGain();
      if (output) { output.gain.value = muted() ? 0 : 1; output.connect(mixedOutput(context!)); }
      const silence = () => { const time = context?.currentTime ?? 0; clicks.forEach(click => { if (click.time > time) click.stop(); }); clicks = []; };
      stop = () => { if (over) return; over = true; silence(); };
      function running(audio: AudioContext) {
        if (audio.currentTime !== seen) { seen = audio.currentTime; moved = now(); }
        return audio.state === 'running' && now() - moved < stalled;
      }
      /** What reaches the speaker now, which is later than what is being prepared. */
      function heard(audio: AudioContext) {
        const stamp = audio.getOutputTimestamp?.(), prepared = audio.currentTime;
        const time = stamp?.contextTime ? stamp.contextTime + now() - stamp.performanceTime! / 1000 : NaN;
        return time <= prepared && time > prepared - 1 ? time : prepared - (audio.outputLatency || 0);
      }
      function read() {
        if (over) return position;
        if (context && running(context)) {
          if (zero === null) {
            // Join here. Sound can also start late, or come back after an interruption.
            const start = zero = context.currentTime - (now() - origin);
            clicks = onsets.filter(({ time }) => start + time > context!.currentTime).map(({ time }) => ({
              time: start + time, ...scheduleClick(context!, { time: start + time, beat: 1, part: 0, downbeat: false }, { accent: false, clickVolume: 80, clickSound: 'wood' }, output),
            }));
          }
          // Never step back when the reported delay changes.
          position = Math.max(position, heard(context) - zero);
          origin = now() - position;
        } else {
          if (zero !== null) { silence(); zero = null; }
          position = Math.max(position, now() - origin);
        }
        return position;
      }
      read(); return read;
    },
  };
}
export type Knocks = ReturnType<typeof createKnocks>;
