import type { Buddy } from '../shared/theme/buddy.ts';
import { bottom, intersects, right } from './geometry.ts';
import { clamp, type Rect, type Spot } from './model.ts';

// Preferred horizontal position and depth in the playable part of the yard.
// A footprint includes the tail and room for the tap pose.
const homes: Record<Buddy, [number, number]> = {
  Uno: [0.12, 0.94],
  Percy: [0.82, 0.77],
  Trooper: [0.48, 0.59],
  Daisy: [0.29, 0.7],
  Ollie: [0.66, 0.96],
  Squirrels: [0.93, 0.4],
};
// Clearance kept from tools and other visitors.
export const GAP = 5;
// A crowded board gets smaller buddies before it gets none.
const sizes = [1, 0.8, 0.64];
const smallest = 60;
const usual = (W: number, H: number, size: number) => clamp(Math.min(W, H) * 0.27, 76, 390) * size;

export const middle = (r: Rect, W: number, H: number): Spot => ({ x: (r.x + r.w / 2) / W, y: (r.y + r.h / 2) / H });
/** Where a buddy put at `spot` sits when nothing is in the way. */
export function homeRect({ x, y, scale = 1 }: Spot, W: number, H: number, size = 1): Rect {
  const w = Math.min(Math.max(smallest, Math.floor(Math.floor(usual(W, H, size)) * scale + 1e-6)), W, H);
  return { x: clamp(x * W - w / 2, 0, W - w), y: clamp(y * H - w / 2, 0, H - w), w, h: w };
}
/** The free place nearest `want`. `suits` can turn places down. */
export function nearestPlace(want: Rect, W: number, H: number, occupied: Rect[], suits = (_: Rect) => true) {
  let best: Rect | undefined,
    score = Infinity;
  for (const k of sizes) {
    const w = Math.floor(want.w * k);
    if (w < smallest) continue;
    const x = want.x + (want.w - w) / 2,
      y = want.y + (want.h - w) / 2;
    // The nearest free place is either straight across or straight along from here, or against a corner.
    const xs = [x, ...occupied.flatMap((b) => [b.x - w - GAP, right(b) + GAP])].filter((v) => v >= 0 && v <= W - w);
    const ys = [y, ...occupied.flatMap((b) => [b.y - w - GAP, bottom(b) + GAP])].filter((v) => v >= 0 && v <= H - w);
    for (const left of xs)
      for (const top of ys) {
        const r = { x: left, y: top, w, h: w };
        const cost = Math.hypot(left - x, top - y) / want.w + (1 - k) * 0.85;
        if (cost >= score || !suits(r) || occupied.some((b) => intersects(b, r, GAP))) continue;
        best = r;
        score = cost;
      }
  }
  return best;
}
export function restingPlace(id: Buddy, W: number, H: number, occupied: Rect[], elsewhere?: Rect, size = 1) {
  const desired = usual(W, H, size);
  const [u, v] = homes[id];
  let best: Rect | undefined,
    score = Infinity;
  for (const k of sizes) {
    const w = Math.floor(desired * k);
    if (w > W || w > H || w < smallest) continue;
    for (let row = 0; row <= 8; row++)
      for (let col = 0; col <= 16; col++) {
        const x = col / 16,
          y = 0.26 + row * 0.09;
        const r = { x: (W - w) * x, y: (H - w) * y, w, h: w };
        if (occupied.some((b) => intersects(b, r, GAP)) || (elsewhere && intersects(elsewhere, r))) continue;
        // Prefer a little breathing room beyond the hard clearance,
        // particularly beside other visitors or a tall tool.
        let crowd = 0;
        for (const b of occupied) {
          const gap = Math.hypot(
            Math.max(0, b.x - r.x - w, r.x - b.x - b.w),
            Math.max(0, b.y - r.y - w, r.y - b.y - b.h),
          );
          crowd += Math.max(0, 0.22 - gap / w);
        }
        const cost = Math.hypot(u - x, v - y) + (1 - k) * 0.85 + crowd;
        if (cost < score) {
          best = r;
          score = cost;
        }
      }
  }
  return best;
}
