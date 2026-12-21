// Phase 4 is opt-in. Historical "Survival" recordings have no survival field.
import { finalist } from './finalists.ts';
import type { Lane, Rules } from './formats.ts';
import type { Student } from './behavior.ts';

export const defaults = {
  returns: 3,
  placement: 'Alternate' as 'Alternate' | 'Line' | 'Priority',
  winner: 'Count' as 'Count' | 'Share',
  stall: 0,
};
export type Survival = typeof defaults;
export function survival(size = 50, options: Partial<Survival> = {}): Rules {
  const spec = { ...defaults, ...options };
  if (![0, 1, 2, 3].includes(spec.returns)) throw Error('Choose zero to three returns');
  return {
    ...finalist('Survival', size, { goal: 5, promise: true, carry: 'None' }),
    duration: 300,
    cap: spec.returns,
    closure: 'Open',
    survival: spec,
  };
}
export function contending(l: Lane) {
  return l.members.some((s) => s.status !== 'out');
}
export function remaining(l: Lane) {
  return l.live.length + l.pending.length;
}
export function compare(a: Lane, b: Lane, rule: Survival['winner']) {
  const margin =
    rule === 'Count'
      ? remaining(a) - remaining(b)
      : remaining(a) * b.members.length - remaining(b) * a.members.length;
  return margin || a.score - b.score;
}
export function best(teams: Lane[], rule: Survival['winner']) {
  const pool = teams.filter(contending);
  return pool.filter((a) => pool.every((b) => compare(a, b, rule) >= 0)).map((l) => l.id);
}
export function owed(s: Student) {
  return s.cycle?.qualified !== undefined && s.cycle.opened === undefined;
}
// Preserve the next announced chair, FIFO among claims, and ordinary queue order.
// Near the bell compress spacing when there are only enough windows for claims.
export function place(l: Lane, s: Student, policy: Survival['placement'], slots: number) {
  const q = l.queue;
  let index = 1;
  for (let i = 0; i < q.length; i++) if (owed(q[i]!)) index = i + (policy === 'Alternate' ? 2 : 1);
  if (policy === 'Line') index = q.length;
  q.splice(index, 0, s);
  // Pull claims forward only where the existing spacing would waste
  // a complete window before the bell. Never displace chair zero.
  const claims = q.slice(1).filter(owed);
  if (q.slice(Math.max(1, slots)).some(owed)) {
    const ordinary = q.slice(1).filter((t) => !owed(t));
    const keep = Math.max(0, slots - 1 - claims.length);
    q.splice(1, q.length, ...ordinary.slice(0, keep), ...claims, ...ordinary.slice(keep));
  }
}
