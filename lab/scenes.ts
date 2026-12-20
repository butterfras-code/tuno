import { spelling } from '../src/apps/tunotes/domain/notation.ts';
import { preset } from './config.ts';
import { finalist, strength } from './finalists.ts';
import type { Lane, Rules } from './formats.ts';
import { Parallel } from './parallel.ts';

export const scenes = [
  'Join',
  'Waiting',
  'Practice',
  'Approaching',
  'Up next',
  'Your turn',
  'Correct',
  'Wrong note',
  'Timeout',
  'In play',
  'Final minute',
  'Win',
  'Loss',
];
export const hybridScenes = [
  'Shield earned',
  'Survive',
  'Shield used',
  'Doghouse',
  'Recovery earned',
  'Returning',
  'Sidelines',
  'Showdown',
];
export const setup = {
  format: 'Relay' as 'Relay' | 'Hybrid',
  size: 50,
  teams: 6,
  seed: 147,
  draw: 0,
  trial: 0,
  team: 1,
  seat: 0,
  assignment: 'Preference' as Rules['assignment'],
  double: false,
  range: 'tuba-one-and-half-octaves',
};
export function round(o: typeof setup) {
  const rules = finalist(o.format, o.size, {
    draw: o.draw,
    score: o.format === 'Relay' && o.double ? 'Double 30' : 'Point',
  });
  rules.teams = o.teams;
  rules.assignment = o.assignment;
  return new Parallel({ ...preset(o.size), seed: o.seed, trial: o.trial }, rules, {
    index: o.seat,
    range: o.range,
    team: o.assignment === 'Preference' ? o.team : -1,
  });
}
export function distance(m: Parallel) {
  const s = m.human!,
    l = m.bySeat.get(s)!;
  if (s.status === 'active') return 0;
  if (s.status === 'next') return 1;
  if (s.status !== 'ready') return Infinity;
  const i = l.queue.indexOf(s);
  return i < 0 ? l.queue.length + l.live.indexOf(s) : i;
}
export function leaders(m: Parallel) {
  if (m.end) return m.winners.map(Number);
  const scores = m.teams.map((t) => strength(t, m.rules.series!, m.stage)),
    best = Math.max(...scores);
  return scores.every((n) => n === best)
    ? []
    : m.teams.filter((l) => scores[l.id] === best).map((l) => l.id);
}
export function score(m: Parallel, l: Lane) {
  return m.timed ? l.score : m.stage === 'Build' ? l.build : l.live.length;
}
export function rotationProgress(m: Parallel) {
  return Math.min(
    1,
    ...m.teams.filter((l) => l.live.length).map((l) => (l.laps ? 1 : 1 - l.queue.length / l.live.length)),
  );
}
// Design specimens are disposable, scripted runs. Never assign fields to force a state.
export function seek(m: Parallel, scene: string) {
  if (scene === 'Join') return true;
  const s = m.human!,
    l = m.bySeat.get(s)!;
  const recovery = ['Doghouse', 'Recovery earned', 'Returning', 'Sidelines'].includes(scene);
  while (!m.end) {
    const a = m.attempts.find((t) => t.human && !t.done);
    if (
      (scene === 'In play' && m.now >= 90000) ||
      (scene === 'Final minute' && m.opens >= m.stop - 30000) ||
      (scene === 'Shield earned' && l.shields) ||
      (scene === 'Shield used' && l.spent) ||
      scene === m.stage ||
      (scene === 'Sidelines' && s.status === 'out' && m.now !== m.cutoff) ||
      (scene === 'Up next' && s.status === 'next' && m.turn > 0) ||
      (scene === 'Approaching' && distance(m) === 2 && m.turn > 0) ||
      (['Practice', 'Waiting'].includes(scene) &&
        s.game &&
        s.status === 'ready' &&
        m.now > 45000 &&
        distance(m) > 2) ||
      (scene === 'Returning' && s.cycle?.returned !== undefined && s.cycle.opened === undefined)
    )
      return true;
    if (s.game && s.status === 'recovering' && scene !== 'Sidelines') {
      const n = scene === 'Doghouse' ? 2 : m.target;
      while (s.game.correct < n) m.act({ kind: 'practice', answer: s.game.pitch });
      if (scene === 'Doghouse' || scene === 'Recovery earned') return true;
    }
    if (a) {
      if (scene === 'Timeout') {
        m.advance(m.deadline);
        return true;
      }
      m.advance(m.opens + m.beat * 1.15);
      if (scene === 'Your turn') return true;
      const answer = spelling(s.p.range.pool[a.index]!);
      const miss =
        scene === 'Wrong note' ||
        (scene === 'Loss' && s.turns > 3) ||
        (m.stage === 'Survive' && (recovery || scene === 'Shield used'));
      m.act({ kind: 'answer', turn: m.turn, answer: miss ? (answer === 'A' ? 'B' : 'A') : answer });
      if (scene === 'Correct' || scene === 'Wrong note') return true;
    }
    m.step();
  }
  return (scene === 'Win' || scene === 'Loss') && m.winners.includes(String(l.id)) === (scene === 'Win');
}
