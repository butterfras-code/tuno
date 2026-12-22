import { spelling, pitchLabel } from '../src/apps/tunotes/domain/notation.ts';
import type { NoteAnswer } from '../src/apps/tunotes/domain/fingering.ts';
import { DeviceController } from './controller.ts';
import { Simulation } from './engine.ts';
import type { Config } from './config.ts';

type Input =
  | { kind: 'relayCue' | 'relaySeen'; turn: number }
  | { kind: 'answer'; turn: number; answer: string }
  | { kind: 'practice'; answer: NoteAnswer }
  | { kind: 'control'; enabled: boolean }
  | { kind: 'skip' };
export type Recording = {
  config: Config;
  index: number;
  range: string;
  until: number;
  inputs: (Input & { at: number })[];
};
type Event = { at: number; kind: string; detail: string };
type Turn = {
  turn: number;
  skippedBefore: number;
  betweenOpenings: number | null;
  pitch: string;
  bpm: number;
  opens: number;
  deadline: number;
  advanceMs: number | null;
  previous: string;
  interrupted: boolean;
  lastPrivate: number | null;
  sinceInput: number | null;
  submitted?: number;
  latency?: number;
  answer?: string;
  correct?: boolean;
  timeout?: boolean;
  invalid: string[];
};
type Recovery = {
  out: number;
  start?: number;
  qualified?: number;
  admitted?: number;
  next?: number;
  closed?: number;
  extra: number;
};
const elapsed = (now: number, start?: number) => (start === undefined ? null : now - start);

