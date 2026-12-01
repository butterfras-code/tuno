import { identifyPitch } from '../../../music/pitch.ts';

/** Concert-to-written offsets include the instrument's octave displacement. */
export const microphoneTranspositions = [
  { offset: 0, label: 'C — Concert pitch' },
  { offset: 2, label: 'B♭ — Trumpet, Clarinet, Soprano Sax' },
  { offset: 7, label: 'F — Horn' },
  { offset: 9, label: 'E♭ — Alto Sax' },
  { offset: 12, label: 'C — Double bass (octave lower)' },
  { offset: 14, label: 'B♭ — Bass Clarinet, Tenor Sax, Euphonium TC' },
  { offset: 21, label: 'E♭ — Baritone Sax' },
] as const;
export const MIC_HOLD_MS = 300;
export const MIC_RELEASE_MS = 250;
export const MIC_TOLERANCE_CENTS = 40;
export const MIC_SEQUENCE_HOLD_MS = 180;
export const MIC_SEQUENCE_UNEXPECTED_HOLD_MS = 420;
export const MIC_SEQUENCE_GLITCH_GRACE_MS = 75;
export const MIC_SEQUENCE_SUSTAIN_TOLERANCE_CENTS = 48;
export const MIC_SEQUENCE_TRANSITION_BLANK_MS = 120;

export interface MicrophoneHoldOptions {
  readonly holdMs?: number;
  readonly unexpectedHoldMs?: number;
  readonly glitchGraceMs?: number;
  readonly sustainToleranceCents?: number;
  readonly transitionBlankMs?: number;
  readonly expectedNote?: () => number | undefined;
}

/** Raw evidence only: smoothing must never bridge a missing or out-of-tune frame unless explicitly bounded. */
export class MicrophoneHold {
  private readonly holdMs: number;
  private readonly unexpectedHoldMs: number;
  private readonly glitchGraceMs: number;
  private readonly sustainToleranceCents: number;
  private readonly transitionBlankMs: number;
  private readonly expectedNote?: () => number | undefined;
  private note: number | undefined;
  private since = 0;
  private lastValid = -Infinity;
  private heldMs = 0;
  private inGlitch = false;
  private activeRms = 0;
  private submitted: number | undefined;
  private submittedRms = 0;
  private acceptedAt = -Infinity;
  private sounding: number | undefined;
  private soundingRms = 0;
  private ambientRms: number | undefined;
  private quietSince: number | undefined;
  private lastFrame = -Infinity;

  constructor(options: MicrophoneHoldOptions = {}) {
    this.holdMs = options.holdMs ?? MIC_HOLD_MS;
    this.unexpectedHoldMs = options.unexpectedHoldMs ?? this.holdMs;
    this.glitchGraceMs = options.glitchGraceMs ?? 0;
    this.sustainToleranceCents = options.sustainToleranceCents ?? MIC_TOLERANCE_CENTS;
    this.transitionBlankMs = options.transitionBlankMs ?? 0;
    this.expectedNote = options.expectedNote;
  }

