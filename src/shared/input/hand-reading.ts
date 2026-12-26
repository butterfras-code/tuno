/**
 * Works out a hand from bare touch points: which way it points, which edge it comes from and which touch is
 * which finger. Touches look the same from either hand, so the instrument's usual hand is the starting guess and
 * the student can always swap. Points are CSS pixels. No DOM.
 */
export type XY = { x: number; y: number };
/** `top` only comes from a thumb above its fingers. */
export type HandEdge = 'bottom' | 'left' | 'right' | 'top';
export type Side = 'left' | 'right';
export interface HandReading {
  /** order[i] is the touch that belongs to chart finger i. */
  order: number[];
  /** The way the fingertips point, away from the wrist. */
  f: XY;
  edge: HandEdge; hand: Side;
  /** Horn only: four touches in a row, so the thumb is a guess. */
  flat: boolean;
}
const sub = (a: XY, b: XY) => ({ x: a.x - b.x, y: a.y - b.y });
const dot = (a: XY, b: XY) => a.x * b.x + a.y * b.y;
export const dist = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y);
export const mean = (ps: readonly XY[]) => ({ x: ps.reduce((s, p) => s + p.x, 0) / ps.length, y: ps.reduce((s, p) => s + p.y, 0) / ps.length });
/** The direction the points run in, by least squares. */
function axis(ps: readonly XY[]): XY {
  const c = mean(ps); let xx = 0, yy = 0, xy = 0;
  for (const p of ps) { const d = sub(p, c); xx += d.x * d.x; yy += d.y * d.y; xy += d.x * d.y; }
  const a = Math.atan2(2 * xy, xx - yy) / 2;
  return { x: Math.cos(a), y: Math.sin(a) };
}
const offLine = (ps: readonly XY[]) => { const c = mean(ps), d = axis(ps); return Math.max(...ps.map(p => Math.abs(dot(sub(p, c), { x: -d.y, y: d.x })))); };
/** Finger 1 to finger 3, for a palm-down hand whose fingertips point along f. */
const across = (f: XY, hand: Side): XY => hand === 'right' ? { x: -f.y, y: f.x } : { x: f.y, y: -f.x };
const from = (f: XY): HandEdge => Math.abs(f.y) >= Math.abs(f.x) * .9 ? f.y < 0 ? 'bottom' : 'top' : f.x < 0 ? 'right' : 'left';

/** Which way do these fingertips point? They run along d, so it is one normal of d or the other. */
function pointing(ps: readonly XY[], size: { width: number; height: number }, usual: Side): XY {
  const d = axis(ps), c = mean(ps);
  const score = (f: XY) => {
    // Phones are held with the wrist below, so a level row always comes up from the bottom.
    let n = -f.y * 3;
    // A standing row comes from the nearer side. In the middle, the usual hand decides.
    n += -f.x * ((c.x / size.width - .5) * 4 + (usual === 'right' ? .5 : -.5));
    // A relaxed middle finger reaches a little further than its neighbors.
    if (ps.length === 3) {
      const row = [...ps].sort((a, b) => dot(a, d) - dot(b, d)), span = dist(row[0]!, row[2]!) || 1;
      n += Math.max(-.6, Math.min(.6, dot(sub(row[1]!, mean([row[0]!, row[2]!])), f) / span * 3));
    }
    return n;
  };
  const a = { x: -d.y, y: d.x }, b = { x: d.y, y: -d.x };
  return score(a) >= score(b) ? a : b;
}
const along = (ps: readonly XY[], index: number[], way: XY) => [...index].sort((a, b) => dot(ps[a]!, way) - dot(ps[b]!, way));

/** `thumb` is the chart index of a thumb, if the instrument has one. The other fingers keep chart order from the index finger. */
export function readHand(ps: readonly XY[], size: { width: number; height: number }, usual: Side, thumb?: number, strings = false): HandReading {
  const all = ps.map((_, i) => i);
  if (thumb === undefined) {
    const f = pointing(ps, size, usual), edge = from(f);
    // Beside the screen, a string player's fingers follow the fingerboard: index at the top on either side (B04).
    const way = strings && (edge === 'left' || edge === 'right') ? { x: 0, y: 1 } : across(f, usual);
    return { order: along(ps, all, way), f, edge, hand: usual, flat: false };
  }
  // The thumb is the touch that leaves the other three in the best row, and sits clear of that row.
  const best = all.map(i => {
    const rest = all.filter(j => j !== i), row = rest.map(j => ps[j]!), c = mean(row), d = axis(row), v = sub(ps[i]!, c);
    const clear = Math.abs(dot(v, { x: -d.y, y: d.x }));
    return { i, rest, row, d, v, clear, bend: offLine(row) };
  }).sort((a, b) => (b.clear - b.bend * 2.2) - (a.clear - a.bend * 2.2))[0]!;
  if (best.clear < 26 || best.clear < best.bend * 1.4) {
    // Four in a row. Take the touch beside finger 1 as the thumb.
    const f = pointing(ps, size, usual), row = along(ps, all, across(f, usual)), order: number[] = [];
    order[thumb] = row[0]!; row.slice(1).forEach((n, i) => { order[i] = n; });
    return { order, f, edge: from(f), hand: usual, flat: true };
  }
  const normal = { x: -best.d.y, y: best.d.x }, s = dot(best.v, normal) > 0 ? -1 : 1;
  const f = { x: normal.x * s, y: normal.y * s }; // Fingertips point away from the thumb.
  // The thumb is on finger 1's side, which also says which hand this is. Near the middle, trust the usual hand.
  const lean = dot(best.v, across(f, 'right')), span = Math.max(...best.row.map(a => Math.max(...best.row.map(b => dist(a, b)))));
  const hand: Side = Math.abs(lean) < span * .12 ? usual : lean < 0 ? 'right' : 'left';
  const order = along(ps, best.rest, across(f, hand)); order[thumb] = best.i;
  return { order, f, edge: from(f), hand, flat: false };
}

/** One touch far from an otherwise good group is a stray, not a finger. */
export function withoutStray(ps: readonly XY[], need: number): number[] | undefined {
  if (ps.length !== need + 1) return;
  const far = ps.map((p, i) => ({ i, d: Math.min(...ps.filter((_, j) => j !== i).map(q => dist(p, q))) })).sort((a, b) => b.d - a.d);
  const rest = ps.map((_, i) => i).filter(i => i !== far[0]!.i);
  const gap = Math.max(...rest.map(i => Math.min(...rest.filter(j => j !== i).map(j => dist(ps[i]!, ps[j]!)))));
  return far[0]!.d > Math.max(150, gap * 1.9) ? rest : undefined;
}
