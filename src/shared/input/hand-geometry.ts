import { fingerLayout, type HandChart } from './fingering-layout.ts';
import { arrangementDirection } from './valve-arrangement.ts';

export type Edge = 'bottom' | 'left' | 'right';
export type Point = [number, number];
export interface Bounds {
  width: number;
  height: number;
  top: number;
  /** The caller reserves its own minimum reading region. An existing panel has none. */
  reading: {width: number; height: number};
  safe: Record<Edge, number>;
  touch: boolean;
}
export interface Fit {
  edge: Edge;
  size: number;
  pitch: number;
  reach: number;
  along: number;
  flip: boolean;
  // Chart order, in units of pitch relative to the midpoint and nearest center.
  shape?: Point[];
}
export interface Placement {
  points: Point[];
  size: number;
  depth: number;
  changes: string[];
}
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
function range(points: Point[], axis: 0 | 1) {
  const values = points.map(p => p[axis]);
  const min = Math.min(...values), max = Math.max(...values);
  return { min, max, span: max - min };
}
type Device = Pick<Bounds, 'width' | 'height' | 'touch'>;
function phone(b: Device) { return b.touch && b.height < 500 && b.width > b.height; }
export function automatic(chart: HandChart, b: Bounds): Fit {
  const strings = chart.control === 'finger';
  const small = Math.min(b.width, b.height) < 500;
  const four = chart.fingers.length === 4;
  const edge = phone(b) ? chart.hand === 'left' && !strings ? 'left' : 'right' : 'bottom';
  return {
    edge, flip: false, reach: small ? 56 : 68, along: 50,
    size: small ? 64 : (b.touch ? 82 : 74) - (strings ? 8 : four ? 4 : 0),
    pitch: small ? 76 : (b.touch ? 96 : 88) - (strings ? 10 : chart.thumb ? 6 : four ? 4 : 0),
  };
}

// u is measured along the edge and v inward from it. Use CSS pixels throughout.
function axes([x, y]: Point, b: Bounds, edge: Edge): Point {
  return edge === 'bottom' ? [x, b.height-y] : [y, edge === 'left' ? x : b.width-x];
}
function screen(u: number, v: number, b: Bounds, edge: Edge): Point {
  return edge === 'bottom' ? [u, b.height-v] : [edge === 'left' ? v : b.width-v, u];
}
function pattern(chart: HandChart, fit: Fit): Point[] {
  const family = chart.control === 'finger' ? 'strings' : chart.hand === 'left' ? 'horn' : 'brass';
  const direction = arrangementDirection(family, fit.edge) * (fit.flip ? -1 : 1);
  // Rotate both axes on reversal so the thumb stays on the same anatomical hand.
  const inward = direction * (fit.edge === 'right' ? -1 : 1);
  return fingerLayout(chart.fingers.length, chart.thumb).points.map(p => [p.along * direction, p.across * inward]);
}
function limits(b: Bounds, edge: Edge) {
  const bottom = edge === 'bottom';
  const start = bottom ? b.safe.left + 8 : b.top + 6;
  const end = bottom ? b.width - b.safe.right - 8 : b.height - b.safe.bottom - 12;
  const near = Math.max(14, b.safe[edge] + 10);
  const far = bottom ? b.height - b.top - b.reading.height : b.width - b.reading.width;
  return { start, end, near, far };
}

