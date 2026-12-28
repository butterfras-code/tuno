import type { Bounds, Edge, Placement, Point } from './hand-geometry.ts';
import type { HandChart } from './fingering-layout.ts';

/** Fit the two 48px controls around an immutable hand. Prefer its existing strip,
 * then borrow just enough room on the inside edge. Never change a pad to make room. */
export function handActions(chart: HandChart, b: Bounds, edge: Edge, g: Placement) {
  const bottom = edge === 'bottom', index = g.points[0]!, next = g.points[1]!;
  const axis = bottom ? 0 : 1;
  const direction = Math.sign(index[axis] - next[axis]) || -1;
  const outer = g.points[chart.thumb ? chart.thumb.index - 1 : g.points.length - 1]!;
  const thumb = chart.thumb ? g.points[chart.thumb.index]! : index;
  const gap = g.size / 2 + 36;
  const left = b.safe.left + 34, right = b.width - b.safe.right - 34;
  const top = b.top + 30, end = b.height - b.safe.bottom - 36;
  const occupied = g.points.map(([x,y]) => ({x,y,r:gap}));
  let depth = g.depth;
  function nearest(wantX: number, wantY: number) {
    // The nearest free point is the preferred point or a projection onto a box edge.
    const xs = [wantX, ...occupied.flatMap(p => [p.x-p.r,p.x+p.r])];
    const ys = [wantY, ...occupied.flatMap(p => [p.y-p.r,p.y+p.r])];
    let best = Infinity, point: Point | undefined, reserve = depth;
    for (const rawX of xs) for (const rawY of ys) {
      const x = Math.max(left, Math.min(right,rawX)), y = Math.max(top, Math.min(end,rawY));
      if (x > right || y > end || occupied.some(p => Math.max(Math.abs(x-p.x), Math.abs(y-p.y)) < p.r-.01)) continue;
      const needed = Math.ceil((bottom ? b.height-y : edge === 'left' ? x : b.width-x) + 30);
      if (needed > depth && needed > (bottom ? b.height-b.top-b.reading.height : b.width-b.reading.width)) continue;
      const cost = Math.hypot(x-wantX,y-wantY) + Math.max(0,needed-depth)*3;
      if (cost < best) { best = cost; point = [x,y]; reserve = Math.max(depth,needed); }
    }
    depth = reserve;
    if (point) occupied.push({x:point[0],y:point[1],r:62});
    return point;
  }
  // Brass follows the thumb side of valve one. A real horn trigger already
  // occupies the thumb, so extend past it. Strings follow the index end.
  const open = bottom
    ? nearest(thumb[0]+direction*gap,thumb[1]+(chart.control === 'finger' || chart.thumb ? 0 : gap*.8))
    : nearest(thumb[0]+(edge === 'left' ? -22 : 22),thumb[1]+direction*gap);
  const fit = bottom ? nearest(outer[0]-direction*(gap+12),outer[1]) : nearest(outer[0],outer[1]-direction*(gap+12));
  return open && fit ? {open,fit,depth} : undefined;
}
