import type { Buddy } from '../shared/theme/buddy.ts';
import { clearings, gutter, intersects } from './geometry.ts';
import { isClock, maxBuddyScale, relative, tools, type Board, type Item, type Rect, type Spot } from './model.ts';
import { GAP, homeRect, middle } from './yard.ts';

// Two banks flank the tool. On a phone they run across the top and bottom.
// On a short, wide display the middle visitor can step in toward the tool.
function frame(item: Item, W: number, H: number, count: number) {
  const across = W >= H * 1.35;
  const length = across ? W : H, span = across ? H : W;
  const rows = Math.ceil(count / 2);
  const stagger = rows === 3 && length > span * 2.5;
  const t = tools[item.data.kind];
  const depth = stagger ? 2 : 1;
  // Each bank can use a quarter of the long side, less its clearances.
  const quarter = (length / 4 - 18) / depth - 6;
  const size = Math.floor(Math.min(
    Math.max(quarter, Math.min(Math.sqrt(W * H / (3 * count)), span * 0.46)),
    (span - 10) / (stagger ? 2 : rows) - 6,
    ((length - (across ? t.minW : t.minH)) / 2 - 18) / depth - 6,
  ));
  const side = Math.max(60, size);
  const free = length - 2 * (depth * (side + 6) + (size < 60 ? 5 : 18));
  const ratio = isClock(item) ? 1.85 : t.ratio;
  // Leave a usable addition slot on either side when already close to one.
  const slot = tools.whiteboard.minW + gutter;
  const width = W - free >= 2 * tools.whiteboard.minW ? Math.min(free, W - 2 * slot) : free;
  const w = across ? Math.min(width, H * ratio * 1.16) : W * 0.95;
  const h = across ? Math.min(H * 0.94, Math.max(t.minH, w / ratio * 1.12)) : free;
  const box = { x: (W - w) / 2, y: (H - h) / 2, w, h };
  const seats = Array.from({ length: count }, (_, i) => {
    const first = i < rows;
    const n = first ? rows : count - rows, j = first ? i : i - rows;
    const offset = (length - (across ? w : h)) / 2;
    const inset = (offset - (depth - 1) * (side + 6)) / 2 + (stagger && j === 1 ? side + 6 : 0);
    const a = first ? inset : length - inset;
    const b = span * (j + 0.5) / n;
    return { x: (across ? a : b) - side / 2, y: (across ? b : a) - side / 2, w: side, h: side };
  });
  return { box, seats };
}

/** Pinned spots, including those from older boards, are fixed obstacles.
 * Try the centered composition first, then the largest useful clearings. */
export function solo(item: Item, W: number, H: number, ids: Buddy[], saved: Board['spots']) {
  const fixed: Rect[] = [], free: Buddy[] = [];
  for (const id of ids) {
    const s = saved?.[id];
    if (!s || s.auto) free.push(id);
    else fixed.push(homeRect(s, W, H));
  }
  if (fixed.some((r, i) => fixed.slice(i + 1).some(b => intersects(r, b, GAP)))) return;
  const { box, seats } = frame(item, W, H, ids.length);
  const bounds = { x: 0, y: 0, w: W, h: H };
  const t = tools[item.data.kind];
  const ratio = isClock(item) ? 1.85 : t.ratio;
  const score = (r: Rect) => r.w * r.h / (1 + 0.35 * Math.abs(Math.log(r.w / r.h / ratio)));
  const rooms = fixed.length ? clearings(bounds, fixed, t.minW * 0.85, t.minH * 0.85).sort((a, b) => score(b) - score(a)) : [];
  if (!fixed.some(r => intersects(r, box, GAP)) && free.length) rooms.unshift(box);
  // A maximal clearing can consume the entire strip beside a hand-placed
  // buddy. Leave a row or column for the others if the first pass fails.
  if (fixed.length && free.length) {
    for (const room of rooms.slice()) {
      const strip = Math.max(60, Math.floor(Math.min(W, H) * 0.2)) + 12;
      rooms.push({ ...room, h: room.h - strip }, { ...room, w: room.w - strip });
    }
  }
  const normal = homeRect({ x: 0, y: 0 }, W, H).w;
  for (const room of rooms) {
    if (room.w < t.minW * 0.8 || room.h < t.minH * 0.8) continue;
    const spots = { ...saved };
    const taken = [room, ...fixed];
    const targets = seats.filter(s => !fixed.some(r => intersects(r, s, GAP)));
    for (const id of free) {
      const goal = targets.shift() ?? seats[0]!;
      let r = goal;
      if (taken.some(b => intersects(b, r, GAP))) {
        const min = Math.max(60, Math.floor(normal / 2));
        const openings = clearings(bounds, taken, min, min);
        const space = openings.sort((a, b) => Math.min(b.w, b.h) - Math.min(a.w, a.h))[0];
        if (!space) break;
        const w = Math.floor(Math.min(goal.w, space.w, space.h));
        r = { x: space.x, y: space.y, w, h: w };
      }
      const spot: Spot = { ...middle(r, W, H), scale: Math.max(0.5, Math.min(maxBuddyScale, r.w / normal)), auto: true };
      const actual = homeRect(spot, W, H);
      if (taken.some(b => intersects(b, actual, GAP))) break;
      taken.push(actual);
      spots[id] = spot;
    }
    if (taken.length === ids.length + 1) {
      // A centered clock already projects on narrow screens. Other single
      // tools need compact projection to avoid the default reading stack.
      const compact = !isClock(item) || room !== box || room.h < t.minH || room.w < t.minW;
      return { box: relative(room, W, H), spots, compact };
    }
  }
}
