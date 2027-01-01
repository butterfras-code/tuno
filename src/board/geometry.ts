import { clamp, fit, isClock, relative, tools, type Item, type Kind, type Rect } from './model.ts';

export const gutter = 12;
export const right = (r: Rect) => r.x + r.w;
export const bottom = (r: Rect) => r.y + r.h;
export function intersects(a: Rect, b: Rect, gap = 0) {
  return (
    a.x < right(b) + gap - 1e-6 &&
    b.x < right(a) + gap - 1e-6 &&
    a.y < bottom(b) + gap - 1e-6 &&
    b.y < bottom(a) + gap - 1e-6
  );
}
export const readingOrder = (items: Item[]) =>
  items.slice().sort((a, b) => Number(!!a.auto) - Number(!!b.auto) || a.box.y - b.box.y || a.box.x - b.box.x);

// Every maximal free rectangle starts at the board boundary or a far edge.
// For each possible origin, try widths up to the next obstruction and trim
// height to the first intersecting row. Prefer full size, then reading order.
function opening(kind: Kind, occupied: Rect[], W: number, H: number, scale = 1) {
  const t = tools[kind],
    minW = Math.ceil(t.minW * scale),
    minH = Math.ceil(scale === 1 ? t.minH : Math.max(t.minH, 230) * scale),
    w = Math.max(W * t.width, minW),
    h = Math.max(H * t.height, minH);
  const origins = (fn: (r: Rect) => number) =>
    [0, ...new Set(occupied.map((r) => fn(r) + gutter))].sort((a, b) => a - b);
  const xs = origins(right),
    ys = origins(bottom);
  let best: Rect | undefined,
    quality = 0;
  for (const y of ys)
    for (const x of xs) {
      if (x + minW > W || y + minH > H) continue;
      const obstacles = occupied.filter((r) => right(r) + gutter > x + 1e-6 && bottom(r) + gutter > y + 1e-6);
      for (const end of [W, ...obstacles.map((r) => r.x - gutter)]) {
        const width = Math.min(w, end - x);
        if (width < minW) continue;
        let height = Math.min(h, H - y);
        for (const r of obstacles) if (r.x - gutter < x + width - 1e-6) height = Math.min(height, r.y - gutter - y);
        if (height < minH) continue;
        const score = width * height;
        if (score > quality + 1e-5) {
          quality = score;
          best = { x, y, w: width, h: height };
          if (quality >= w * h - 1e-5) return best;
        }
      }
    }
  return best;
}

// A sideways phone can be two cards wide but shorter than one Entry Ticket.
export const readingScreen = (W: number, H: number) => W < 600 || (W < 900 && H < tools.ticket.minH);

// Pinned cards keep their fractional edges even when a smaller display
// would normally expand them to the tool minimum.
export const project = (item: Item, W: number, H: number) =>
  fit(W >= 600 && item.pinned ? { ...item, compact: true } : item, W, H);

// Overlap changes at the edges of existing rectangles. Prefer any spot
// clear of pins, then minimize covered tools and finally covered buddies.
function overlay(w: number, h: number, W: number, H: number, pins: Rect[], cards: Rect[], pets: Rect[]) {
  const all = [...pins, ...cards, ...pets];
  const xs = new Set([0, W - w, ...all.flatMap(r => [r.x - w, r.x, right(r) - w, right(r)])]);
  const ys = new Set([0, H - h, ...all.flatMap(r => [r.y - h, r.y, bottom(r) - h, bottom(r)])]);
  let best = { x: 0, y: 0, w, h }, fixed = Infinity, covered = Infinity, buddies = Infinity;
  for (const x of xs) for (const y of ys) {
    if (x < 0 || y < 0 || x + w > W || y + h > H) continue;
    const area = (list: Rect[]) => list.reduce((sum, r) => sum +
      Math.max(0, Math.min(x + w, right(r)) - Math.max(x, r.x)) *
      Math.max(0, Math.min(y + h, bottom(r)) - Math.max(y, r.y)), 0);
    const a = area(pins), b = area(cards), c = area(pets);
    if (a > fixed || (a === fixed && (b > covered || (b === covered && c >= buddies)))) continue;
    best = { x, y, w, h };
    fixed = a;
    covered = b;
    buddies = c;
  }
  return best;
}

