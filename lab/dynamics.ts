import type { Frame, Options } from './finalists.ts';
import { double } from './finalists.ts';
import type { Parallel } from './parallel.ts';

// Set-valued leaders. Ties interrupt a solo lead without counting as a new one.
export function leaders(values: number[]) {
  const high = Math.max(...values);
  return values.flatMap((v, i) => (v === high ? [i] : []));
}
export function dynamics(frames: Frame[], wins: number[], end: number, p: Options) {
  const last = frames.at(-1)!;
  const n = last.values.length;
  const at = (time: number) => frames.findLast((f) => f.at <= time) ?? frames[0]!;
  const half = at(end / 2).values,
    minute = at(end - 60000).values;
  const leadMs = Array<number>(n).fill(0),
    sharedMs = leadMs.slice();
  const deficits = leadMs.slice(),
    changes: number[] = [],
    ties: number[] = [];
  let previous = -1,
    solo = -1,
    since = 0,
    tied = false,
    two = 0,
    duel = 0,
    certainty: number | null = null;
  const rows = frames.map((f, i) => {
    const top = i === frames.length - 1 && wins.length ? wins : leaders(f.values);
    const order = f.values.toSorted((a, b) => b - a);
    const ms = (frames[i + 1]?.at ?? end) - f.at;
    const live = f.live.filter(Boolean);
    if (live.length === 2) {
      two += ms;
      if (Math.max(...live) === 1) duel += ms;
    }
    const next = top.length === 1 ? top[0]! : -1;
    if (next < 0 && !tied && i) ties.push(f.at);
    tied = next < 0;
    if (solo !== next) since = f.at;
    solo = next;
    if (next >= 0) {
      if (previous !== -1 && previous !== next) changes.push(f.at);
      previous = next;
    }
    for (const j of top) {
      sharedMs[j]! += ms;
      if (next >= 0) leadMs[j]! += ms;
    }
    const gap = order[0]! - order[1]!;
    // Fixed Relay schedule is independent of answers. Upper bounds for the two
    // capped bonus policies deliberately err toward keeping contenders alive.
    const remaining = frames.slice(i + 1).filter((g) => g.opening !== undefined);
    let available = 0;
    if (p.kind === 'Relay') {
      for (const g of remaining) available += double(p, g.opening!, end) ? 2 : 1;
      if (p.score === 'Streak') available += Math.min(5, remaining.length);
      if (p.score === 'Practice') available += remaining.length + Number(i < frames.length - 1);
    }
    const alive =
      p.kind === 'Relay' ? f.values.filter((x) => x + available >= order[0]!).length : live.length;
    if (alive === 1 && certainty === null) certainty = f.at;
    // In elimination formats a Build point and a surviving seat are not comparable.
    if (p.kind === 'Relay' || !['Protected', 'Build'].includes(f.stage))
      f.values.forEach((x, j) => (deficits[j] = Math.max(deficits[j]!, order[0]! - x)));
    return { ...f, top, alive, gap, spread: order[0]! - order.at(-1)! };
  });
  const teams = last.values.map((v, i) => ({
    win: wins.includes(i),
    leadMs: leadMs[i],
    sharedMs: sharedMs[i],
    deficit: deficits[i],
    behindHalf: half[i]! < Math.max(...half),
    behindMinute: end >= 60000 ? minute[i]! < Math.max(...minute) : null,
    lastHalf: half[i] === Math.min(...half) && Math.min(...half) !== Math.max(...half),
    topHalf:
      p.kind === 'Relay'
        ? last.values.filter((x) => x > v).length < Math.ceil(n / 2)
        : (frames.find((f) => f.live[i] === 0)?.live.filter(Boolean).length ?? 0) < Math.ceil(n / 2),
    last:
      p.kind === 'Relay'
        ? v === Math.min(...last.values)
        : frames.find((f) => Math.min(...f.live) === 0)?.live[i] === 0,
    buildLeader: leaders(at(120000).values).includes(i),
  }));
  return {
    changes,
    ties,
    teams,
    two,
    duel,
    certainty,
    finalLead: solo >= 0 && wins.includes(solo) ? since : null,
    lateChanges: changes.filter((t) => t >= end - 60000).length,
    margin: rows.at(-1)!.gap,
    rows,
  };
}
export function contest(m: Parallel) {
  return dynamics(m.standings, m.winners.map(Number), m.now, m.rules.series!);
}
