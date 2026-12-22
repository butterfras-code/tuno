import type { Student } from './behavior.ts';
import { stream } from './random.ts';

export const formats = ['Original', 'Heats', 'Teams', 'Team Relay'] as const;
export type Format = (typeof formats)[number];
export const identities = [
  'Unstoppable Uno',
  'Powerful Percy',
  'Tenacious Trooper',
  'Daring Daisy',
  'Outrageous Ollie',
  'Speedy Squirrels',
];
export const rules = {
  format: 'Team Relay' as Format,
  teams: 6,
  assignment: 'Random' as 'Random' | 'Section' | 'Proficiency' | 'Preference',
  beats: 4,
  handoff: 'Fixed' as 'Fixed' | 'Transition' | 'Responsive',
  tempo: 'Rotation' as 'Rotation' | 'Time' | 'Windows',
  seconds: 30,
  windows: 10,
  start: 60,
  increase: 10,
  maximum: 180,
  duration: 300,
  scoring: 'Points' as 'Points' | 'Streak' | 'Accuracy' | 'Cooperative' | 'Lives',
  goal: 75,
  lives: 5,
  bonus: false,
  cap: -1,
  closure: 'Final three' as 'Final three' | 'Four minutes' | 'Either' | 'Open',
  placement: 'Tail' as 'Tail' | 'Front' | 'Priority',
  sidelines: true,
  investment: {
    opportunity: 0.45,
    success: 0.3,
    team: 0,
    practice: 0.12,
    elimination: 0.2,
    section: 0,
    recency: 60,
  },
};
export type Rules = typeof rules & {
  survival?: import('./survival.ts').Survival;
  series?: import('./finalists.ts').Options;
};
export function checkRules(o: Rules) {
  for (const [value, min, max] of [
    [o.teams, 2, 6],
    [o.beats, 2, 8],
    [o.start, 30, 240],
    [o.increase, 0, 60],
    [o.maximum, o.start, 300],
    [o.seconds, 5, 600],
    [o.windows, 1, 100],
    [o.duration, 30, 1800],
    [o.cap, -1, 3],
    [o.lives, 1, 100],
    [o.goal, 1, 100],
    [o.investment.recency, 1, 600],
  ] as const)
    if (!Number.isInteger(value) || value < min || value > max)
      throw Error('Check competition settings, including starting and maximum BPM.');
  for (const [key, value] of Object.entries(o.investment))
    if (key !== 'recency' && !(value >= 0 && value <= 1))
      throw Error('Investment weights must be between zero and one.');
  return structuredClone(o);
}
export function assign(seats: Student[], seed: number, o: Rules, choice?: { index: number; team: number }) {
  const n = Math.min(o.teams, seats.length);
  const groups = Array.from({ length: n }, () => [] as Student[]);
  const cap = groups.map((_, i) => Math.floor(seats.length / n) + Number(i < seats.length % n));
  const draw = stream(seed, 'teams');
  const order = seats.map((s) => ({ s, k: draw() })).sort((a, b) => a.k - b.k);
  if (o.assignment === 'Section') order.sort((a, b) => seats.indexOf(a.s) - seats.indexOf(b.s));
  if (o.assignment === 'Proficiency') order.sort((a, b) => b.s.p.npm - a.s.p.npm);
  // Rebalance repeated classes within ability bands, retaining all traits.
  if (o.assignment === 'Proficiency' && o.series?.draw) {
    for (let i = 0; i < order.length; i += n) {
      const band = order.slice(i, i + n).sort((a, b) => a.k - b.k);
      order.splice(i, band.length, ...band);
    }
  }
  order.forEach(({ s }, i) => {
    if (o.assignment === 'Proficiency') {
      groups[Math.floor(i / n) % 2 ? n - 1 - (i % n) : i % n]!.push(s);
      return;
    }
    const preferred = Math.floor(stream(seed, s.p.key, 'preference')() * n);
    const available = groups.map((_, j) => j).filter((j) => groups[j]!.length < cap[j]!);
    const first = available[0]!;
    const j =
      o.assignment === 'Preference'
        ? available.includes(preferred)
          ? preferred
          : available[Math.floor(draw() * available.length)]!
        : first;
    groups[j]!.push(s);
  });
  if (choice && choice.team >= 0 && choice.team < n) {
    const who = seats[choice.index]!,
      from = groups.find((g) => g.includes(who))!,
      to = groups[choice.team]!;
    if (from !== to) {
      from[from.indexOf(who)] = to[0]!;
      to[0] = who;
    }
  }
  return groups.map((g) => g.sort((a, b) => a.p.ready - b.p.ready));
}

export class Lane {
  id: number;
  members: Student[];
  live: Student[];
  queue: Student[];
  pending: Student[] = [];
  laps = 0;

  priority?: Student;
  finished?: number;
  shields = 0;
  spent = 0;
  credit = 0;
  build = 0;
  score = 0;
  opportunities = 0;
  correct = 0;
  streak = 0;
  lives: number;
  bonus = 0;
  contributors = new Set<Student>();
  rewarded = false;
  cheers = 0;
  cheerUntil = 0;
  constructor(id: number, members: Student[], lives: number) {
    this.id = id;
    this.members = members;
    this.live = [...members];
    this.queue = [...members];
    this.lives = lives;
  }
  get active() {
    return this.queue[0];
  }
  get next() {
    return this.queue[1] ?? this.live.find((s) => s !== this.active);
  }
  points(o: Rules) {
    if (o.scoring === 'Accuracy')
      return this.opportunities
        ? Math.round((10000 * this.score) / (this.opportunities + this.bonus)) / 100
        : 0;
    return this.score;
  }
  resolve(correct: boolean, o: Rules) {
    this.opportunities++;
    this.streak = correct ? this.streak + 1 : 0;
    if (correct) {
      this.correct++;
      this.score += 1 + Number(o.scoring === 'Streak' && this.streak % 3 === 0);
    } else if (o.scoring === 'Lives' && this.lives > 0) this.lives--;
  }
  contribute(s: Student) {
    if (this.rewarded || this.members.length < 2) return false;
    this.contributors.add(s);
    if (this.contributors.size < Math.max(2, Math.ceil(this.members.length / 2))) return false;
    this.bonus++;
    this.score++;
    this.rewarded = true;
    return true;
  }
}
