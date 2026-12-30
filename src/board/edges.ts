import type { Buddy } from '../shared/theme/buddy.ts';
import { clearings, gutter, intersects, plan, project, tightWrap, wrap } from './geometry.ts';
import { maxBuddyScale, relative, tools as registry, type Board, type Item, type Rect } from './model.ts';
import { GAP, homeRect, middle } from './yard.ts';
import { solo } from './solo.ts';

type Spots = NonNullable<Board['spots']>;

// Fit the largest equal squares in the group's share, centering a short last row.
function seat(ids: Buddy[], spots: Spots, W: number, H: number, room: Rect) {
  const normal = homeRect({ x: 0, y: 0 }, W, H).w;
  let columns = 1, size = 0;
  for (let n = 1; n <= ids.length; n++) {
    const side = Math.min((room.w + GAP) / n, (room.h + GAP) / Math.ceil(ids.length / n)) - GAP;
    if (side > size) { size = side; columns = n; }
  }
  const w = Math.floor(Math.min(maxBuddyScale * normal, size));
  if (w < Math.max(60, Math.floor(normal / 2))) return false;
  const rows = Math.ceil(ids.length / columns);
  ids.forEach((id, i) => {
    const row = Math.floor(i / columns);
    const count = Math.min(columns, ids.length - row * columns);
    const x = room.x + (room.w + GAP) * (i % columns + 0.5) / count - (w + GAP) / 2;
    const y = room.y + (room.h + GAP) * (row + 0.5) / rows - (w + GAP) / 2;
    spots[id] = { ...middle({ x, y, w, h: w }, W, H), scale: Math.max(0.5, w / normal), auto: true };
  });
  return true;
}

/** Keep all pins fixed. Each movable tool and the group of movable buddies
 * get one share. Give space back to the tools until their controls fit. */
export function shares(items: Item[], ids: Buddy[], spots: Spots, W: number, H: number, unpin = false) {
  const tools = items.filter(i => unpin || !i.pinned);
  const pins = items.filter(i => !unpin && i.pinned);
  const free = ids.filter(id => !spots[id] || spots[id]?.auto);
  const fixed = [...pins.map(i => project(i, W, H)), ...ids.flatMap(id => {
    const s = spots[id];
    return s && !s.auto ? [homeRect(s, W, H)] : [];
  })];
  if (fixed.some((r, i) => fixed.slice(i + 1).some(b => intersects(r, b, GAP)))) return;
  const boxes = new Map(pins.map(i => [i, i.box]));
  const bounds = { x: 0, y: 0, w: W, h: H };
  const rooms = clearings(bounds, fixed, 60, 60).sort((a, b) => b.w * b.h - a.w * a.h);
  if (!tools.length) {
    if (!free.length || rooms.some(r => seat(free, spots, W, H, r))) return { boxes, spots };
    return;
  }
  // Keep the surrounding composition for a single panel with a cast.
  if (!pins.length && tools.length === 1 && ids.length > 1) {
    const item = tools[0]!;
    const result = solo(item, W, H, ids, spots);
    if (result) return { ...result, boxes: new Map([[item, result.box]]) };
  }
  if (free.length) {
    for (const room of rooms) {
      for (const fraction of [1, 0.85, 0.7, 0.55, 0.4, 0.25]) {
        // A single row along the long side keeps a large group together
        // when it can fill the depth of its share.
        const wide = room.w >= room.h;
        const row = free.length > 1 && Math.max(room.w, room.h) / free.length >= Math.min(room.w, room.h) / (tools.length + 1);
        for (const across of [wide !== row, wide === row]) {
          const length = across ? room.w : room.h;
          const share = (length + gutter) / (tools.length + 1) * fraction - gutter;
          if (share < 60) continue;
          const panels = { ...room }, cast = { ...room };
          if (across) {
            panels.w -= share + gutter;
            cast.x += panels.w + gutter;
            cast.w = share;
          } else {
            panels.h -= share + gutter;
            cast.y += panels.h + gutter;
            cast.h = share;
          }
          const layout = plan(tools, panels.w, panels.h);
          // Share a row or column equally when the tools can both use it.
          if (layout && tools.length === 2) {
            const vertical = panels.w / panels.h < 2.4;
            const w = vertical ? panels.w : (panels.w - gutter) / 2;
            const h = vertical ? (panels.h - gutter) / 2 : panels.h;
            if (tools.every(i => w >= registry[i.data.kind].minW && h >= registry[i.data.kind].minH)) {
              tools.forEach((item, i) => layout.set(item, relative({
                x: vertical ? 0 : i * (w + gutter), y: vertical ? i * (h + gutter) : 0, w, h,
              }, panels.w, panels.h)));
            }
          }
          if (!layout || !seat(free, spots, W, H, cast)) continue;
          for (const [item, r] of layout) boxes.set(item, relative({
            x: panels.x + r.x * panels.w, y: panels.y + r.y * panels.h,
            w: r.w * panels.w, h: r.h * panels.h,
          }, W, H));
          return { boxes, spots, compact: W < 600 };
        }
      }
    }
  }
  // Scattered pins can leave several smaller openings instead of one big one.
  if (!fixed.length) return;
  const layout = wrap(tools, W, H, fixed, true);
  const result = layout ?? tightWrap(tools, W, H, fixed, true);
  if (!result) return;
  for (const [item, r] of result) boxes.set(item, r);
  if (free.length) {
    const taken = [...fixed, ...Array.from(result.values(), r => ({ x: r.x * W, y: r.y * H, w: r.w * W, h: r.h * H }))];
    if (!clearings(bounds, taken, 60, 60).some(r => seat(free, spots, W, H, r))) return;
  }
  return { boxes, spots, compact: !layout || W < 600 };
}

// Adding is not Arrange. Leave all existing tools in place.
export function settleAdded(ids: Buddy[], spots: Spots, W: number, H: number, occupied: Rect[]) {
  const free = ids.filter(id => spots[id]?.auto);
  if (!free.length || W < 600) return;
  for (const id of ids) if (spots[id] && !spots[id]?.auto) occupied.push(homeRect(spots[id]!, W, H));
  clearings({ x: 0, y: 0, w: W, h: H }, occupied, 60, 60)
    .sort((a, b) => b.w * b.h - a.w * a.h).some(r => seat(free, spots, W, H, r));
}