export class Session {
  sim: Simulation;
  device: DeviceController;
  seat;
  inputs: Recording['inputs'] = [];
  timeline: Event[] = [];
  turns: Turn[] = [];
  practice: { at: number; pitch: string; correct: boolean; mode: string }[] = [];
  recovery: Recovery[] = [];
  skips: { from: number; to: number }[] = [];
  waits: {
    from: number;
    to: number;
    skipped: number;
    simulatedMs: number;
    realTimeMs: number;
    complete: boolean;
  }[] = [];
  private waitingSince: number | undefined = 0;
  private notified?: number;
  private lastInput?: number;
  private privateAt?: number;
  private recoveryInput = false;
  private privateVisible = false;
  private interrupted = false;
  private lastOpening?: number;
  private invalid: string[] = [];
  constructor(config: Config, index: number, range: string) {
    this.device = new DeviceController(index, range);
    this.sim = new Simulation(config, undefined, this.device);
    this.seat = this.sim.seats[index]!;
    this.record('Joined', this.seat.p.name);
    this.changed('');
  }
  record(kind: string, detail = '', interrupt = false) {
    this.timeline.push({ at: this.sim.now, kind, detail });
    if (interrupt && this.device.enabled && ['active', 'next'].includes(this.seat.status))
      this.invalid.push(kind);
  }
  // Waiting includes recovery. Subtract jumps, never infer engagement from elapsed time.
  private wait(complete: boolean) {
    const from = this.waitingSince,
      to = this.sim.now;
    if (from === undefined) return;
    const skipped = this.skips.filter((s) => s.from >= from).reduce((n, s) => n + s.to - s.from, 0);
    return { from, to, skipped, simulatedMs: to - from, realTimeMs: to - from - skipped, complete };
  }
  private closeWait(complete: boolean) {
    const w = this.wait(complete);
    if (w) this.waits.push(w);
    this.waitingSince = undefined;
  }
  private changed(previous: string) {
    const { sim: m, seat: s } = this,
      { now, r } = m;
    if (!this.device.enabled) return;
    const cycle = this.recovery.at(-1);
    if (s.status !== previous) {
      if (previous === 'eligible' && r.remaining.includes(s.p.name) && cycle) {
        cycle.admitted = now;
        this.record('Readmitted');
      }
      if (s.status === 'out' && cycle && cycle.next === undefined && cycle.closed === undefined) {
        cycle.closed = now;
        this.record('Re-entry closed');
      }
      if (s.status === 'next') {
        this.notified = now;
        this.interrupted = this.privateVisible;
        this.record('Up next', this.interrupted ? 'Private prompt removed' : '');
      }
      if (s.status === 'active') this.record('Prompt', pitchLabel(r.note.pitch));
      if (s.status === 'ready' || s.status === 'eligible' || s.status === 'recovering')
        this.record(s.status);
    }
    this.privateVisible = s.status === 'ready' && !!s.game;
    if (s.status === 'active' && s.lastTurn === now && this.turns.at(-1)?.turn !== r.turn) {
      this.closeWait(true);
      if (cycle?.admitted !== undefined) cycle.next ??= now;
      const lastPrivate = this.privateAt ?? null;
      this.turns.push({
        turn: r.turn,
        skippedBefore: this.waits.at(-1)?.skipped ?? 0,
        betweenOpenings: elapsed(now, this.lastOpening),
        pitch: pitchLabel(r.note.pitch),
        bpm: r.bpm,
        opens: now,
        deadline: now + 240000 / r.bpm,
        advanceMs: elapsed(now, this.notified),
        previous:
          lastPrivate !== null
            ? 'Private input'
            : this.recoveryInput
              ? 'Recovery input'
              : 'No private input',
        interrupted: this.interrupted,
        lastPrivate,
        sinceInput: elapsed(now, this.lastInput),
        invalid: this.invalid,
      });
      this.lastOpening = now;
      this.recoveryInput = false;
      this.record('Open', pitchLabel(r.note.pitch) + ' · ' + r.bpm + ' BPM');
      this.notified = this.privateAt = undefined;
      this.interrupted = false;
    }
  }
  private resolved(correct: boolean) {
    const { now, r } = this.sim;
    this.invalid = [];
    if (!correct) {
      this.record('Eliminated');
      this.recovery.push({
        out: now,
        extra: 0,
        ...(!this.sim.config.doghouse || r.championship ? { closed: now } : {}),
      });
    }
    if (!this.sim.end) this.waitingSince = now;
  }
  private step() {
    const { sim: m, seat: s } = this,
      previous = s.status,
      completed = m.completed;
    const active = this.device.enabled && m.active === s;
    m.step();
    if (active && m.completed !== completed) {
      const t = this.turns.at(-1)!;
      t.timeout = true;
      t.correct = false;
      this.record('Timeout');
      this.resolved(false);
    }
    if (m.end) this.record('End', m.end);
    else if (m.completed !== completed || active) this.changed(previous);
  }
  advance(to: number) {
    const m = this.sim;
    if (!Number.isFinite(to) || to < m.now) throw Error('Time must increase');
    while (!m.end && m.clock.next(m.seats).at <= to) this.step();
    if (!m.end) m.clock.now = to;
  }
  get skipReason() {
    const { seat: s, sim: m } = this;
    if (m.end) return 'Round finished';
    if (!this.device.enabled) return 'Observer';
    if (m.paused) return 'Teacher pause';
    if (s.status === 'recovering') return 'Earn ten correct first';
    if (s.status === 'out') return 'Re-entry closed';
    // Include the wrap to the start of the next rotation, as the projector does.
    if (s === m.active || s === m.next || m.relay.secondUpcoming === s.p.name) return 'Real-time lead-in';
    return '';
  }
  get safe() {
    return !this.sim.end && !this.sim.paused && ['ready', 'out'].includes(this.seat.status);
  }
  act(input: Input) {
    const { sim: m, seat: s } = this,
      { now: at, r } = m,
      previous = s.status;
    if (m.end || m.paused || (!this.device.enabled && input.kind !== 'control')) return false;
    let result = true;
    switch (input.kind) {
      case 'relayCue':
      case 'relaySeen':
        if (!m.deviceCue(input.kind, input.turn)) return false;
        this.record(input.kind);
        break;
      case 'answer': {
        const correct = input.answer === spelling(r.note.pitch);
        if (!/^[A-G][♯♭]?$/.test(input.answer) || !m.deviceAnswer(input.turn, input.answer)) return false;
        const turn = this.turns.at(-1)!;
        Object.assign(turn, {
          submitted: at,
          latency: at - turn.opens,
          answer: input.answer,
          correct,
          timeout: false,
        });
        this.lastInput = at;
        this.record('Submission', input.answer + (correct ? ' · correct' : ' · incorrect'));
        this.resolved(correct);
        if (!m.end) this.changed(previous);
        else this.record('End', m.end);
        break;
      }
      case 'practice': {
        if (!s.game) return false;
        const pitch = pitchLabel(s.game.pitch),
          correct = m.devicePractice(s, input.answer);
        if (correct === null) return false;
        const mode =
          previous === 'ready' ? 'Private' : previous === 'eligible' ? 'After qualification' : 'Doghouse';
        this.practice.push({ at, pitch, correct, mode });
        this.record(mode, pitch + (correct ? ' ✓' : ' ×'));
        this.lastInput = at;
        if (previous === 'ready') this.privateAt = at;
        else {
          this.recoveryInput = true;
          const cycle = this.recovery.at(-1);
          if (cycle) {
            cycle.start ??= at;
            if (previous === 'eligible') cycle.extra++;
            if (previous === 'recovering' && s.status === 'eligible') {
              cycle.qualified = at;
              this.record('Qualified');
            }
          }
        }
        result = correct;
        break;
      }
      case 'control': {
        if (!this.safe || input.enabled === this.device.enabled) return false;
        this.closeWait(false);
        this.device.enabled = input.enabled;
        this.record('Control', input.enabled ? 'Human' : 'Synthetic');
        this.recoveryInput = false;
        this.privateAt = this.notified = this.lastInput = this.lastOpening = undefined;
        this.interrupted = false;
        this.invalid = [];
        s.change(at, 'watch', 'Controller change');
        s.due = Infinity;
        s.game = undefined;
        s.practicing = false;
        if (input.enabled) {
          this.waitingSince = at;
          this.device.waiting(s, s.status === 'ready' ? !r.championship : !!m.config.doghouse);
          this.privateVisible = s.status === 'ready' && !!s.game;
        } else {
          s.decide(at, m.config);
          s.update(at, m.config, r.championship);
        }
        break;
      }
      case 'skip': {
        if (this.skipReason) return false;
        this.record('Acceleration begins');
        while (!this.skipReason) this.step();
        this.skips.push({ from: at, to: m.now });
        this.record('Real time', Math.round(m.now - at) + ' ms skipped');
        break;
      }
    }
    this.inputs.push({ ...input, at });
    return result;
  }
  export() {
    const { sim: m, device: d } = this;
    const recording: Recording = {
      config: m.config,
      range: d.range,
      index: d.index,
      until: m.now,
      inputs: this.inputs,
    };
    const outstanding = this.wait(false);
    return {
      recording,
      observed: {
        turns: this.turns,
        practice: this.practice,
        recovery: this.recovery.map((d) => ({
          ...d,
          toTenFromFirstInputMs:
            d.start !== undefined && d.qualified !== undefined ? d.qualified - d.start : null,
        })),
        waits: [...this.waits, ...(outstanding ? [outstanding] : [])],
        timeline: this.timeline,
        skips: this.skips,
      },
      classroom: {
        end: m.end,
        remaining: m.r.remaining,
        rotation: m.r.cycle,
        completed: m.completed,
        population: m.population,
        simulatedPeers: m.seats
          .filter((s) => s !== this.seat)
          .map((s) => ({
            name: s.p.name,
            status: s.status,
            scores: s.scores,
            turns: s.turns,
            cycles: s.cycles,
          })),
        seat: this.seat.p.name,
        seatTurnsIncludingObserver: this.seat.turns,
      },
    };
  }
}
export function replay(log: Recording) {
  const session = new Session(log.config, log.index, log.range);
  for (const { at, ...input } of log.inputs) {
    session.advance(at);
    session.act(input);
  }
  session.advance(log.until);
  return session;
}
