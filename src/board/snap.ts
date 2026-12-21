import { bottom, gutter, right } from './geometry.ts';
import type { Rect } from './model.ts';

type Target = { value: number; guide: number };
// Build the candidate list once at pickup. All movement is measured from
// the unsnapped pointer origin so a teacher can pull through any guide.
function axis(
  start: number,
  size: number,
  limit: number,
  minimum: number,
  resize: boolean,
  neighbors: [number, number][],
) {
  const fixed = resize ? start : 0;
  const span = resize ? 0 : size;
  const low = resize ? fixed + minimum : 0,
    high = limit - span;
  const targets: Target[] = [];
  function add(value: number, guide = value) {
    if (value >= low && value <= high) targets.push({ value, guide });
  }
  add(high, limit);
  if (!resize) add(0);
  function center(c: number) {
    add(resize ? 2 * c - start : c - size / 2, c);
  }
  center(limit / 2);
  for (const [a, b] of neighbors) {
    add(a);
    add(b);
    if (resize) add(start + b - a);
    else {
      add(a - size, a);
      add(b - size, b);
      add(b + gutter);
    }
    add(a - gutter - span, a - gutter);
    center((a + b) / 2);
  }
  // Offer the midpoint of an actual gap, ignoring intervals covered by
  // another neighbor. Reuse the same release threshold as edge alignment.
  if (!resize) {
    let edge = 0;
    for (const [a, b] of [...neighbors, [limit, limit] as [number, number]].sort(([a], [b]) => a - b)) {
      if (a - edge >= size + gutter * 2) center((a + edge) / 2);
      edge = Math.max(edge, b);
    }
  }
  let held: Target | undefined;
  return (value: number, tolerance: number) => {
    if (!tolerance) held = undefined;
    else {
      // A close neighbor can win before the old guide releases, but only
      // when its lead is clear enough to avoid oscillating between the two.
      if (held && Math.abs(held.value - value) > tolerance * 1.55) held = undefined;
      let distance = held ? Math.min(tolerance + 1e-6, Math.abs(held.value - value) - 2) : tolerance + 1e-6;
      for (const target of targets) {
        const d = Math.abs(target.value - value);
        if (d < distance) {
          held = target;
          distance = d;
        }
      }
    }
    return { value: (held?.value ?? value) - fixed, guide: held?.guide };
  };
}
export function magnets(
  r: Rect,
  others: Rect[],
  W: number,
  H: number,
  minW: number,
  minH: number,
  resize: boolean,
) {
  const x = axis(
    r.x,
    r.w,
    W,
    minW,
    resize,
    others.map((b) => [b.x, right(b)]),
  );
  const y = axis(
    r.y,
    r.h,
    H,
    minH,
    resize,
    others.map((b) => [b.y, bottom(b)]),
  );
  return (raw: Rect, tolerance: number) => {
    const a = x(resize ? right(raw) : raw.x, tolerance),
      b = y(resize ? bottom(raw) : raw.y, tolerance);
    const box = resize ? { ...raw, w: a.value, h: b.value } : { ...raw, x: a.value, y: b.value };
    return { box, x: a.guide, y: b.guide };
  };
}
