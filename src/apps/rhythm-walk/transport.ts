import { scheduleClick } from '../../shared/audio/click.ts';
import { activityClickSettings } from '../../shared/audio/click-preferences.ts';
import { createClockFollower, inputAudioTime } from './timing.ts';
import { isCountIn } from './evidence.ts';
import { Capture } from './capture.ts';
import type { AttemptRecord } from './capture.ts';
/** Schedules the entire bounded fixture on the audio clock. UI polling never schedules music. */
export class Transport {
  readonly capture: Capture;
  readonly context: AudioContext;
  readonly exerciseStart: number;
  readonly anchor: { performanceMs: number; audioSeconds: number };
  /** The pairing the held note was pressed under. */
  private pressed: { performanceMs: number; audioSeconds: number } | undefined;
  private clocks: ReturnType<typeof createClockFollower>;
  private clicks: ReturnType<typeof scheduleClick>[] = [];
  private timer: ReturnType<typeof setInterval> | undefined;
  private disposed = false;
  private stateChanged: () => void;
  constructor(context: AudioContext, capture: Capture, onTick: (time: number) => void, onEnd: (record: AttemptRecord) => void) {
    this.context = context; this.capture = capture;
    this.anchor = { performanceMs: performance.now(), audioSeconds: context.currentTime };
    this.clocks = createClockFollower(this.anchor);
    this.exerciseStart = this.anchor.audioSeconds + capture.policy.leadIn + capture.plan.countIn;
    const evidence = { ...this.anchor, exerciseStart: this.exerciseStart, sampleRate: context.sampleRate, baseLatency: context.baseLatency, outputLatency: context.outputLatency };
    capture.setClockEvidence(evidence);
    const clickSettings = activityClickSettings();
    capture.plan.pulses.forEach(p => {
      if (p.countIn || capture.metronome) this.clicks.push(scheduleClick(context, { time: this.exerciseStart + p.time, downbeat: p.downbeat, part: 0, beat: 0 }, clickSettings));
    });
    const finish = (record: AttemptRecord) => { this.dispose(); onEnd(record); };
    // Pair the clocks again after a stall, so later presses still land beside the clicks heard.
    const follow = () => {
      const before = this.clocks.slips();
      this.clocks.read({ performanceMs: performance.now(), audioSeconds: context.currentTime });
      if (this.clocks.slips() !== before) capture.setClockEvidence({ ...evidence, slips: this.clocks.slips(), latestPairing: this.clocks.anchor() });
    };
    this.finish = finish;
    this.stateChanged = () => { if (context.state !== 'running') this.interrupt('Audio clock interrupted'); };
    context.addEventListener('statechange', this.stateChanged);
    this.timer = setInterval(() => {
      follow();
      const time = this.time();
      if (context.state !== 'running') { finish(capture.interrupt('Audio clock interrupted', time)); return; }
      const result = capture.advance(time);
      if (result) finish(result); else onTick(time);
    }, 20);
  }
  private finish: (record: AttemptRecord) => void;
  time() { return this.context.currentTime - this.exerciseStart; }
  input(action: 'down' | 'up', source: string, timestampMs: number, repeat = false) {
    if (this.disposed) return;
    // Legacy epoch DOM timestamps are normalized to performance.timeOrigin.
    const monotonic = timestampMs > 1e12 ? timestampMs - performance.timeOrigin : timestampMs;
    // A release keeps its press's pairing, so a slip during a hold cannot change the note's length.
    const pairing = action === 'up' && this.pressed && this.capture.heldBy === source ? this.pressed : this.clocks.anchor();
    const event = this.capture.input(action, source, inputAudioTime(monotonic, pairing) - this.exerciseStart, timestampMs, repeat);
    if (event.accepted) this.pressed = action === 'down' ? pairing : undefined;
    return event.accepted && action === 'down' && !isCountIn(event, this.capture.policy.attackWindow, this.capture.timingOffset);
  }
  interrupt(reason: string) { if (!this.disposed) this.finish(this.capture.interrupt(reason, this.time())); }
  dispose() {
    this.disposed = true;
    clearInterval(this.timer);
    this.context.removeEventListener('statechange', this.stateChanged);
    this.clicks.forEach(c => c.stop()); this.clicks = [];
  }
}