export function place(items: Item[], kind: Kind, W: number, H: number, homes?: (width: number, height: number) => Rect[], pins?: (width: number, height: number) => Rect[]): Item {
  // Additions made in a reading view get a desktop home whenever possible.
  const phone = readingScreen(W, H);
  if (phone) {
    W = 1320;
    H = 600;
  }
  const t = tools[kind],
    data = t.initial();
  const reserved = homes?.(W, H) ?? [];
  const visible = items.filter(i => !i.hidden);
  const occupied = visible.map(i => project(i, W, H));
  const fixed = pins?.(W, H) ?? [];
  for (const scale of phone ? [1] : [1, 0.8]) {
    const rect = (reserved.length && opening(kind, [...occupied, ...reserved], W, H, scale)) ||
      opening(kind, [...occupied, ...fixed], W, H, scale);
    if (rect) {
      const item: Item = { data, box: relative(rect, W, H) };
      if (scale < 1) item.compact = true;
      return item;
    }
  }
  if (phone) return { data, auto: true, box: { x: 0, y: 0, w: t.width, h: t.height } };
  const protectedAreas = [...fixed, ...occupied.filter((_, i) => visible[i]!.pinned)];
  const rect = overlay(Math.ceil(t.minW * 0.8), Math.min(H, Math.ceil(Math.max(230, t.minH) * 0.8)),
    W, H, protectedAreas, occupied, reserved);
  return { data, compact: true, box: relative(rect, W, H) };
}

const columnWidth = (items: Item[]) => Math.max(300, ...items.map(i => tools[i.data.kind].minW));
function centeredClock(items: Item[]) {
  const item = items[0];
  return items.length === 1 && item && isClock(item) &&
    Math.abs(item.box.x * 2 + item.box.w - 1) < 1e-6 && Math.abs(item.box.y * 2 + item.box.h - 1) < 1e-6;
}

export function compactZoom(item: Item, { w, h }: Rect) {
  const t = tools[item.data.kind];
  return Math.max(0.05, Math.min(1, w / t.minW, h / Math.max(t.minH, 230)));
}

// Only narrow screens switch to the scrolling view.
export function layout(items: Item[], W: number, H: number, placed = 0) {
  const boxes = new Map<Item, Rect>(),
    sorted = readingOrder(items);
  if (!readingScreen(W, H)) {
    for (const item of items) boxes.set(item, project(item, W, H));
    return { boxes, stacked: false };
  }
  const minColumn = columnWidth(items);
  let localGrid: Map<Item, Rect> | undefined;
  let stacked =
    items.some(item => !item.compact) && (W >= 600 || (W < minColumn * 1.85 && !(placed && centeredClock(items))) || H < Math.max(...items.map((i) => tools[i.data.kind].minH)));
  for (const item of sorted) {
    if (stacked) break;
    const r = item.auto ? opening(item.data.kind, [...boxes.values()], W, H) : fit(item, W, H);
    if (!r) {
      stacked = true;
      break;
    }
    // A desktop overview can shrink too far on a phone. Still allow a fresh
    // Keep everything grid on short screens where even that needs tiny cells.
    if (item.compact && compactZoom(item, r) < 0.45) {
      localGrid ??= evenGrid(items, W, H, placed).boxes;
      const local = fit({ ...item, box: localGrid.get(item)! }, W, H);
      if (compactZoom(item, r) < compactZoom(item, local) * 0.95) {
        stacked = true;
        break;
      }
    }
    // Keep an intentionally centered clock centered when minimums take over on a phone.
    if (placed && centeredClock(items)) {
      r.x = (W - r.w) / 2;
      r.y = (H - r.h) / 2;
    }
    for (const [other, b] of boxes) {
      if (intersects(r, b) && !intersects(item.box, other.box)) {
        stacked = true;
        break;
      }
    }
    boxes.set(item, r);
  }
  if (stacked) {
    boxes.clear();
    const cols = Math.min(items.length, Math.max(1, Math.floor((W + gutter) / (minColumn + gutter))));
    let top = 0;
    for (let n = 0; n < sorted.length; n += cols) {
      const row = sorted.slice(n, n + cols);
      const w = (W - (row.length - 1) * gutter) / row.length;
      const height = Math.max(
        ...row.map((item) => {
          const t = tools[item.data.kind];
          return clamp(w / tools[item.data.kind].ratio, t.minH + 44, Math.max(t.minH + 44, Math.min(H, 460)));
        }),
      );
      for (const [i, item] of row.entries()) {
        boxes.set(item, { x: i * (w + gutter), y: top, w, h: height });
      }
      top += height + gutter;
    }
  }
  return { boxes, stacked };
}

