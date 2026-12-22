import type { Notice } from './switching.ts';
import type { Profile } from './classroom.ts';
import type { Config } from './config.ts';
import { clamp } from './random.ts';
import { Doghouse } from '../src/apps/tunotes/engine/doghouse.ts';
import { response } from './music.ts';

export type Activity = 'watch' | 'play' | 'practice' | 'doghouse' | 'away';
export type Status = 'ready' | 'next' | 'active' | 'recovering' | 'eligible' | 'out';
export type Cycle = {
  out: number;
  started?: number;
  qualified?: number;
  returned?: number;
  opened?: number;
  closed?: number;
  extra: number;
};
const score = () => ({ attempts: 0, correct: 0 });
export class Student {
  p: Profile;
  status: Status = 'ready';
  activity: Activity = 'watch';
  attention = 1;
  confidence = 0.7;
  frustration = 0;
  lastMusic = 0;
  longest = 0;
  lastTurn?: number;
  lastEnd?: number;
  notice?: Notice;
  firstTurn?: number;
  firstSuccess?: number;
  beforeOut?: number;
  turns = 0;
  missed = 0;
  slow = 0;
  waits: number[] = [];
  cycles: Cycle[] = [];
  scores = { play: score(), practice: score(), doghouse: score() };
  time = { watch: 0, play: 0, practice: 0, doghouse: 0, away: 0 };
  since = 0;
  due = Infinity;
  back = Infinity;
  sidelines?: boolean;
  practicing = false;
  correct = false;
  game?: Doghouse;
  reason = 'Following the relay';
  log: { at: number; text: string }[] = [];
  history: { at: number; attention: number; activity: Activity; game: number }[] = [];
  constructor(profile: Profile) {
    this.p = profile;
  }
  get engagement() {
    return this.activity === 'away'
      ? 0
      : this.activity === 'watch' || this.activity === 'play'
        ? this.attention
        : this.attention * this.p.awareness;
  }
  get cycle() {
    return this.cycles.at(-1);
  }
  record(at: number, text: string) {
    this.log.push({ at, text });
    if (this.log.length > 12) this.log.shift();
  }
  change(now: number, a: Activity, why: string) {
    if (this.activity !== a) {
      this.time[this.activity] += now - this.since;
      this.since = now;
      this.activity = a;
      this.due = Infinity;
      this.record(now, why);
    }
    this.reason = why;
  }
  music(now: number) {
    this.longest = Math.max(this.longest, now - this.lastMusic);
    this.lastMusic = now;
    this.attention = 1;
  }
  attempt(now: number, mode: keyof Student['scores'], correct: boolean) {
    this.music(now);
    const score = this.scores[mode];
    score.attempts++;
    if (correct) score.correct++;
    this.confidence = clamp(this.confidence + (correct ? 0.025 : -0.1));
    this.frustration = clamp(this.frustration + (correct ? -0.04 : 0.18 * (1 - this.p.resilience)));
  }
  decide(_now: number, c: Config) {
    if (this.activity === 'away' || this.status === 'next' || this.status === 'active') return;
    const p = this.p;
    let practice = false;
    if (this.status === 'recovering') {
      practice =
        this.practicing ||
        p.behavior() < clamp(c.startRecovery + (p.resilience - 0.6) * 0.25 - this.frustration * 0.25);
    } else if (this.status === 'eligible') practice = this.practicing;
    else if (this.status === 'ready' || (this.sidelines ?? c.doghouse)) {
      practice =
        p.style === 0 ||
        (p.style === 1 && p.behavior() < clamp(p.motivation - 0.1 - this.frustration * 0.3));
    }
    this.practicing = practice;
  }
  update(now: number, c: Config, final: boolean) {
    if (this.activity === 'away') return;
    if (this.status === 'active') {
      if (this.reason.startsWith('Eyes up')) this.reason = 'Receiving cue';
      return;
    }
    const dog =
      this.status === 'recovering' ||
      this.status === 'eligible' ||
      (this.status === 'out' && !this.sidelines && c.doghouse);
    if (!dog && ((this.status !== 'ready' && !this.sidelines) || final)) this.game = undefined;
    if (!this.practicing || (!dog && ((this.status !== 'ready' && !this.sidelines) || final))) {
      this.change(
        now,
        'watch',
        this.status === 'next'
          ? 'Up next · practice paused'
          : this.status === 'eligible'
            ? 'Qualified · watching'
            : final
              ? 'Final three · watching'
              : this.status === 'out'
                ? 'Out · watching'
                : this.status === 'recovering'
                  ? 'Considering recovery'
                  : 'Following the competition',
      );
      return;
    }
    this.change(
      now,
      dog ? 'doghouse' : 'practice',
      this.status === 'eligible'
        ? 'Qualified · continued practice'
        : this.status === 'out'
          ? 'Re-entry closed · optional practice'
          : dog
            ? 'Earning ten correct'
            : 'Private practice',
    );
    if (this.due !== Infinity) return;
    if (this.status === 'recovering' && this.cycle!.started === undefined) this.cycle!.started = now;
    this.game ??= new Doghouse(this.p.range, this.p.privateNotes);
    const r = response(this.p, c, this.game.index);
    this.due = now + r.elapsed;
    this.correct = r.correct;
  }
  tick(now: number, c: Config, final: boolean, paused = false) {
    const p = this.p;
    if (this.activity === 'away' && now >= this.back) {
      this.attention = 0.8;
      this.change(now, 'watch', 'Refocused after a break');
      this.decide(now, c);
    } else if (this.activity === 'watch' && this.status !== 'next') {
      const threshold = p.patience * (1 + (c.novelty ? 0.25 * clamp((180000 - now) / 120000) : 0));
      const idle = (now - this.lastMusic) / 1000;
      if (idle > threshold) {
        this.attention = clamp(
          this.attention - 0.08 * (0.5 + p.distractibility) * (1.2 - 0.4 * p.competitiveness),
        );
        const risk = (1 - this.attention) * p.distractibility * 0.5;
        const draw = p.behavior();
        if (draw < risk) {
          this.back = now + p.recovery * 1000;
          this.change(
            now,
            'away',
            Math.round(idle) +
              's without music exceeded ' +
              Math.round(threshold) +
              's patience. Attention ' +
              Math.round(this.attention * 100) +
              '%, draw ' +
              draw.toFixed(3) +
              ' below risk ' +
              risk.toFixed(3) +
              '.',
          );
        }
      }
    }
    if (!paused) {
      if (now % 20000 === 0) this.decide(now, c);
      this.update(now, c, final);
    }
    this.history.push({
      at: now,
      attention: this.attention,
      game: this.engagement,
      activity: this.activity,
    });
  }
  announce(now: number, recognized?: boolean) {
    this.status = 'next';
    if (recognized !== false) this.attention += 0.4 * (1 - this.attention);
    this.record(
      now,
      recognized === false ? 'Advance cue not noticed' : 'Announced next · partial attention recovery',
    );
    if (this.activity === 'away' && (recognized ?? this.p.noticing() < this.p.awareness))
      this.change(now, 'watch', 'Heard the advance cue');
  }
}
