import { rules, type Rules, type Lane } from './formats.ts';

export const finalists = ['Relay', 'Survival', 'Hybrid'] as const;
export type Finalist = (typeof finalists)[number];
export const options = {
  kind: 'Relay' as Finalist,
  score: 'Point' as 'Point' | 'Streak' | 'Double 30' | 'Double 60' | 'Practice',
  protection: 'None' as 'None' | 'One lap' | 'Two laps' | '60 seconds',
  carry: 'Shields' as 'Shields' | 'Tie credit' | 'None',
  goal: 10,
  promise: false,
  small: false,
  finish: 'Standing' as 'Standing' | 'Two laps' | 'Proportion',
  draw: 0,
  order: 0,
};
export type Options = typeof options;
export function finalist(kind: Finalist, size = 50, change: Partial<Options> = {}): Rules {
  const hybrid = kind === 'Hybrid';
  return {
    ...rules,
    teams: Math.max(2, Math.min(6, Math.floor(size / 3))),
    format: kind === 'Relay' ? 'Team Relay' : 'Teams',
    increase: 5,
    duration: kind === 'Relay' ? 300 : 360,
    cap: hybrid ? 1 : 2,
    placement: 'Priority',
    closure: 'Either',
    bonus: change.score === 'Practice',
    series: { ...options, kind, goal: hybrid ? 5 : 10, promise: hybrid, ...change },
  };
}
export function phase(p: Options, opens: number, lap: number, stop: number) {
  if (p.kind === 'Relay') return double(p, opens, stop) ? 'Double points' : 'Team Relay';
  if (p.kind === 'Hybrid') return opens < 120000 ? 'Build' : opens < 240000 ? 'Survive' : 'Showdown';
  return (
    p.protection === '60 seconds'
      ? opens < 60000
      : lap < (p.protection === 'One lap' ? 1 : p.protection === 'Two laps' ? 2 : 0)
  )
    ? 'Protected'
    : 'Team Survival';
}
export function double(p: Options, at: number, stop: number) {
  return p.score.startsWith('Double') && at >= stop - Number(p.score.slice(-2)) * 1000;
}
export function bonus(p: Options, at: number, stop: number, streak: number, earned: number) {
  return Number(double(p, at, stop) || (p.score === 'Streak' && streak % 5 === 0 && earned < 5));
}
export function strength(l: Lane, p: Options, stage: string) {
  if (p.kind === 'Relay') return l.score;
  if (stage === 'Build' || stage === 'Protected') return l.build;
  if (!l.live.length) return 0;
  return (
    (p.finish === 'Proportion' ? l.live.length / l.members.length : l.live.length) +
    l.shields * 0.01 +
    l.credit * 0.001
  );
}
export type Frame = {
  at: number;
  opening?: number;
  stage: string;
  bpm: number;
  values: number[];
  live: number[];
  shields: number[];
};