export function place(chart: HandChart, b: Bounds, fit: Fit): Placement | undefined {
  const {start, end, near, far} = limits(b, fit.edge);
  const changes: string[] = [];
  const shape = fit.shape ?? pattern(chart, fit);
  const u = range(shape, 0), v = range(shape, 1);
  const pitch = Math.min(fit.pitch, u.span ? (end-start-48)/u.span : Infinity, v.span ? (far-near-48)/v.span : Infinity);
  if (pitch < fit.pitch) changes.push('Spacing reduced to fit this window.');
  // The square hit areas must be separate on at least one axis.
  let size = Math.min(fit.size, end-start-u.span*pitch, far-near-v.span*pitch);
  for (const [i, a] of shape.entries()) for (const other of shape.slice(i+1)) {
    size = Math.min(size, Math.max(Math.abs(a[0]-other[0]), Math.abs(a[1]-other[1])) * pitch - 4);
  }
  if (size < 47.999 || pitch <= 0) return;
  size = Math.max(48, size);
  if (size < fit.size) changes.push('Pads reduced to keep them separate.');
  const middle = start + fit.along * (end-start)/100;
  const half = (size + u.span*pitch)/2;
  const center = clamp(middle, start+half, end-half);
  const depth = clamp(fit.reach, near+size/2, far-size/2-v.span*pitch);
  if (Math.abs(middle-center) > .1 || Math.abs(depth-fit.reach) > .1) changes.push('Hand moved clear of the edge or controls.');
  return {
    points: shape.map(([x,y]) => screen(center+(x-(u.min+u.max)/2)*pitch, depth+(y-v.min)*pitch, b, fit.edge)),
    size, depth: Math.ceil(depth+v.span*pitch+size/2+10), changes,
  };
}

export function capture(chart: HandChart, b: Bounds, fit: Fit, contacts: Point[]): Fit | undefined {
  if (contacts.length !== chart.fingers.length) return;
  const points = contacts.map(p => axes(p, b, fit.edge)).sort((a,c) => a[0]-c[0]);
  const expected = pattern(chart, fit);
  const order = expected.map(([u], i) => ({ u, i })).sort((a,c) => a.u-c.u);
  const ordered: Point[] = [];
  order.forEach(({i}, j) => { ordered[i] = points[j]!; });
  const u = range(points, 0), v = range(points, 1);
  const pitch = u.span/range(expected, 0).span;
  if (!Number.isFinite(pitch) || pitch < 48 || pitch > 165) return;
  if (chart.thumb) {
    const {index, anchor} = chart.thumb;
    const side = Math.sign(expected[index]![1]-expected[anchor]![1]);
    if ((ordered[index]![1]-ordered[anchor]![1])*side < 36) return;
  }
  const {start,end} = limits(b, fit.edge);
  const center = (u.min+u.max)/2;
  return { ...fit, along: 100*(center-start)/(end-start), reach: v.min, pitch,
    shape: ordered.map(([x,y]) => [(x-center)/pitch, (y-v.min)/pitch]) };
}

const session = new Map<string, Fit | undefined>();
function key(chart: HandChart, b: Device) {
  const orientation = b.width > b.height ? 'landscape' : 'portrait';
  return ['tunotes:hand-fit:v1',chart.instrument,chart.fingers.length,orientation,b.touch ? 'touch' : 'keys',phone(b) ? 'short' : 'regular'].join(':');
}
export function saveFit(chart: HandChart, b: Bounds, fit?: Fit) {
  const id = key(chart,b);
  session.set(id,fit);
  try {
    if (fit) localStorage.setItem(id,JSON.stringify(fit));
    else localStorage.removeItem(id);
  } catch { /* The session copy remains available. */ }
}
export function readFit(chart: HandChart, b: Device): Fit | undefined {
  const id = key(chart,b);
  if (session.has(id)) return session.get(id);
  try {
    const f: Fit = JSON.parse(localStorage.getItem(id) ?? 'null');
    if (f && ['left','right','bottom'].includes(f.edge) && typeof f.flip === 'boolean'
      && [f.size,f.pitch,f.reach,f.along].every(Number.isFinite)
      && f.size >= 48 && f.size <= 124 && f.pitch >= 48 && f.pitch <= 165
      && f.along >= 0 && f.along <= 100 && f.reach >= 0
      && (f.shape === undefined || Array.isArray(f.shape) && f.shape.length === chart.fingers.length
        && f.shape.every(pair => Array.isArray(pair) && pair.length === 2 && pair.every(n => Number.isFinite(n) && Math.abs(n)<100)))) return f;
  } catch { /* Invalid or unavailable storage selects automatic placement. */ }
}
