// Preserve the next announced chair, FIFO among claims, and ordinary queue order.
// Near the bell compress spacing when there are only enough windows for claims.
export function placeReturn<T>(
  q: T[],
  s: T,
  policy: 'Alternate' | 'Priority' | 'Line',
  slots: number,
  owed: (value: T) => boolean,
) {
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
export function teamCount(n: number) {
  if (n <= 3) return n;
  if (n >= 36) return 6;
  const limit = Math.max(2, Math.min(6, Math.floor(n / 3)));
  for (let i = limit; i >= Math.max(2, limit - 1); i--) if (n % i === 0) return i;
  return limit;
}
export type Side = {
  id: number;
  size: number;
  eligible: number;
  points: number;
  alive: boolean;
  active?: string;
  next?: string;
};
export function ranking(a: Side, b: Side) {
  return (
    Number(b.alive) - Number(a.alive) || a.size - a.eligible - (b.size - b.eligible) || b.points - a.points
  );
}
export type Player = {
  team: number;
  status: 'waiting' | 'playing' | 'recovering' | 'earned' | 'returning' | 'out';
  points: number;
  returns: number;
  progress: number;
  errors: number;
  last: number;
  qualified?: number;
  feedback?: string;
  prompt: number;
  distance?: number;
};
export type SurvivalView = {
  phase: 'ready' | 'playing' | 'over';
  ready: string[];
  turn: number;
  bpm: number;
  opens: number;
  stop: number;
  cycle: number;
  cap: number;
  sides: Side[];
  leaders: number[];
  reason?: string;
  roster?: Record<string, Player>;
  self?: Player;
  range?: import('../../apps/tunotes/arcade-sharing.ts').GameNotes;
  note?: import('../../apps/tunotes/domain/notation.ts').WrittenPitch;
};
