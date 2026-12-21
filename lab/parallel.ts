import { best, contending, owed, place } from './survival.ts';
import { pitchLabel, spelling } from '../src/apps/tunotes/domain/notation.ts';
import type { NoteAnswer } from '../src/apps/tunotes/domain/fingering.ts';
import { Student } from './behavior.ts';
import { classroom } from './classroom.ts';
import { Clock } from './clock.ts';
import { validate, type Config } from './config.ts';
import { DeviceController } from './controller.ts';
import { syntheticAnswer, type Simulation } from './engine.ts';
import { assign, checkRules, Lane, type Rules } from './formats.ts';
import { checkpoint } from './observation.ts';
import { notice } from './switching.ts';

import { phase, bonus, strength, type Frame } from './finalists.ts';
import { stream } from './random.ts';

export type Device = { index: number; range: string; team: number };
export type Action =
  | { kind: 'answer'; turn: number; answer: string }
  | { kind: 'practice'; answer: NoteAnswer }
  | { kind: 'cheer'; value: 'Bravo' | 'Go team' | 'Encore' }
  | { kind: 'control'; enabled: boolean }
  | { kind: 'skip' };
type Attempt = {
  seat: Student;
  lane: Lane;
  index: number;
  at: number;
  correct: boolean;
  missed: boolean;
  done: boolean;
  human: boolean;
};
export type Opportunity = {
  name: string;
  team: number;
  at: number;
  bpm: number;
  turn: number;
  pitch: string;
  human: boolean;
  resolved?: number;
  correct?: boolean;
  timeout?: boolean;
  advance: number;
  invalid: string[];
};
export class Parallel {
  config: Config;
  rules: Rules;
  clock: Clock;
  seats: Student[];
  teams: Lane[];
  lanes: Lane[];
  device?: Device;
  controller?: DeviceController;
  bySeat = new Map<Student, Lane>();
  end: Simulation['end'] = null;
  events: Simulation['events'] = [];
  triggers: Simulation['triggers'] = [];
  population: Simulation['population'] = [];
  handoffs: Simulation['handoffs'] = [];
  checkpoints: Simulation['checkpoints'] = [];
  five: number | null = null;
  opportunities: Opportunity[] = [];
  sideAttempts = new Map<Student, number>();
  bonusEvents: { at: number; team: number; names: string[] }[] = [];
  inputs: (Action & { at: number })[] = [];
  skips: { from: number; to: number }[] = [];
  integrity: { at: number; reason: string }[] = [];
  idleWindows = new Map<Lane, number>();
  private invalid: string[] = [];
  private lastCheer = -Infinity;
  private alert = false;
  private closedTime = false;
  private boundary = 0;
  private opening = true;
  private prior = new Map<Student, string>();
  private onDeck = new Map<Student, number>();
  attempts: Attempt[] = [];
  turn = 0;
  bpm: number;
  opens = 0;
  deadline = 0;
  rotation = 0;
  finalAt?: number;
  winners: string[] = [];
  outcome = '';
  phaseName = '';
  showdownLap?: number;
  standings: Frame[] = [];
  private get protectedRound() {
    return this.phaseName === 'Build' || this.phaseName === 'Protected';
  }
  get target() {
    return this.rules.series?.goal ?? 10;
  }
  get cutoff() {
    const p = this.rules.series;
    if (this.rules.survival) return Infinity;
    if (this.timed) return Infinity;
    const byTime = this.timeClosure || p?.kind === 'Hybrid' ? 240000 : Infinity;
    return p?.promise
      ? Math.min(
          byTime,
          this.stop -
            Math.max(
              30000,
              ((Math.ceil(this.seats.length / this.rules.teams) + 2) * this.rules.beats * 60000) /
                this.rules.start,
            ),
        )
      : byTime;
  }
  get cue() {
    const p = this.rules.series;
    if (this.rules.survival)
      return this.rules.cap
        ? 'One point per note · Five correct to return'
        : 'One point per note · No returns';
    if (!p) return '';
    if (this.timed) {
      if (p.score.startsWith('Double'))
        return this.phaseName === 'Double points'
          ? 'Double points now!'
          : 'Double points · final ' + p.score.slice(-2) + ' seconds';
      return p.score === 'Streak'
        ? 'Every five in a row adds one · max five'
        : p.score === 'Practice'
          ? 'Shared practice point'
          : 'One point per correct turn';
    }
    if (this.protectedRound)
      return p.carry === 'Shields'
        ? 'Every ' + (p.kind === 'Hybrid' ? 15 : 6) + ' correct earns a shield · max two'
        : p.carry === 'Tie credit'
          ? 'Bank tie credits · max two'
          : 'No elimination yet';
    if (!this.rules.cap) return 'No recovery';
    if (this.now >= this.cutoff)
      return p.promise ? 'Recovery closed · earned turns honored' : 'Recovery closed';
    if (this.cutoff - this.now <= 20000)
      return 'Last chance to qualify · ' + Math.ceil((this.cutoff - this.now) / 1000) + ' s';
    return p.promise ? 'Qualify for a guaranteed turn' : 'Last team standing';
  }
  display(l: Lane) {
    if (this.rules.survival) return l.live.length + l.pending.length + ' in · ' + l.score + ' pts';
    if (this.timed) return l.score + ' pts';
    if (this.protectedRound)
      return (
        l.build +
        ' correct' +
        (this.rules.series?.carry === 'Shields'
          ? ' · ' + l.shields + ' shields'
          : this.rules.series?.carry === 'Tie credit'
            ? ' · ' + l.credit + ' credits'
            : '')
      );
    return (
      l.live.length +
      ' in' +
      (l.shields ? ' · ' + l.shields + ' safe' : '') +
      (l.credit ? ' · ' + l.credit + ' credits' : '')
    );
  }
  private snapshot() {
    const p = this.rules.series;
    if (!p) return;
    this.standings.push({
      at: this.now,
      opening: this.attempts.length ? this.opens : undefined,
      stage: this.phaseName,
      bpm: this.bpm,
      values: this.teams.map((l) => strength(l, p, this.phaseName)),
      live: this.teams.map((l) => l.live.length),
      shields: this.teams.map((l) => l.shields),
    });
  }
  private promised(s: Student) {
    return !!this.rules.series?.promise && s.cycle?.qualified !== undefined && s.cycle.opened === undefined;
  }
  private get obligations() {
    return this.seats.some((s) => this.promised(s));
  }
  private limit() {
    if (this.rules.survival) {
      this.winners = best(this.teams, this.rules.survival.winner).map(String);
      this.end = 'natural';
      this.outcome = 'Time limit';
      return;
    }
    const values = this.lanes.map((l) => strength(l, this.rules.series!, this.phaseName));
    this.winners = this.lanes.filter((l) => values[l.id] === Math.max(...values)).map((l) => String(l.id));
    this.end = 'natural';
    this.outcome = this.winners.length > 1 ? 'Shared lead at limit' : 'Leader at limit';
  }
  constructor(config: Config, options: Rules, device?: Device) {
    this.rules = checkRules(options);
    if (options.format === 'Original') throw Error('Use the Worker control');
    this.config = validate(structuredClone(config));
    this.clock = new Clock(config.horizon);
    this.bpm = options.start;
    const profiles = classroom(config);
    this.seats = profiles.map((p) => new Student(p));
    const p = options.series;
    const groups = assign(this.seats, config.seed + (p?.draw ?? 0), options, device);
    if (p?.order)
      for (const g of groups) {
        const draw = stream(config.seed, p.order, 'representatives');
        const ranks = new Map(g.map((s) => [s, draw()]));
        g.sort((a, b) => ranks.get(a)! - ranks.get(b)!);
      }
    if (p) this.phaseName = phase(p, 0, 0, options.duration * 1000);
    if (device) {
      this.device = device;
      this.controller = new DeviceController(device.index, device.range);
      this.controller.replace(profiles);
    }
    this.teams = this.lanes = groups.map((members, i) => new Lane(i, members, options.lives));
    for (const l of this.lanes) for (const s of l.members) this.bySeat.set(s, l);
    if (p?.small)
      for (const l of this.teams) if (l.members.length < this.seats.length / this.teams.length) l.shields++;
    this.snapshot();
    this.population.push({ at: 0, count: this.seats.length });
    this.checkWinners();
    this.prepare(60000 / this.bpm);
  }
  get now() {
    return this.clock.now;
  }
  get timed() {
    return this.rules.format === 'Team Relay';
  }
  get stop() {
    return this.timed || this.rules.series ? this.rules.duration * 1000 : Infinity;
  }
  get human() {
    return this.device ? this.seats[this.device.index] : undefined;
  }
  get r() {
    return {
      remaining: this.lanes.flatMap((l) => l.live.map((s) => s.p.name)),
      pending: this.lanes.flatMap((l) => l.pending.map((s) => s.p.name)),
    };
  }
  get grid() {
    return {
      turn: this.turn,
      opens: this.opening ? 0 : this.opens,
      bpm: this.bpm,
      // A shortened window must not pre-schedule a click on the next downbeat.
      beats: this.opening ? this.rules.beats : Math.round((this.boundary - this.opens) / this.beat),
    };
  }
  get beat() {
    return 60000 / this.bpm;
  }
  get stage() {
    if (this.rules.series) return this.phaseName;
    return this.finalAt !== undefined ? 'Championship' : this.rules.format;
  }
  private log(s: Student, text: string) {
    this.events.push({ name: s.p.name, at: this.now, text });
    s.record(this.now, text);
  }
  private get timeClosure() {
    return ['Either', 'Four minutes'].includes(this.rules.closure);
  }
  private closed(l: Lane) {
    if (this.rules.survival) return !this.config.doghouse || !this.rules.cap;
    return (
      !this.config.doghouse ||
      this.rules.cap === 0 ||
      l.finished !== undefined ||
      !l.live.length ||
      this.now >= this.cutoff ||
      (['Either', 'Final three'].includes(this.rules.closure) && l.live.length <= 3)
    );
  }
  private sideline(s: Student) {
    this.sideAttempts.set(s, s.scores.practice.attempts);
    s.status = 'out';
    s.sidelines = this.rules.sidelines;
    if (s.cycle && s.cycle.returned === undefined) s.cycle.closed ??= this.now;
    s.practicing = false;
    s.game = undefined;
    s.due = Infinity;
    if (s.activity !== 'away') s.change(this.now, 'watch', 'Sidelines');
    this.log(s, 'Finished competing');
  }
  private close(l: Lane) {
    if (!this.closed(l)) return;
    for (const s of l.members)
      if ((s.status === 'recovering' || s.status === 'eligible') && !this.promised(s)) this.sideline(s);
    l.pending = l.pending.filter((s) => this.promised(s));
  }
  private checkWinners() {
    if (this.timed) return;
    if (this.rules.survival) {
      const alive = this.teams.filter(contending);
      if (alive.length <= 1) {
        this.winners = (alive.length ? alive : this.teams.filter((l) => l.finished === this.now)).map((l) =>
          String(l.id),
        );
        this.outcome = alive.length ? 'Last team' : 'Shared exit';
        this.end = 'natural';
      }
      return;
    }
    if (this.rules.format === 'Heats') {
      for (const l of this.lanes)
        if (l.live.length === 1 && l.finished === undefined) {
          l.finished = this.now;
          this.close(l);
          const winner = l.live[0]!;
          winner.status = 'ready';
          winner.game = undefined;
          winner.due = Infinity;
          this.log(winner, this.finalAt === undefined ? 'Heat won' : 'Champion');
        }
      if (this.lanes.every((l) => l.finished !== undefined)) {
        if (this.finalAt !== undefined) {
          this.winners = [this.lanes[0]!.live[0]!.p.name];
          this.end = 'natural';
          this.outcome = 'Champion';
          return;
        }
        this.finalAt = this.now;
        const finalists = this.lanes.map((l) => l.live[0]!).sort((a, b) => a.p.ready - b.p.ready);
        const final = new Lane(6, finalists, this.rules.lives);
        this.lanes = [final];
        for (const s of finalists) this.bySeat.set(s, final);
      }
    } else {
      const alive = this.lanes.filter((l) => l.live.length);
      if (this.rules.series?.promise && this.obligations) return;
      if (alive.length <= 1) {
        const winners = alive.length ? alive : this.lanes.filter((l) => l.finished === this.now);
        this.winners = winners.map((l) => String(l.id));
        this.end = 'natural';
        this.outcome = alive.length ? 'Last team' : 'Shared win';
      }
    }
  }
  get goalProgress() {
    const n = this.teams.reduce((sum, l) => sum + l.opportunities, 0);
    return n ? Math.min(100, Math.floor((100 * this.teams.reduce((sum, l) => sum + l.score, 0)) / n)) : 0;
  }
  private timedEnd() {
    const o = this.rules;
    if (o.scoring === 'Cooperative') {
      const total = this.teams.reduce((n, l) => n + l.score, 0),
        opps = this.teams.reduce((n, l) => n + l.opportunities, 0);
      this.outcome = total * 100 >= o.goal * opps ? 'Class goal met' : 'Class goal missed';
    } else {
      const scores = this.teams.map((l) => l.points(o) + (o.scoring === 'Lives' ? l.lives : 0));
      this.winners = this.teams
        .filter((l) => scores[l.id] === Math.max(...scores))
        .map((l) => String(l.id));
      this.outcome = this.winners.length === 1 ? 'High score' : 'Shared win';
    }
    this.end = 'natural';
  }
  private prepare(at: number) {
    this.opening = true;
    this.boundary = at;
    this.roles();
    this.schedule();
  }
  upcoming(l: Lane) {
    if (this.rules.survival) {
      if (this.deadline + (this.rules.beats * 60000) / this.rules.maximum > this.stop) return;
      if (l.next) return l.next;
      // A solo incumbent normally repeats. Do not announce a claimant
      // in their place until a safe return has been reserved.
      if (l.live.length) return;
      const first = l.pending[0];
      if (first && this.deadline - first.cycle!.qualified! >= this.beat) return first;
      return;
    }

    if (l.queue.length === 1 && this.rules.placement !== 'Tail' && l.pending.length) return l.pending[0];
    return l.next;
  }
  private roles() {
    const { config: c, now } = this;
    for (const s of this.seats) {
      const l = this.bySeat.get(s)!;
      const external = this.controller?.controls(s);
      const next =
        l.finished === undefined &&
        this.boundary !== this.stop &&
        (this.opening ? l.active : this.upcoming(l)) === s;
      if (next && s.status === 'ready') {
        this.onDeck.set(s, now);
        if (!external) {
          if (!c.legacy) s.notice = notice(s, now, c, true);
          s.announce(now, s.notice?.recognized);
        } else s.status = 'next';
        s.game = undefined;
        s.due = Infinity;
        this.log(s, 'Up next');
      } else if (!next && s.status === 'next') {
        s.status = 'ready';
        s.notice = undefined;
        this.onDeck.delete(s);
      }
      if (external) {
        this.controller!.waiting(
          s,
          this.rules.survival
            ? s.status === 'recovering' || (s.status === 'ready' && !owed(s))
            : s.status === 'ready' || s.status === 'eligible' || s.status === 'recovering' || !!s.sidelines,
        );
        continue;
      }
      if ((s.status === 'ready' || s.sidelines) && this.prior.get(s) !== s.status) s.decide(now, c);
      this.prior.set(s, s.status);
      if (this.rules.survival && (s.status === 'out' || owed(s))) {
        s.practicing = false;
        s.due = Infinity;
        if (s.activity !== 'away') s.change(now, 'watch', 'Watching');
        continue;
      }
      if (s.status === 'out' && !s.sidelines) continue;
      s.update(now, c, false);
    }
  }
  private open() {
    const { now, config: c, rules: o } = this;
    this.opening = false;
    this.bpm = this.tempo();
    this.opens = now;
    if (o.series) {
      this.phaseName = phase(o.series, now, this.rotation, this.stop);
      if (this.phaseName === 'Showdown') this.showdownLap ??= this.rotation;
    }
    this.deadline = now + o.beats * this.beat;
    this.boundary = this.deadline + (o.handoff === 'Transition' ? this.beat : 0);
    this.turn++;
    this.attempts = [];
    for (const lane of this.lanes) {
      if (lane.finished !== undefined) continue;
      if (this.rules.survival && !lane.active) {
        this.idleWindows.set(lane, (this.idleWindows.get(lane) ?? 0) + 1);
        continue;
      }
      const s = lane.active!;
      const human = !!this.controller?.controls(s);
      if (s.status !== 'next' && !human && !c.legacy) s.notice = notice(s, now, c, false);
      const index = Math.floor(s.p.pitches() * s.p.range.pool.length);
      const pitch = pitchLabel(s.p.range.pool[index]!);
      s.status = 'active';
      s.game = undefined;
      s.due = Infinity;
      s.turns++;
      s.firstTurn ??= now;
      s.lastTurn = now;
      if (s.lastEnd !== undefined) s.waits.push(now - s.lastEnd);
      if (s.cycle?.returned !== undefined) s.cycle.opened ??= now;
      const answer = human
        ? { elapsed: Infinity, correct: false, missed: false }
        : syntheticAnswer(s, c, now, index, this.bpm, this.handoffs);
      const at = answer.missed ? this.deadline : Math.min(this.deadline, now + answer.elapsed);
      this.attempts.push({
        seat: s,
        lane,
        index,
        at,
        correct: answer.correct,
        missed: answer.missed,
        done: false,
        human,
      });
      this.opportunities.push({
        name: s.p.name,
        team: lane.id,
        at: now,
        turn: this.turn,
        pitch,
        human,
        bpm: this.bpm,
        advance: now - (this.onDeck.get(s) ?? now),
        invalid: human ? this.invalid : [],
      });
      this.onDeck.delete(s);
      if (!answer.missed) {
        s.change(now, 'play', 'Reading ' + pitch);
        if (!human) s.music(now);
      }
      this.log(s, 'Open · ' + pitch);
    }
    this.roles();
  }
  private tempo() {
    const o = this.rules;
    const tier =
      o.tempo === 'Time'
        ? Math.floor(this.now / (o.seconds * 1000))
        : o.tempo === 'Windows'
          ? Math.floor(this.turn / o.windows)
          : this.rotation;
    return Math.min(o.maximum, o.start + tier * o.increase);
  }
  private resolve(a: Attempt) {
    const { seat: s, lane: l, human } = a,
      { now } = this;
    a.done = true;
    const timeout = now >= this.deadline;
    const correct = !timeout && a.correct;
    a.correct = correct;
    const op =
      this.opportunities[this.opportunities.length - this.attempts.length + this.attempts.indexOf(a)]!;
    Object.assign(op, { resolved: now, timeout, correct });
    if (human) this.invalid = [];
    if (correct) s.firstSuccess ??= now;
    if (!correct && !this.timed && !this.protectedRound && !l.shields)
      s.beforeOut ??= s.scores.play.correct;
    if (timeout) {
      if (a.missed) {
        s.missed++;
        this.triggers.push({ at: now, reason: 'Missed cue' });
      } else if (!human) s.slow++;
    } else if (!human) s.attempt(now, 'play', correct);
    else {
      s.scores.play.attempts++;
      s.scores.play.correct += Number(correct);
    }
    if (s.activity === 'play') s.change(now, 'watch', 'Answer resolved');
    s.lastEnd = now;
    this.log(s, timeout ? 'Timeout' : correct ? 'Correct' : 'Wrong note');
    l.resolve(correct, this.rules);
    if (this.rules.survival && !correct) {
      this.eliminate(l, s);
      this.roles();
    }
    const p = this.rules.series;
    if (correct && p) {
      if (this.timed) {
        const extra = bonus(p, this.opens, this.stop, l.streak, l.bonus);
        l.score += extra;
        l.bonus += extra;
      } else if (this.protectedRound) {
        l.build++;
        const unit = p.kind === 'Hybrid' ? 15 : 6;
        if (l.build === unit || l.build === 2 * unit) {
          if (p.carry === 'Shields') l.shields++;
          if (p.carry === 'Tie credit') l.credit++;
        }
      }
    }
    if (this.rules.handoff === 'Responsive' && this.attempts.every((t) => t.done)) {
      this.boundary = Math.min(
        this.deadline,
        this.opens + Math.max(2, Math.ceil((now - this.opens + 400) / this.beat)) * this.beat,
      );
    }
  }
  private eliminate(l: Lane, s: Student) {
    l.live.splice(l.live.indexOf(s), 1);
    s.cycles.push({ out: this.now, extra: 0 });
    s.practicing = false;
    s.game = undefined;
    const count = s.cycles.filter((x) => x.returned !== undefined).length;
    if (this.closed(l) || (this.rules.cap >= 0 && count >= this.rules.cap)) {
      this.sideline(s);
      return;
    }
    s.status = 'recovering';
    if (!this.controller?.controls(s)) s.decide(this.now, this.config);
    this.log(s, 'Doghouse');
  }
  private admit(l: Lane, s: Student) {
    s.cycle!.returned = this.now;
    s.status = 'ready';
    s.game = undefined;
    s.due = Infinity;
    s.practicing = false;
    l.live.push(s);
    this.log(s, 'Readmitted');
  }
  private survivalHandoff() {
    const spec = this.rules.survival!;
    for (const l of this.teams) {
      if (l.finished !== undefined) continue;
      const a = this.attempts.find((t) => t.lane === l);
      if (a) {
        l.queue.shift();
        if (a.correct) {
          a.seat.status = 'ready';
          a.seat.notice = undefined;
          a.seat.practicing = false;
        }
        if (!l.queue.length) {
          l.laps++;
          l.queue = [...l.live];
        }
      }
      // An empty lane has no announced incumbent. A claim made within
      // one beat of the opening waits one more window for a safe cue.
      while (l.pending.length) {
        const s = l.pending[0]!;
        if (!l.queue.length && this.now - s.cycle!.qualified! < this.beat) break;
        l.pending.shift();
        const vacant = !l.queue.length;
        this.admit(l, s);
        if (vacant)
          this.onDeck.set(s, Math.max(s.cycle!.qualified!, this.now - this.beat * this.rules.beats));
        place(
          l,
          s,
          spec.placement,
          Math.floor((this.stop - this.now + 1e-6) / (this.beat * this.rules.beats)),
        );
      }
      if (!l.live.length && spec.stall) {
        for (const s of l.members)
          if (
            s.status === 'recovering' &&
            this.now - Math.max(s.cycle!.out, s.lastMusic) >= spec.stall * 1000
          )
            this.sideline(s);
      }
      if (!contending(l)) l.finished = this.now;
    }
  }
  private legacyHandoff() {
    for (const a of this.attempts) {
      const { lane: l, seat: s } = a;
      l.queue.shift();
      const priority = l.priority === s;
      if (priority) l.priority = undefined;
      s.status = 'ready';
      s.notice = undefined;
      s.practicing = false;
      if (!this.timed && !a.correct && !this.protectedRound) {
        if (l.shields) {
          l.shields--;
          l.spent++;
          this.log(s, 'Shield used');
        } else this.eliminate(l, s);
      }
      if (this.rules.series?.promise && l.pending.length) {
        // Reserve the already announced seat. New claims follow older promises.
        let index = Math.min(1, l.queue.length);
        while (index < l.queue.length && this.promised(l.queue[index]!)) index++;
        for (const claimant of l.pending.splice(0)) {
          this.admit(l, claimant);
          l.queue.splice(index++, 0, claimant);
        }
      }
      if (!l.live.length) l.finished = this.now;
      this.close(l);
      if (!l.live.length) continue;
      if (!l.queue.length) {
        l.laps++;
        const admitted = l.pending.splice(0);
        for (const p of admitted) this.admit(l, p);
        l.queue = [...l.live];
        if (this.rules.placement !== 'Tail' && admitted.length) {
          l.queue = [...admitted, ...l.queue.filter((p) => !admitted.includes(p))];
        }
      } else if (
        this.rules.placement === 'Priority' &&
        !priority &&
        !l.priority &&
        l.pending.length &&
        l.queue.length > 1
      ) {
        // Do not displace the announced player. Insert behind them.
        const p = l.pending.shift()!;
        this.admit(l, p);
        l.queue.splice(1, 0, p);
        l.priority = p;
      }
    }
  }
  private handoff() {
    if (this.rules.survival) this.survivalHandoff();
    else this.legacyHandoff();
    const live = this.lanes.filter(
      (l) => l.finished === undefined && (!this.rules.survival || l.live.length),
    );
    if (live.length && live.every((l) => l.laps > 0)) {
      this.rotation++;
      for (const l of live) {
        l.laps = 0;
        l.contributors.clear();
        l.rewarded = false;
      }
    }
    this.snapshot();
    this.checkWinners();
    if (
      !this.end &&
      this.rules.series?.finish === 'Two laps' &&
      this.showdownLap !== undefined &&
      this.rotation >= this.showdownLap + 2 &&
      !this.obligations
    )
      this.limit();
    const count = this.r.remaining.length;
    if (this.population.at(-1)?.count !== count) this.population.push({ at: this.now, count });
    this.attempts = [];
    if (this.end) return;
    if (this.finalAt === this.now) {
      this.prepare(this.now + this.beat);
      return;
    }
    if (this.now + (this.rules.beats * 60000) / this.tempo() > this.stop + 1e-6) {
      this.prepare(this.stop);
      return;
    }
    this.open();
  }
  private practice(s: Student, answer: NoteAnswer, human = false) {
    const { now, config: c } = this,
      l = this.bySeat.get(s)!,
      g = s.game!;
    const correct = g.answer(answer);
    const dog = s.status === 'recovering' || s.status === 'eligible';
    if (human) {
      if (this.rules.survival) s.lastMusic = now;
      const score = dog ? s.scores.doghouse : s.scores.practice;
      score.attempts++;
      score.correct += Number(correct);
      this.log(s, (dog ? 'Recovery' : 'Practice') + (correct ? ' ✓' : ' ×'));
    } else s.attempt(now, dog ? 'doghouse' : 'practice', correct);
    s.due = Infinity;
    if (s.status === 'eligible') s.cycle!.extra++;
    if (s.status === 'recovering') {
      s.cycle!.started ??= now;
      if (this.rules.series && !human)
        this.events.push({ at: now, name: s.p.name, text: 'Recovery ' + (correct ? '✓' : '×') });
      if (g.correct >= this.target && !this.closed(l)) {
        s.status = 'eligible';
        s.cycle!.qualified = now;
        l.pending.push(s);
        if (this.rules.survival) {
          s.practicing = false;
          s.game = undefined;
          s.due = Infinity;
          s.change(now, 'watch', 'Earned return');
        } else if (!human) s.practicing = s.p.behavior() < c.continuePractice;
        this.log(s, 'Qualified');
      }
    } else if (correct && this.timed && this.rules.bonus && s.status === 'ready' && l.contribute(s)) {
      this.bonusEvents.push({ at: now, team: l.id, names: [...l.contributors].map((t) => t.p.name) });
    }
    if (this.rules.series && !human && !dog)
      this.events.push({ at: now, name: s.p.name, text: 'Practice ' + (correct ? '✓' : '×') });
    if (!human) s.update(now, c, false);
    return correct;
  }
  private schedule() {
    this.clock.relay = Math.min(
      this.boundary,
      this.stop,
      !this.closedTime ? this.cutoff : Infinity,
      ...this.attempts.filter((a) => !a.done).map((a) => a.at),
    );
  }
  step() {
    if (this.end) return;
    const e = this.clock.next(this.seats);
    this.clock.now = e.at;
    const { now, config: c } = this;
    if (e.kind === 'stop') {
      this.end = 'horizon';
      return;
    }
    if (e.kind === 'practice') {
      const s = e.seat,
        g = s.game!;
      this.practice(s, s.correct ? g.pitch : { letter: g.pitch.letter === 'A' ? 'B' : 'A', accidental: 0 });
    } else if (e.kind === 'sample') {
      this.clock.sample += 5000;
      for (const s of this.seats)
        if (!this.controller?.controls(s))
          s.tick(
            now,
            c,
            false,
            this.rules.survival ? s.status === 'out' || owed(s) : s.status === 'out' && !s.sidelines,
          );
      const away = this.seats.filter((s) => s.activity === 'away').length / this.seats.length;
      if (away >= 0.1 && !this.alert) this.triggers.push({ at: now, reason: '10% away' });
      this.alert = away >= 0.1;
      if (now === 300000) this.five = 1 - away;
      if (now <= 300000 && now % 60000 === 0) this.checkpoints.push(checkpoint(this));
    } else {
      if (now >= this.cutoff && !this.closedTime) {
        this.closedTime = true;
        for (const l of this.lanes) this.close(l);
        this.roles();
      }
      for (const a of this.attempts) if (!a.done && a.at <= now) this.resolve(a);
      if (now >= this.stop) {
        if (this.rules.series && this.attempts.length) this.handoff();
        if (!this.end) {
          if (this.timed) this.timedEnd();
          else this.limit();
          if (this.rules.series && this.standings.at(-1)?.at !== now) this.snapshot();
        }
        if (now <= 300000 && now % 60000 === 0) {
          if (now === 300000)
            this.five = 1 - this.seats.filter((s) => s.activity === 'away').length / this.seats.length;
          this.checkpoints.push(checkpoint(this));
        }
        return;
      }
      if (now >= this.boundary) {
        if (this.opening) this.open();
        else this.handoff();
      }
      this.schedule();
    }
  }
  advance(to = Infinity) {
    if (to < this.now) throw Error('Monotonic timestamps required');
    while (!this.end && this.clock.next(this.seats).at <= to) this.step();
    if (!this.end) this.clock.now = to;
  }
  get skipReason() {
    const s = this.human;
    if (this.end) return 'Finished';
    if (!s || !this.controller?.enabled) return 'Observer';
    if (this.rules.survival && owed(s)) return 'Return earned';
    if (s.status === 'recovering') return 'Earn ' + this.target + ' correct first';
    if (s.status === 'out') return 'Sidelines';
    const lane = this.bySeat.get(s)!;
    if (
      ['active', 'next'].includes(s.status) ||
      lane.queue[2] === s ||
      this.upcoming(lane) === s ||
      (s.status === 'eligible' && this.rules.placement !== 'Tail' && lane.queue.length <= 2)
    )
      return 'Real-time lead-in';
    return '';
  }
  flag(reason: string) {
    this.integrity.push({ at: this.now, reason });
    if (this.controller?.enabled && ['next', 'active'].includes(this.human!.status))
      this.invalid.push(reason);
  }
  act(input: Action) {
    const s = this.human,
      at = this.now;
    if (!s || !this.controller || this.end || (!this.controller.enabled && input.kind !== 'control'))
      return false;
    let result = true;
    if (input.kind === 'answer') {
      const a = this.attempts.find((a) => a.seat === s);
      if (!a || !a.human || a.done || input.turn !== this.turn || at >= this.deadline) return false;
      a.correct = input.answer === spelling(s.p.range.pool[a.index]!);
      this.resolve(a);
      this.schedule();
    } else if (input.kind === 'practice') {
      if (!s.game) return false;
      result = this.practice(s, input.answer, true);
    } else if (input.kind === 'skip') {
      if (this.skipReason) return false;
      while (!this.skipReason) this.step();
      this.skips.push({ from: at, to: this.now });
    } else if (input.kind === 'control') {
      if (!['ready', 'out'].includes(s.status) || this.controller.enabled === input.enabled) return false;
      this.controller.enabled = input.enabled;
      s.due = Infinity;
      s.game = undefined;
      s.practicing = false;
      s.change(at, 'watch', 'Control change');
      this.invalid = [];
      this.prior.delete(s);
      this.roles();
    } else {
      if (
        !this.rules.sidelines ||
        s.status !== 'out' ||
        at - this.lastCheer < 5000 ||
        !['Bravo', 'Go team', 'Encore'].includes(input.value)
      )
        return false;
      this.lastCheer = at;
      const l = this.finalAt !== undefined ? this.lanes[0]! : this.bySeat.get(s)!;
      l.cheers++;
      l.cheerUntil = at + 2500;
    }
    this.inputs.push({ ...input, at });
    return result;
  }
  recording() {
    return {
      version: 2,
      config: this.config,
      rules: this.rules,
      device: this.device,
      inputs: this.inputs,
      until: this.now,
    };
  }
}
export function replayParallel(data: ReturnType<Parallel['recording']>) {
  const m = new Parallel(data.config, data.rules, data.device);
  for (const { at, ...action } of data.inputs) {
    m.advance(at);
    m.act(action);
  }
  m.advance(data.until);
  return m;
}