// Content is considered only for a deliberate Arrange. A temporary projection
// must stay put while someone types, draws or picks a name.
function preference({ data }: Item, content: boolean) {
  const { ratio, grow, minW, minH } = tools[data.kind];
  if (content && data.kind === 'announcement') {
    const lines = data.text.split('\n').reduce((n, line) => n + Math.max(1, Math.ceil(line.length / 44)), 0);
    return {
      minW,
      minH,
      ratio: clamp(4.4 / Math.sqrt(lines), 1.65, 4.4),
      grow: clamp(0.6 + lines * 0.24, 0.8, 2.1),
    };
  }
  if (content && data.kind === 'picker' && data.names.some((n) => n.length > 16))
    return { minW, minH, ratio: 1.82, grow: 1.22 };
  return { ratio, grow, minW, minH };
}
type Cell = ReturnType<typeof preference> & { item: Item };
type Plan = { cost: number; rows: Cell[][] };
function sum(row: Cell[], value: (c: Cell) => number) {
  return row.reduce((n, c) => n + value(c), 0);
}
function widths(row: Cell[], W: number, h: number) {
  const available = W - gutter * (row.length - 1),
    extra = available - sum(row, (c) => c.minW);
  if (extra < 0) return;
  const weight = (c: Cell) => Math.sqrt(c.ratio * c.grow);
  const total = sum(row, weight);
  const ws = row.map((c) => c.minW + (extra * weight(c)) / total);
  // A wider code cannot grow once its height is exhausted. Share the
  // surplus with neighbors that can use another line or a larger staff.
  const other = sum(row, (c) => (c.item.data.kind === 'qr' ? 0 : weight(c)));
  if (other) {
    let surplus = 0;
    row.forEach((c, i) => {
      if (c.item.data.kind !== 'qr') return;
      const target = Math.min(ws[i]!, Math.max(c.minW, h));
      surplus += ws[i]! - target;
      ws[i] = target;
    });
    row.forEach((c, i) => {
      if (c.item.data.kind !== 'qr') ws[i] = ws[i]! + (surplus * weight(c)) / other;
    });
  }
  return ws;
}
const misfit = (c: Cell, w: number, h: number, area: number) =>
  Math.log(w / h / c.ratio) ** 2 * (c.item.data.kind === 'qr' ? 2 : 1) +
  0.48 * Math.log((w * h) / (area * c.grow)) ** 2;
function cost(row: Cell[], ws: number[], h: number, area: number) {
  return row.reduce((v, c, i) => {
    return v + misfit(c, ws[i]!, h, area);
  }, 0);
}
// Compare contiguous reading-order rows. Keep the best partition per row
// count, then distribute vertical headroom by area demand and aspect ratio.
export function plan(items: Item[], W: number, H: number, content = true) {
  const order = items.map((item) => ({ item, ...preference(item, content) })),
    n = order.length;
  const result = new Map<Item, Rect>();
  if (!n) return result;
  const area = (W * H) / sum(order, (c) => c.grow);
  let best = Infinity;
  for (let count = 1; count <= n; count++) {
    const usable = H - gutter * (count - 1),
      average = usable / count;
    if (average < Math.min(...order.map((c) => c.minH))) break;
    let plans = new Map<number, Plan>([[0, { cost: 0, rows: [] }]]);
    for (let k = 0; k < count; k++) {
      const next = new Map<number, Plan>();
      for (const [start, prev] of plans) {
        for (let end = start + 1; end <= n - (count - k - 1); end++) {
          const row = order.slice(start, end),
            ws = widths(row, W, average);
          if (!ws) break;
          const score = prev.cost + cost(row, ws, average, area);
          if (score < (next.get(end)?.cost ?? Infinity)) next.set(end, { cost: score, rows: [...prev.rows, row] });
        }
      }
      plans = next;
    }
    const rows = plans.get(n)?.rows;
    if (!rows) continue;
    const mins = rows.map((row) => Math.max(...row.map((c) => c.minH)));
    const extra = usable - mins.reduce((n, h) => n + h, 0);
    if (extra < 0) continue;
    const weights = rows.map((row) => sum(row, (c) => c.grow) ** 0.7 / sum(row, (c) => c.ratio) ** 0.55);
    const total = weights.reduce((a, b) => a + b, 0);
    let score = 0,
      y = 0;
    const candidate = new Map<Item, Rect>();
    rows.forEach((row, k) => {
      const h = k === rows.length - 1 ? H - y : mins[k]! + (extra * weights[k]!) / total,
        ws = widths(row, W, h)!;
      score += cost(row, ws, h, area);
      let x = 0;
      row.forEach((c, j) => {
        const w = j === row.length - 1 ? W - x : ws[j]!;
        candidate.set(c.item, relative({ x, y, w, h }, W, H));
        x += w + gutter;
      });
      y += h + gutter;
    });
    if (score < best) {
      best = score;
      for (const [item, box] of candidate) result.set(item, box);
    }
  }
  return result.size ? result : undefined;
}