  /** A new prompt window needs an attack inside its own window, including after count-in or Ready. */
  beginWindow() {
    if (this.sounding !== undefined) {
      this.submitted = this.sounding;
      this.submittedRms = this.soundingRms;
      this.quietSince = undefined;
    }
    this.reset();
  }
  /** Prompt/feedback resets discard hold evidence, preserving the counted pitch and release evidence. */
  reset() {
    this.note = undefined;
    this.lastValid = -Infinity;
    this.heldMs = 0;
    this.inGlitch = false;
    this.activeRms = 0;
  }
  /** Clear a previously counted pitch between rounds while keeping learned ambient noise floor. */
  clearSubmission() {
    this.reset();
    this.submitted = undefined;
    this.submittedRms = 0;
    this.quietSince = undefined;
    this.acceptedAt = -Infinity;
  }
  get attackStart() { return this.note === undefined ? undefined : this.since; }
  clear() {
    this.clearSubmission();
    this.sounding = undefined;
    this.soundingRms = 0;
    this.ambientRms = undefined;
    this.lastFrame = -Infinity;
  }
  /** quiet must mean measured low input level, never merely a missing pitch estimate. */
  update(now: number, frequency: number | null, offset: number, enabled = true, quiet = false, rms?: number) {
    const reading = frequency !== null && Number.isFinite(frequency) && frequency > 0 ? identifyPitch(frequency, 440, offset) : null;
    const level = rms !== undefined && Number.isFinite(rms) && rms >= 0 ? rms : undefined;
    this.sounding = reading?.writtenNote;
    this.soundingRms = reading && level !== undefined ? level : 0;
    if (now - this.lastFrame > 200 || now < this.lastFrame) this.quietSince = undefined;
    this.lastFrame = now;
    // Track steady ambient room floor from non-pitched low-level frames so room hum does not trap release.
    if (!reading && level !== undefined) {
      if (this.ambientRms === undefined) {
        if (level <= 0.05) this.ambientRms = level;
      } else if (level < this.ambientRms) {
        this.ambientRms = this.ambientRms * 0.7 + level * 0.3;
      } else if (level <= 0.05 && (this.submittedRms === 0 || level <= this.submittedRms * 0.4)) {
        this.ambientRms = Math.min(0.05, this.ambientRms * 0.95 + level * 0.05);
      }
    }
    const adaptiveQuiet = !reading && level !== undefined && level <= 0.05 && this.ambientRms !== undefined
      && level <= Math.max(0.005, this.ambientRms * 1.6)
      && (this.submittedRms === 0 || level <= this.submittedRms * 0.4);
    // Release can happen during feedback, but gaps and loud unreliable frames cannot prove silence.
    if ((quiet || adaptiveQuiet) && !reading) {
      this.quietSince ??= now;
      if (now - this.quietSince >= MIC_RELEASE_MS) {
        this.submitted = undefined;
        this.submittedRms = 0;
      }
    } else this.quietSince = undefined;
    const blocked = this.submitted !== undefined && reading?.writtenNote === this.submitted;
    if (!enabled) {
      this.reset();
      return { reading, progress: 0, answer: undefined, blocked };
    }
    const expected = this.expectedNote?.();
    const inTransitionBlank = this.transitionBlankMs > 0 && now - this.acceptedAt < this.transitionBlankMs;
    const canStartReading = reading !== null && !blocked
      && Math.abs(reading.cents) <= MIC_TOLERANCE_CENTS + 1e-8
      && !(inTransitionBlank && expected !== undefined && reading.writtenNote !== expected);

    if (this.note !== undefined) {
      const sinceValid = now - this.lastValid;
      const maxGap = this.inGlitch ? this.glitchGraceMs : 200;
      const stale = now < this.lastValid || sinceValid > maxGap;
      const continuesNote = !stale && reading !== null && !blocked
        && reading.writtenNote === this.note
        && Math.abs(reading.cents) <= this.sustainToleranceCents + 1e-8;
      if (continuesNote) {
        if (!this.inGlitch) this.heldMs += sinceValid;
        this.inGlitch = false;
        this.lastValid = now;
        if (level !== undefined) this.activeRms = this.activeRms ? this.activeRms * 0.7 + level * 0.3 : level;
      } else {
        const switchingToExpected = canStartReading && expected !== undefined && reading!.writtenNote === expected;
        const canRideGlitch = !stale && !switchingToExpected && this.glitchGraceMs > 0 && sinceValid <= this.glitchGraceMs;
        if (canRideGlitch) {
          this.inGlitch = true;
          const targetMs = expected !== undefined && this.note !== expected ? this.unexpectedHoldMs : this.holdMs;
          return { reading, progress: Math.min(1, this.heldMs / targetMs), answer: undefined, blocked };
        }
        this.reset();
      }
    }

    if (this.note === undefined) {
      if (!canStartReading) {
        return { reading, progress: 0, answer: undefined, blocked };
      }
      this.note = reading!.writtenNote;
      this.since = now;
      this.lastValid = now;
      this.heldMs = 0;
      this.inGlitch = false;
      this.activeRms = level ?? 0;
    }

    const targetMs = expected !== undefined && this.note !== expected ? this.unexpectedHoldMs : this.holdMs;
    const progress = Math.min(1, this.heldMs / targetMs);
    const answer = progress === 1 ? this.note : undefined;
    if (answer !== undefined) {
      this.submitted = answer;
      this.submittedRms = this.activeRms;
      this.acceptedAt = now;
    }
    return { reading, progress, answer, blocked: answer !== undefined };
  }
}
