import type { ParticipantController } from './controller.ts';
import type { NoteAnswer } from '../src/apps/tunotes/domain/fingering.ts';
import { spelling, pitchLabel } from '../src/apps/tunotes/domain/notation.ts';
import { classroom } from './classroom.ts';
import { Student } from './behavior.ts';
import { Clock } from './clock.ts';
import { WorkerRelay } from './relay.ts';
import { validate, type Config } from './config.ts';
import { notice, transition, tasks } from './switching.ts';
import { checkpoint } from './observation.ts';
import { response } from './music.ts';

export type Answer = { elapsed: number; correct: boolean; missed?: boolean };
export class Simulation {
  config: Config;
  clock: Clock;
  seats: Student[];
  byName;
  relay: WorkerRelay;
  active!: Student;
  next!: Student;
  paused = false;
  private opening = true;
  private index = 0;
  private answer!: Answer;
  private script?: (turn: number, bpm: number) => Answer;
  end: 'natural' | 'horizon' | null = null;
  completed = 0;
  openings: {
    name: string;
    at: number;
    bpm: number;
    resolved?: number;
    correct?: boolean;
    timeout?: boolean;
  }[] = [];
  checkpoints: ReturnType<typeof checkpoint>[] = [];
  handoffs: (ReturnType<typeof transition> & {
    name: string;
    opens: number;
    reading: number;
    missed: boolean;
    bpm: number;
  })[] = [];
  five: number | null = null;
  triggers: { at: number; reason: string }[] = [];
  population: { at: number; count: number }[] = [];
  events: { at: number; name: string; text: string }[] = [];
  private alert = false;
  private controller?: ParticipantController;
  constructor(
    config: Config,
    script?: (turn: number, bpm: number) => Answer,
    controller?: ParticipantController,
  ) {
    this.controller = controller;
    this.config = validate(structuredClone(config));
    this.script = script;
    this.clock = new Clock(config.horizon);
    const profiles = classroom(config);
    controller?.replace(profiles);
    this.seats = profiles.map((p) => new Student(p));
    this.byName = new Map(this.seats.map((s) => [s.p.name, s]));
    this.relay = new WorkerRelay(config, profiles);
    this.population.push({ at: 0, count: profiles.length });
    this.cue();
  }
  get now() {
    return this.clock.now;
  }
  get r() {
    return this.relay.r;
  }
  private log(s: Student, text: string) {
    s.record(this.now, text);
    this.events.push({ at: this.now, name: s.p.name, text });
  }
  private cue() {
    const { r, now, config: c } = this;
    const active = (this.active = this.byName.get(r.active!)!);
    const { index, next } = this.relay.cue(active.p, now, this.controller?.controls(active));
    this.index = index;
    this.next = this.byName.get(next)!;
    for (const s of this.seats) {
      const was = s.status,
        device = this.controller?.controls(s);
      if (r.remaining.includes(s.p.name)) {
        if (was === 'eligible') {
          s.cycle!.returned = now;
          this.log(s, 'Readmitted to rotation');
          s.game = undefined;
        }
        if (s === active) {
          if (!device && !c.legacy && was !== 'next') s.notice = notice(s, now, c, false);
          s.status = 'active';
          s.game = undefined;
          if (s.activity !== 'away') s.change(now, 'watch', 'Receiving cue');
        } else if (s === this.next) {
          if (device) s.status = 'next';
          else {
            if (!c.legacy) s.notice = notice(s, now, c, true);
            s.announce(now, s.notice?.recognized);
          }
        } else s.status = 'ready';
      } else if (!c.doghouse || r.championship) {
        if ((was === 'eligible' || was === 'recovering') && s.cycle) s.cycle.closed = now;
        s.status = 'out';
      } else s.status = r.pending.includes(s.p.name) ? 'eligible' : 'recovering';
      if (device) {
        this.controller!.waiting(
          s,
          (s.status === 'ready' && !r.championship) || r.practicing[s.p.name] !== undefined,
        );
        continue;
      }
      if (now === 0 || (was !== s.status && s.status !== 'eligible')) {
        if (was === 'active') {
          s.practicing = false;
          s.game = undefined;
        }
        s.decide(now, c);
      }
      s.update(now, c, r.championship);
    }
    if (r.remaining.length !== this.population.at(-1)!.count)
      this.population.push({ at: now, count: r.remaining.length });
    this.opening = true;
    this.clock.relay = r.confirmed ? r.opens : r.wake;
    if (c.pauseSeconds && this.completed === c.pauseAfter) {
      this.paused = true;
      this.clock.relay = now + c.pauseSeconds * 1000;
      for (const s of this.seats)
        if (s.activity !== 'away') s.change(now, 'watch', 'Eyes up · teacher pause');
    }
  }
  private open() {
    const { active: s, now, config: c, r } = this;
    this.opening = false;
    this.openings.push({ name: s.p.name, at: now, bpm: r.bpm });
    s.firstTurn ??= now;
    s.turns++;
    if (s.lastEnd !== undefined) s.waits.push(now - s.lastEnd);
    s.lastTurn = now;
    if (s.cycle?.returned !== undefined) s.cycle.opened ??= now;
    if (this.controller?.controls(s)) {
      s.change(now, 'play', 'Window open');
      this.answer = { elapsed: Infinity, correct: false };
      this.clock.relay = r.wake;
      return;
    }
    const modeled = syntheticAnswer(s, c, now, this.index, r.bpm, this.handoffs);
    this.answer = this.script?.(r.turn, r.bpm) ?? modeled;
    if (!this.answer.missed) {
      s.change(now, 'play', 'Reading ' + pitchLabel(r.note.pitch));
      s.music(now);
    }
    this.clock.relay =
      this.answer.missed || this.answer.elapsed >= 240000 / r.bpm ? r.wake : now + this.answer.elapsed;
  }
  // The same Worker validates device acknowledgements, answers and deadlines.
  deviceCue(action: 'relayCue' | 'relaySeen', turn: number) {
    const { r, now } = this;
    if (
      !this.controller?.controls(this.active) ||
      this.end ||
      this.paused ||
      r.turn !== turn ||
      r.confirmed ||
      r.phase !== (action === 'relayCue' ? 'cue' : 'playing')
    )
      return false;
    this.relay.acknowledge(now, action);
    this.clock.relay = r.confirmed ? r.opens : r.wake;
    return true;
  }
  deviceAnswer(turn: number, answer: string) {
    const { r, now } = this;
    if (
      !this.controller?.controls(this.active) ||
      this.end ||
      this.paused ||
      r.turn !== turn ||
      !r.confirmed ||
      this.opening ||
      now - r.opens >= 240000 / r.bpm
    )
      return false;
    this.answer = { elapsed: now - r.opens, correct: answer === spelling(r.note.pitch) };
    this.finish(answer);
    return true;
  }
  devicePractice(s: Student, answer: NoteAnswer) {
    if (!this.controller?.controls(s) || this.end || this.paused || !s.game) return null;
    const correct = s.game.answer(answer);
    if (s.status === 'eligible') s.cycle!.extra++;
    if (s.status === 'recovering') {
      s.cycle!.started ??= this.now;
      if (s.game.correct >= 10) this.qualify(s);
    }
    return correct;
  }
  private qualify(s: Student) {
    this.relay.qualify(s.p.name, this.now);
    s.status = 'eligible';
    s.cycle!.qualified = this.now;
    this.log(s, 'Ten correct · queued until rotation');
  }
  private finish(submission?: string) {
    const { active: s, now, answer: a, r } = this;
    const timeout = !!a.missed || a.elapsed >= 240000 / r.bpm;
    Object.assign(this.openings.at(-1)!, { resolved: now, correct: !timeout && a.correct, timeout });
    const reason = a.missed
      ? 'Missed cue'
      : timeout
        ? this.controller?.controls(s)
          ? 'Timeout'
          : 'Late response'
        : a.correct
          ? 'Correct'
          : 'Wrong note';
    if (timeout || !a.correct) s.beforeOut ??= s.scores.play.correct;
    else s.firstSuccess ??= now;
    if (this.controller?.controls(s)) {
      if (!timeout) {
        s.scores.play.attempts++;
        if (a.correct) s.scores.play.correct++;
      }
    } else if (a.missed) {
      s.missed++;
      this.triggers.push({ at: now, reason });
    } else if (timeout) s.slow++;
    else s.attempt(now, 'play', a.correct);
    if (s.activity === 'play') s.change(now, 'watch', reason);
    this.log(s, pitchLabel(r.note.pitch) + ' · ' + (timeout ? 'Expired · ' : '') + reason);
    s.lastEnd = now;
    this.completed++;
    this.relay.finish(now, a.correct, timeout, submission);
    if (!r.active) {
      this.end = 'natural';
      s.status = 'out';
      this.next.status = 'ready';
      this.population.push({ at: now, count: r.remaining.length });
      return;
    }
    if ((timeout || !a.correct) && this.config.doghouse && !r.championship)
      s.cycles.push({ out: now, extra: 0 });
    this.cue();
  }
  private practice(s: Student) {
    const { now, config: c, r } = this;
    const g = s.game!;
    const correct = g.answer(
      s.correct ? g.pitch : { letter: g.pitch.letter === 'A' ? 'B' : 'A', accidental: 0 },
    );
    s.attempt(now, s.activity === 'practice' ? 'practice' : 'doghouse', correct);
    s.due = Infinity;
    if (s.status === 'eligible') s.cycle!.extra++;
    if (s.status === 'recovering' && g.correct >= 10) {
      this.qualify(s);
      s.practicing = s.p.behavior() < c.continuePractice;
    }
    s.update(now, c, r.championship);
  }
  step() {
    if (this.end) return;
    const e = this.clock.next(this.seats);
    this.clock.now = e.at;
    switch (e.kind) {
      case 'stop':
        this.end = 'horizon';
        break;
      case 'relay':
        if (this.paused) {
          this.paused = false;
          this.relay.resume(this.now, this.controller?.controls(this.active));
          this.clock.relay = this.r.confirmed ? this.r.opens : this.r.wake;
          for (const s of this.seats)
            if (!this.controller?.controls(s)) s.update(this.now, this.config, this.r.championship);
        } else if (!this.r.confirmed) {
          this.relay.finish(this.now, false, true);
          this.clock.relay = this.r.wake;
        } else if (this.opening) this.open();
        else this.finish();
        break;
      case 'practice':
        this.practice(e.seat);
        break;
      case 'sample': {
        this.clock.sample += 5000;
        for (const s of this.seats)
          if (!this.controller?.controls(s))
            s.tick(this.now, this.config, this.r.championship, this.paused);
        const away = this.seats.filter((s) => s.activity === 'away').length / this.seats.length;
        if (this.now === 300000) this.five = 1 - away;
        if (away >= 0.1 && !this.alert) this.triggers.push({ at: this.now, reason: '10% away' });
        this.alert = away >= 0.1;
        if (this.now <= 300000 && this.now % 60000 === 0) this.checkpoints.push(checkpoint(this));
      }
    }
  }
  advance(until = Infinity) {
    while (!this.end && this.clock.next(this.seats).at <= until) this.step();
  }
  turn() {
    const start = this.completed;
    while (!this.end && this.completed === start) this.step();
  }
}

export function syntheticAnswer(
  s: Student,
  c: Config,
  now: number,
  index: number,
  bpm: number,
  handoffs: Simulation['handoffs'],
) {
  const p = s.p;
  const away = s.activity === 'away';
  const handoff = c.legacy ? null : transition(s.notice!, now, away);
  const missed =
    p.noticing() < (away ? 0.95 : (1 - s.attention) * (1 - p.awareness) + 0.035 * (1 - p.awareness));
  const reading = response(p, c, index, bpm);
  if (handoff) {
    handoffs.push({
      ...handoff,
      name: p.name,
      opens: now,
      reading: reading.elapsed,
      missed,
      bpm: bpm,
    });
    s.record(
      now,
      tasks[handoff.task] +
        ' · ' +
        (handoff.recognized ? 'noticed' : 'no preparation') +
        ' · ' +
        handoff.credit +
        ' ms used before opening · ' +
        handoff.residual +
        ' ms remaining',
    );
  }
  return {
    ...reading,
    elapsed:
      reading.elapsed + (handoff?.residual ?? Math.round((1 - s.attention) * 1000 + (away ? 900 : 0))),
    missed,
  };
}