// On a constrained display prepare a useful freeform arrangement for the
// next larger display. Keep the reading surface usable in the meantime.
export function arrange(items: Item[], W: number, H: number): Map<Item, Rect> {
  return plan(readingOrder(items), W, H) ?? arrange(items, Math.max(1320, W), Math.max(600, H * 1.3));
}

/** The free rectangles inside `bounds`, each reaching as far as it can. */
export function clearings(bounds: Rect, clear: Rect[], minW: number, minH: number) {
  const near = clear.filter((r) => intersects(bounds, r, gutter));
  const found: Rect[] = [];
  for (const x of [bounds.x, ...near.map((r) => right(r) + gutter)])
    for (const y of [bounds.y, ...near.map((r) => bottom(r) + gutter)])
      for (const x2 of [right(bounds), ...near.map((r) => r.x - gutter)])
        for (const y2 of [bottom(bounds), ...near.map((r) => r.y - gutter)]) {
          const r = { x, y, w: x2 - x, h: y2 - y };
          if (x < bounds.x || y < bounds.y || x2 > right(bounds) || y2 > bottom(bounds)) continue;
          if (r.w >= minW && r.h >= minH && !near.some((b) => intersects(r, b, gutter))) found.push(r);
        }
  const holds = (a: Rect, b: Rect) => a.x <= b.x && a.y <= b.y && right(a) >= right(b) && bottom(a) >= bottom(b);
  return found.filter((r, i) => !found.some((b, j) => i !== j && holds(b, r) && (!holds(r, b) || j < i)));
}
// A deliberate Arrange with placements must succeed on this screen, with every spot intact.
// Score coverage as well as shape. Try rows spanning the board, then rows split across
// opposite sides of a buddy. Never accept a partial plan or a scroll-only projection.
export function wrap(items: Item[], W: number, H: number, clear: Rect[], ordered = false) {
  if (!items.length) return new Map<Item, Rect>();
  // The reading view stacks tools and temporarily rests the cast. Preserve saved homes.
  if (!clear.length || (!ordered && W < columnWidth(items) * 1.85 && !centeredClock(items))) return arrange(items, W, H);
  if (clear.some((r, i) => clear.slice(i + 1).some((b) => intersects(r, b, 5)))) return;
  const cells = (ordered ? items : readingOrder(items)).map((item) => ({ item, ...preference(item, true) }));
  const free = W * H - clear.reduce((n, r) => n + r.w * r.h, 0);
  if (sum(cells, c => c.minW * c.minH) > free) return;
  const area = free / sum(cells, (c) => c.grow);
  const board = { x: 0, y: 0, w: W, h: H };
  const minW = Math.min(...cells.map(c => c.minW)), minH = Math.min(...cells.map(c => c.minH));
  const rooms = clearings(board, clear, minW, minH);
  let best: Map<Item, Rect> | undefined, least = Infinity;
  function consider(groups: [Cell[], Rect][]) {
    const result = new Map<Item, Rect>();
    let score = 0, used = 0;
    for (const [group, part] of groups) {
      const rows = plan(group.map(c => c.item), part.w, part.h);
      if (!rows) return;
      for (const c of group) {
        const { x, y, w, h } = rows.get(c.item)!;
        const slot = { x: part.x + x * part.w, y: part.y + y * part.h, w: w * part.w, h: h * part.h };
        let room: Rect | undefined, poor = Infinity;
        for (const r of clearings(slot, clear, c.minW - 1e-6, c.minH - 1e-6)) {
          const portrait = isClock(c.item) ? Math.max(0, r.h / r.w - 1) : 0;
          const fault = misfit(c, r.w, r.h, area) + 4 * portrait - 2 * r.w * r.h / area;
          if (fault < poor) {
            poor = fault;
            room = r;
          }
        }
        if (!room) return;
        score += poor;
        used += room.w * room.h;
        result.set(c.item, relative(room, W, H));
      }
    }
    // A single panel can only use one opening. Allow a group to use a little over a third of the free space.
    if (used >= free * (items.length === 1 ? 0.22 : 0.35) && score < least) {
      least = score;
      best = result;
    }
  }
  // Below a full row, reach into the deeper openings between staggered buddies.
  // Give one panel the opening and let its neighbors fill the two shoulders.
  const ceiling = Math.min(...clear.map(r => r.y)) - gutter;
  if (ceiling >= 2 * minH + gutter) {
    for (let n = 1; n < cells.length; n++) {
      const top = cells.slice(0, n);
      const h = Math.max(...top.map(c => c.minH));
      if (!widths(top, W, h)) break;
      const y = h + gutter;
      for (const room of rooms) {
        if (room.y || room.h <= ceiling || room.h - y < minH) continue;
        for (let k = n; k < cells.length; k++) {
          const anchor = cells[k]!;
          if (room.w < anchor.minW || room.h - y < anchor.minH) continue;
          const groups: [Cell[], Rect][] = [[top, { ...board, h }]];
          if (k > n) groups.push([cells.slice(n, k), { x: 0, y, w: room.x - gutter, h: ceiling - y }]);
          groups.push([[anchor], { ...room, y, h: room.h - y }]);
          if (k + 1 < cells.length) {
            const x = right(room) + gutter;
            groups.push([cells.slice(k + 1), { x, y, w: W - x, h: ceiling - y }]);
          }
          consider(groups);
        }
      }
    }
  }
  consider([[cells, board]]);
  for (const room of rooms) {
    consider([[cells, room]]);
    if (cells.length < 2) continue;
    // Extend the second region to the edges, trimming its individual cells around the remaining spots.
    const sides = [
      { ...board, w: room.x - gutter },
      { ...board, h: room.y - gutter },
      { ...board, x: right(room) + gutter, w: W - right(room) - gutter },
      { ...board, y: bottom(room) + gutter, h: H - bottom(room) - gutter },
    ];
    for (const [i, side] of sides.entries()) {
      if (side.w < minW || side.h < minH || room.w * room.h + side.w * side.h < free * 0.35) continue;
      for (let n = 1; n < cells.length; n++) {
        const first = cells.slice(0, n), last = cells.slice(n);
        const [a, b] = i < 2 ? [side, room] : [room, side];
        if (sum(first, c => c.minW * c.minH) > a.w * a.h || sum(last, c => c.minW * c.minH) > b.w * b.h) continue;
        consider([[first, a], [last, b]]);
      }
    }
  }
  return best;
}

