import type { Buddy } from '../shared/theme/buddy.ts';
import { intersects } from './geometry.ts';
import { clamp, type Rect } from './model.ts';

// Preferred horizontal position and depth in the playable part of the yard.
// A footprint includes the tail and room for the tap pose.
const homes: Record<Buddy, [number, number]> = {
  Uno: [0.12, 0.94],
  Percy: [0.82, 0.77],
  Trooper: [0.48, 0.59],
  Daisy: [0.29, 0.7],
  Ollie: [0.66, 0.96],
};
export function restingPlace(id: Buddy, W: number, H: number, occupied: Rect[], elsewhere?: Rect, size = 1) {
  const desired = clamp(Math.min(W, H) * 0.27, 76, 390) * size;
  const [u, v] = homes[id];
  let best: Rect | undefined,
    score = Infinity;
  for (const k of [1, 0.8, 0.64]) {
    const w = Math.floor(desired * k);
    if (w > W || w > H || w < 60) continue;
    for (let row = 0; row <= 8; row++)
      for (let col = 0; col <= 16; col++) {
        const x = col / 16,
          y = 0.26 + row * 0.09;
        const r = { x: (W - w) * x, y: (H - w) * y, w, h: w };
        if (occupied.some((b) => intersects(b, r, 5)) || (elsewhere && intersects(elsewhere, r))) continue;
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
