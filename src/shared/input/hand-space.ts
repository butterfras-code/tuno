import { dist, mean, type XY } from './hand-reading.ts';

/**
 * Where valves go when a hand has been read, and where the words and music go around it. Raw fingertips are kept
 * wherever they work. Valves only move for a 48 px target, a clear edge, or music the hand would cover. No DOM.
 */
export interface Box { left: number; top: number; right: number; bottom: number }

export const MIN = 48, APART = 52;
/** Where the words, staff and Uno can go, given the valves. The hand's own side is never offered. */
export interface Region extends Box { place: 'above' | 'below' | 'left' | 'right' }
export function regions(ps: readonly XY[], pad: number, f: XY, stage: Box): Region[] {
  const xs = ps.map(p => p.x), ys = ps.map(p => p.y), r = pad / 2 + 12;
  const box = { left: Math.min(...xs) - r, right: Math.max(...xs) + r, top: Math.min(...ys) - r, bottom: Math.max(...ys) + r };
  const list: Region[] = [{ ...stage, bottom: box.top, place: 'above' }];
  if (f.y > -.45) list.push({ ...stage, top: box.bottom, place: 'below' });
  if (f.x < .45) list.push({ ...stage, right: box.left, place: 'left' });
  if (f.x > -.45) list.push({ ...stage, left: box.right, place: 'right' });
  return list;
}
export const need = (stage: Box) => ({ width: Math.min(340, stage.right - stage.left), height: 264 });
/** How big the music could be there. Reading above the hand wins a near tie. */
export const worth = (r: Region) => Math.min((r.right - r.left) / 461, Math.max(0, r.bottom - r.top - 128) / 170, 1.5) * (r.place === 'above' ? 1.25 : r.place === 'below' ? .85 : 1);

export interface Settled { points: XY[]; size: number; region: Region; moved: boolean[] }
/** The least movement that gives 48 px targets, clear edges and room to read the music. */
export function settleHand(raw: readonly XY[], f: XY, stage: Box, touch = true): Settled {
  const big = 76, margin = MIN / 2 + 10;
  const settle = (ps: XY[]) => {
    for (let n = 0; n < 300; n++) {
      let calm = true;
      for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
        const a = ps[i]!, b = ps[j]!, d = dist(a, b);
        if (d >= APART - .01) continue;
        calm = false;
        const u = d < 1 ? { x: 1, y: 0 } : { x: (b.x - a.x) / d, y: (b.y - a.y) / d }, push = (APART - d) / 2 + .05;
        a.x -= u.x * push; a.y -= u.y * push; b.x += u.x * push; b.y += u.y * push;
      }
      for (const p of ps) {
        const x = Math.min(stage.right - margin, Math.max(stage.left + margin, p.x)), y = Math.min(stage.bottom - margin, Math.max(stage.top + margin, p.y));
        if (Math.abs(x - p.x) + Math.abs(y - p.y) > .01) { calm = false; p.x = x; p.y = y; }
      }
      if (calm) break;
    }
    return ps;
  };
  const sizeOf = (ps: readonly XY[]) => {
    let s = big;
    ps.forEach((a, i) => { for (const b of ps.slice(i + 1)) s = Math.min(s, dist(a, b) - 4);
      s = Math.min(s, 2 * Math.min(a.x - stage.left, stage.right - a.x, a.y - stage.top, stage.bottom - a.y) - 12); });
    return Math.max(MIN, Math.floor(s));
  };
  const want = need(stage);
  let best: { points: XY[]; size: number; region: Region; cost: number } | undefined;
  for (let scale = 1; scale > .4 && !best; scale -= .06) {
    const c = mean(raw), base = settle(raw.map(p => ({ x: c.x + (p.x - c.x) * scale, y: c.y + (p.y - c.y) * scale })));
    const size = sizeOf(base);
    for (const { place } of regions(base, size, f, stage)) {
      const r = regions(base, size, f, stage).find(r => r.place === place)!, w = r.right - r.left, h = r.bottom - r.top;
      const dx = place === 'left' ? Math.max(0, want.width - w) : place === 'right' ? -Math.max(0, want.width - w) : 0;
      const dy = place === 'above' ? Math.max(0, want.height - h) : place === 'below' ? -Math.max(0, want.height - h) : 0;
      if ((place === 'left' || place === 'right') && h < want.height) continue;
      // Moving toward an edge may need smaller valves to stay clear of it.
      const moved = base.map(p => ({ x: p.x + dx, y: p.y + dy }));
      if (moved.some(p => p.x < stage.left + margin - 1 || p.x > stage.right - margin + 1 || p.y < stage.top + margin - 1 || p.y > stage.bottom - margin + 1)) continue;
      const region = regions(moved, size, f, stage).find(r => r.place === place)!;
      const cost = Math.hypot(dx, dy) - worth(region) * 60;
      if (!best || cost < best.cost) best = { points: moved, size: Math.min(size, sizeOf(moved)), region, cost };
    }
  }
  if (!best) { // Tiny window. Keep the valves usable and take the largest space there is.
    const points = settle(raw.map(p => ({ ...p }))), size = sizeOf(points);
    best = { points, size, region: regions(points, size, f, stage).sort((a, b) => worth(b) - worth(a))[0]!, cost: 0 };
  }
  return { ...best, moved: best.points.map((p, i) => touch && dist(p, raw[i]!) > 6) };
}
