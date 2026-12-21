import { clamp, fit, relative, tools, type Item, type Kind, type Rect } from './model.ts';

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
function opening(kind: Kind, occupied: Rect[], W: number, H: number) {
  const t = tools[kind],
    w = Math.max(W * t.width, t.minW),
    h = Math.max(H * t.height, t.minH);
  const origins = (fn: (r: Rect) => number) =>
    [0, ...new Set(occupied.map((r) => fn(r) + gutter))].sort((a, b) => a - b);
  const xs = origins(right),
    ys = origins(bottom);
  let best: Rect | undefined,
    quality = 0;
  for (const y of ys)
    for (const x of xs) {
      if (x + t.minW > W || y + t.minH > H) continue;
      const obstacles = occupied.filter((r) => right(r) + gutter > x + 1e-6 && bottom(r) + gutter > y + 1e-6);
      for (const end of [W, ...obstacles.map((r) => r.x - gutter)]) {
        const width = Math.min(w, end - x);
        if (width < t.minW) continue;
        let height = Math.min(h, H - y);
        for (const r of obstacles) if (r.x - gutter < x + width - 1e-6) height = Math.min(height, r.y - gutter - y);
        if (height < t.minH) continue;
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

export function place(items: Item[], kind: Kind, W: number, H: number): Item {
  // Additions made in a reading view get a desktop home whenever possible.
  if (W < 600 || H < 350) {
    W = 1320;
    H = 600;
  }
  const t = tools[kind],
    data = t.initial();
  const rect = opening(
    kind,
    items.map((i) => fit(i, W, H)),
    W,
    H,
  );
  if (rect && !items.some((i) => i.auto)) return { data, box: relative(rect, W, H) };
  // No vacant slot. Keep it in the reading view until space opens or the
  // teacher deliberately requests Arrange. Never manufacture a saved overlap.
  return { data, auto: true, box: { x: 0, y: 0, w: t.width, h: t.height } };
}

// Project saved fractions onto the actual space left by shell and dock. Only
// intersections already present in the saved layout are intentional.
export function layout(items: Item[], W: number, H: number) {
  const boxes = new Map<Item, Rect>(),
    sorted = readingOrder(items);
  const minColumn = Math.max(300, ...items.map((i) => tools[i.data.kind].minW));
  let stacked =
    items.length > 0 && (W < minColumn * 1.85 || H < Math.max(...items.map((i) => tools[i.data.kind].minH)));
  for (const item of sorted) {
    if (stacked) break;
    const r = item.auto ? opening(item.data.kind, [...boxes.values()], W, H) : fit(item, W, H);
    if (!r) {
      stacked = true;
      break;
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
    // On a wide, crowded board try a temporary fitted composition first.
    // Arrange can promote it to editable freeform coordinates.
    const fitted = W >= minColumn * 2 && W >= H ? plan(sorted, W, H) : undefined;
    if (fitted) {
      for (const [item, b] of fitted) boxes.set(item, fit({ data: item.data, box: b }, W, H));
      return { boxes, stacked };
    }
    const cols = Math.min(items.length, Math.max(1, Math.floor((W + gutter) / (minColumn + gutter))));
    let top = 0;
    for (let n = 0; n < sorted.length; n += cols) {
      const row = sorted.slice(n, n + cols);
      const w = (W - (row.length - 1) * gutter) / row.length;
      const height = Math.max(
        ...row.map((item) => {
          const t = tools[item.data.kind];
          return clamp(w / ratios[item.data.kind], t.minH + 44, Math.max(t.minH + 44, Math.min(H, 460)));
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

// Desired width per unit of row height. Allocate more space for writing and
// drawing than for a clock or a square code.
const ratios: Record<Kind, number> = {
  announcement: 2.25,
  whiteboard: 1.95,
  metronome: 1.48,
  tuner: 1.38,
  timer: 1.23,
  qr: 0.94,
  picker: 1.22,
};
function widths(row: Item[], available: number) {
  const result = row.map((i) => tools[i.data.kind].minW);
  const extra = available - result.reduce((a, b) => a + b, 0);
  if (extra < 0) return;
  const weight = row.reduce((s, i) => s + ratios[i.data.kind], 0);
  return result.map((w, i) => w + (extra * ratios[row[i]!.data.kind]) / weight);
}
type Plan = { cost: number; rows: Item[][] };
// Dynamic programming over contiguous runs in reading order. Compare feasible
// row counts and penalize distortion, especially for QR cards.
function plan(items: Item[], W: number, H: number) {
  const order = readingOrder(items),
    n = items.length;
  const result = new Map<Item, Rect>();
  if (!n) return result;
  let best: Plan | undefined;
  for (let count = 1; count <= n; count++) {
    const h = (H - (count - 1) * gutter) / count;
    if (h < Math.min(...items.map((i) => tools[i.data.kind].minH))) break;
    let plans = new Map<number, Plan>([[0, { cost: 0, rows: [] }]]);
    for (let k = 0; k < count; k++) {
      const next = new Map<number, Plan>();
      for (const [start, plan] of plans) {
        for (let end = start + 1; end <= n - (count - k - 1); end++) {
          const row = order.slice(start, end);
          if (row.some((i) => tools[i.data.kind].minH > h)) break;
          const ws = widths(row, W - gutter * (row.length - 1));
          if (!ws) break;
          const cost =
            plan.cost +
            row.reduce(
              (v, i, j) => v + Math.log(ws[j]! / h / ratios[i.data.kind]) ** 2 * (i.data.kind === 'qr' ? 2 : 1),
              0,
            );
          if (cost < (next.get(end)?.cost ?? Infinity)) next.set(end, { cost, rows: [...plan.rows, row] });
        }
      }
      plans = next;
    }
    const plan = plans.get(n);
    if (plan && (!best || plan.cost < best.cost)) best = plan;
  }
  if (!best) return;
  const h = (H - (best.rows.length - 1) * gutter) / best.rows.length;
  best.rows.forEach((row, k) => {
    const ws = widths(row, W - gutter * (row.length - 1))!;
    let x = 0;
    row.forEach((item, j) => {
      const w = ws[j]!;
      result.set(item, relative({ x, y: k * (h + gutter), w, h }, W, H));
      x += w + gutter;
    });
  });
  return result;
}

// On a constrained display prepare a useful freeform arrangement for the
// next larger display. Keep the reading surface usable in the meantime.
export function arrange(items: Item[], W: number, H: number): Map<Item, Rect> {
  return plan(items, W, H) ?? arrange(items, Math.max(1320, W), Math.max(600, H * 1.3));
}