/** Try smaller panels only after ordinary wrap fails. Keep the buddy footprints fixed. */
export function tightWrap(items: Item[], W: number, H: number, clear: Rect[], ordered = false) {
  const scale = 0.85;
  const reserved = clear.map(({ x, y, w, h }) => ({ x: x / scale, y: y / scale, w: w / scale, h: h / scale }));
  return wrap(items, W / scale, H / scale, reserved, ordered);
}

/** Maximize the worst panel scale, then prefer fewer empty cells. */
export function evenGrid(items: Item[], W: number, H: number, count: number) {
  const gap = Math.min(10, W / 50, H / 50);
  // Split the cast on very narrow screens before shrinking below the 60 px footprint.
  const buddyRows = Math.ceil(count / Math.max(1, Math.floor(W / 65)));
  const perRow = Math.ceil(count / Math.max(1, buddyRows));
  const size = count ? Math.max(60, Math.floor(Math.min(W / perRow - 5, H * 0.18 / buddyRows, Math.min(W, H) * 0.27))) : 0;
  const height = H - buddyRows * (size + gap);
  const seats = Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / perRow);
    const length = Math.min(perRow, count - row * perRow);
    return { x: (i % perRow + 0.5) / length, y: 1 - (size / 2 + row * (size + gap)) / H };
  });
  const order = readingOrder(items);
  let columns = 1, best = 0;
  for (let n = 1; n <= items.length; n++) {
    const rows = Math.ceil(items.length / n);
    const w = (W + gap) / n - gap, h = (height + gap) / rows - gap;
    const score = Math.min(w / 1.5, h) * items.length / (n * rows);
    if (score > best) {
      best = score;
      columns = n;
    }
  }
  const boxes = new Map<Item, Rect>();
  const h = (height + gap) / Math.ceil(items.length / columns) - gap;
  for (let start = 0; start < order.length; start += columns) {
    const row = order.slice(start, start + columns);
    const w = (W + gap) / row.length - gap;
    row.forEach((item, i) => boxes.set(item, relative({
      x: i * (w + gap), y: start / columns * (h + gap), w, h,
    }, W, H)));
  }
  return { boxes, size, seats };
}
