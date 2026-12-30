import type { Buddy } from '../shared/theme/buddy.ts';
import { clearings, gutter, intersects } from './geometry.ts';
import { tools, type Board, type Rect } from './model.ts';
import { GAP, homeRect, middle } from './yard.ts';

/** Only an explicit Arrange or addition can reassign automatic spots. A
 * reflow (including reload and Undo) always projects the saved rectangles. */
export function edgeSpots(ids: Buddy[], spots: NonNullable<Board['spots']>, W: number, H: number, layout: { occupied: Rect[] } | { count: number }) {
  const automatic = ids.filter(id => spots[id]?.auto);
  if (!automatic.length || W < 600) return;
  const fixed = ids.flatMap(id => {
    const s = spots[id];
    return s && !s.auto ? [homeRect(s, W, H)] : [];
  });
  const normal = homeRect({ x: 0, y: 0 }, W, H).w;
  const min = Math.max(60, Math.floor(normal / 2));
  const n = automatic.length;
  const save = (seats: Rect[]) => {
    automatic.forEach((id, i) => {
      const r = seats[i]!;
      spots[id] = { ...middle(r, W, H), scale: Math.max(0.5, r.w / normal), auto: true };
    });
  };
  if ('occupied' in layout) {
    // On addition keep the tools exactly where they are. Find a free patch
    // for the group, trying each number of columns before shrinking them.
    const rooms = clearings({ x: 0, y: 0, w: W, h: H }, [...layout.occupied, ...fixed], min, min);
    let best: Rect[] = [], size = min - 1;
    for (const room of rooms) {
      for (let cols = 1; cols <= n; cols++) {
        const rows = Math.ceil(n / cols);
        const w = Math.floor(Math.min(normal, room.w / cols - GAP, room.h / rows - GAP));
        if (w <= size) continue;
        size = w;
        best = automatic.map((_, i) => ({
          x: room.x + (i % cols + 0.5) * room.w / cols - w / 2,
          y: room.y + (Math.floor(i / cols) + 0.5) * room.h / rows - w / 2, w, h: w,
        }));
      }
    }
    if (best.length) save(best);
    return;
  }
  // Side columns preserve the height for a second row of tools. A bottom
  // row works better on squarer boards or beside a hand-placed buddy.
  // Two large panels can share a row on a projector. Leave a usable strip
  // below them for the next additions, including clearance between buddies.
  const strip = layout.count === 2 && normal >= tools.whiteboard.minH;
  for (const factor of [1, 0.8, 0.64, 0.5]) {
    const w = Math.max(min, Math.floor(normal * factor));
    for (const edge of W >= 2 * H && !strip ? ['sides', 'bottom', 'top'] : ['bottom', 'top', 'sides']) {
      const sides = edge === 'sides';
      const seats: Rect[] = [];
      for (let i = 0; i < n; i++) {
        const left = i % 2 === 0;
        const rows = left ? Math.ceil(n / 2) : Math.floor(n / 2);
        const x = sides ? (left ? 0 : W - w) : (i + 0.5) * W / n - w / 2;
        const y = sides ? (Math.floor(i / 2) + 0.5) * H / rows - w / 2 : edge === 'top' ? 0 : H - w - (strip ? gutter : 0);
        const r = { x, y, w, h: w };
        if (x < 0 || y < 0 || [...fixed, ...seats].some(b => intersects(b, r, GAP))) break;
        seats.push(r);
      }
      if (seats.length === n) return save(seats);
    }
  }
}
