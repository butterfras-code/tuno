import type { MicEvidence } from './microphone.ts';
import { createScore } from '../../music/score.ts';
import { assessmentPolicy, holdPolicy } from './assessment-policy.ts';
import type { AssessmentPolicy, HoldPolicy } from './assessment-policy.ts';
import { sourcePolicy } from './shared/meter.ts';
import { isCountIn } from './evidence.ts';
import { largestOffset, takeEstimate } from './offset.ts';
import type { TimingOffset } from './offset.ts';
import { planPassage, prototypeTiming } from './timing.ts';
import type { Plan, TimingPolicy } from './timing.ts';
import type { Exercise } from './fixtures.ts';
import { provisionalEvaluation } from './play-policy.ts';
import type { PlayStyle, EvaluationPolicy } from './play-policy.ts';
export type Phase = 'ready' | 'count-in' | 'performing' | 'reviewing' | 'interrupted';
export interface InputEvent {
  readonly action: 'down' | 'up'; readonly source: string; readonly timestampMs: number;
  readonly time: number; readonly region: 'count-in' | 'exercise' | 'tail' | 'outside';
  readonly accepted: boolean; readonly reason?: string;
}
export interface ClockEvidence {
  readonly performanceMs: number; readonly audioSeconds: number; readonly exerciseStart: number;
  readonly sampleRate: number; readonly baseLatency: number; readonly outputLatency?: number;
  /** Present only when the clocks slipped and were paired again during the take. */
  readonly slips?: number; readonly latestPairing?: { readonly performanceMs: number; readonly audioSeconds: number };
}
export interface AttemptRecord {
  readonly microphone?: MicEvidence;
  readonly assessmentPolicy?: AssessmentPolicy;
  readonly holdPolicy?: HoldPolicy;
  readonly playStyle?: PlayStyle;
  readonly evaluationPolicy?: EvaluationPolicy;
  readonly timingOffset?: TimingOffset;
  readonly version: 1; readonly clock?: ClockEvidence;
  readonly exercise: Exercise; readonly bpm: number; readonly metronome: boolean; readonly policy: TimingPolicy;
  readonly plan: Plan; readonly events: readonly InputEvent[]; readonly status: 'completed' | 'interrupted';
  readonly reason?: string; readonly endedAt: number;
}
/** Pure capture state machine. All times are seconds relative to exercise start. */
export class Capture {
  readonly exercise: Exercise; readonly policy: TimingPolicy; readonly plan: Plan;
  readonly bpm: number; readonly metronome: boolean;
  readonly timingOffset?: TimingOffset;
  private events: InputEvent[] = [];
  private clock: ClockEvidence | undefined;
  private owner: string | null = null;
  private result: AttemptRecord | null = null;
  private delayOf: ((soFar: AttemptRecord) => number) | undefined;
  private measured: { attacks: number; seconds: number } | undefined;
  /** Set once the usual end has passed while a late ending may still arrive. */
  private openUntil: number | undefined;
  readonly playStyle: PlayStyle;
  readonly evaluationPolicy: EvaluationPolicy;
  readonly assessmentPolicy: AssessmentPolicy;
  constructor(exercise: Exercise, bpm: number, metronome: boolean, policy = prototypeTiming, timingOffset?: TimingOffset, playStyle: PlayStyle = 'tap', evaluationPolicy: EvaluationPolicy = provisionalEvaluation, scoringPolicy: AssessmentPolicy = assessmentPolicy) {
    this.assessmentPolicy = { ...scoringPolicy };
    this.playStyle = playStyle; this.evaluationPolicy = { ...evaluationPolicy };
    this.exercise = { ...exercise, score: createScore(exercise.score) }; this.policy = { ...policy };
    this.timingOffset = timingOffset ? { ...timingOffset } : undefined;
    this.bpm = bpm; this.metronome = metronome;
    this.plan = planPassage(this.exercise.score.measures, bpm, this.policy, sourcePolicy(this.exercise.score.measures[0]!).pulse);
    // Finish at the written ending plus a short release/calibration allowance.
    // Analytical tempo fitting must never extend the recording deadline. Only a measured sound
    // delay can, through `allowLateSound`.
    this.plan.captureEnd = this.plan.duration + this.policy.releaseGrace + Math.max(0, timingOffset?.seconds ?? 0);
  }
  setClockEvidence(clock: ClockEvidence) { this.clock = { ...clock }; }
  /** Sound can arrive later than the take expected, and judging can correct for that afterwards. The
   * ending must then still be on the recording. `delayOf` measures the delay from the presses so far. */
  allowLateSound(delayOf: (soFar: AttemptRecord) => number) { this.delayOf = delayOf; }
  /** When recording closes. It stays open past the usual end only for what a correction could need:
   * a last attack still to come, or the release of a held note. Tempo never extends it. */
  private deadline() {
    const { captureEnd, duration, notes } = this.plan;
    if (!this.delayOf) return captureEnd;
    const attacks = this.events.filter(e => e.accepted && e.action === 'down' && !isCountIn(e, this.policy.attackWindow, this.timingOffset)).length;
    let end = captureEnd;
    if (notes.length >= takeEstimate.minimumAttacks && attacks < notes.length) end = Math.max(end, notes.at(-1)!.start + largestOffset);
    if (this.owner !== null && this.playStyle === 'hold') {
      if (this.measured?.attacks !== attacks) this.measured = { attacks, seconds: this.delayOf(this.record('completed', captureEnd)) };
      end = Math.max(end, duration + this.policy.releaseGrace + this.measured.seconds);
    }
    return end;
  }
  get heldBy() { return this.owner; }
  phase(time: number): Phase { return this.result ? this.result.status === 'completed' ? 'reviewing' : 'interrupted' : time < 0 ? 'count-in' : 'performing'; }
  advance(time: number): AttemptRecord | null {
    if (!this.result && time >= this.plan.captureEnd) {
      const deadline = this.deadline();
      this.openUntil = Math.max(deadline, this.openUntil ?? 0);
      if (time >= deadline) this.end('completed', Math.min(time, this.openUntil));
    }
    return this.result;
  }
  input(action: 'down' | 'up', source: string, time: number, timestampMs: number, repeat = false): InputEvent {
    this.advance(time);
    const region = time < -this.plan.countIn || this.result ? 'outside' : time < 0 ? 'count-in' : time < this.plan.duration ? 'exercise' : 'tail';
    const reason = region === 'outside' ? 'outside capture' : repeat ? 'keyboard repeat' : action === 'down' && this.owner !== null ? 'already held' : action === 'up' && this.owner !== source ? 'not owner' : undefined;
    const event = { action, source, time, timestampMs, region, accepted: !reason, ...(reason ? { reason } : {}) } satisfies InputEvent;
    this.events.push(event);
    if (!reason) this.owner = action === 'down' ? source : null;
    return event;
  }
  interrupt(reason: string, time: number): AttemptRecord {
    // A completed capture remains completed even if focus is lost during review. So does a take
    // past its usual end that was only waiting for a late ending.
    if (!this.result && this.openUntil !== undefined) this.end('completed', Math.min(time, this.openUntil));
    if (!this.result) this.end('interrupted', time, reason);
    return this.result!;
  }
  private end(status: AttemptRecord['status'], endedAt: number, reason?: string) { this.result = this.record(status, endedAt, reason); }
  private record(status: AttemptRecord['status'], endedAt: number, reason?: string): AttemptRecord {
    return structuredClone({ version: 1 as const, assessmentPolicy: this.assessmentPolicy, ...(this.assessmentPolicy.version === 2 ? { holdPolicy: { ...holdPolicy } } : {}), playStyle: this.playStyle, evaluationPolicy: this.evaluationPolicy, ...(this.timingOffset ? { timingOffset: this.timingOffset } : {}), ...(this.clock ? { clock: this.clock } : {}), exercise: this.exercise, policy: this.policy, plan: this.plan, bpm: this.bpm, metronome: this.metronome, events: this.events, status, endedAt, ...(reason ? { reason } : {}) });
  }
}
