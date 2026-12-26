import { fingerLayout, type HandChart } from './fingering-layout.ts';
import { arrangementDirection } from './valve-arrangement.ts';

export type Edge = 'bottom' | 'left' | 'right';
export type Point = [number, number];
export interface Bounds {
  width: number;
  height: number;
  top: number;
  /** Hosts that can wrap navigation beside a handprint supply its safe top. */
  sideNavigation?: { top: number; width: number };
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
  fullEdge?: boolean;
  /** Carried over from the fingering warm-up. Only a later warm-up may replace it, never the other way round. */
  from?: 'warm-up';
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
function limits(b: Bounds, edge: Edge, fullEdge = false) {
  const bottom = edge === 'bottom';
  const start = bottom ? b.safe.left + 8 : (fullEdge ? b.sideNavigation?.top ?? b.top : b.top) + 6;
  const end = bottom ? b.width - b.safe.right - 8 : b.height - b.safe.bottom - 12;
  const near = Math.max(14, b.safe[edge] + 10);
  const far = bottom ? b.height - b.top - b.reading.height
    : b.width - Math.max(b.reading.width, fullEdge ? b.sideNavigation?.width ?? 0 : 0);
  return { start, end, near, far };
}

export function place(chart: HandChart, b: Bounds, fit: Fit): Placement | undefined {
  const {start, end, near, far} = limits(b, fit.edge, fit.fullEdge);
  const changes: string[] = [];
  const shape = fit.shape ?? pattern(chart, fit);
  const u = range(shape, 0), v = range(shape, 1);
  const pitch = Math.min(fit.pitch, u.span ? (end-start-48)/u.span : Infinity, v.span ? (far-near-48)/v.span : Infinity);
  if (pitch < fit.pitch) changes.push('Spacing reduced to fit this window.');
  // Keep a gap when possible. Adjacent 48 px hit boxes may share a boundary.
  let separation = Infinity;
  for (const [i, a] of shape.entries()) for (const other of shape.slice(i+1)) {
    separation = Math.min(separation, Math.max(Math.abs(a[0]-other[0]), Math.abs(a[1]-other[1])) * pitch);
  }
  if (separation < 48-1e-8 || pitch <= 0 || end-start < 48 || far-near < 48) return;
  const middle = start + fit.along * (end-start)/100;
  const room = 2 * Math.min(middle-start-u.span*pitch/2, end-middle-u.span*pitch/2,
    fit.reach-near, far-fit.reach-v.span*pitch);
  const size = Math.min(fit.size, Math.max(48,separation-4),
    fit.shape ? Math.max(48,room) : Math.min(end-start-u.span*pitch, far-near-v.span*pitch));
  if (size < fit.size) changes.push('Pads reduced to '+Math.round(size)+' px '+(room < separation-4
    ? 'to clear the edge or controls.' : 'to keep neighboring pads separate.'));
  const half = (size + u.span*pitch)/2;
  const center = clamp(middle, start+half, end-half);
  const depth = clamp(fit.reach, near+size/2, far-size/2-v.span*pitch);
  if (Math.abs(middle-center) > .1 || Math.abs(depth-fit.reach) > .1) {
    const dx = Math.round(center-middle), dy = Math.round(depth-fit.reach);
    const directions = fit.edge === 'bottom' ? ['left','right','down','up'] : ['up','down',...(fit.edge === 'left' ? ['left','right'] : ['right','left'])];
    const shift = [dx,dy].map((n,i) => n ? Math.abs(n)+' px '+directions[i*2+Number(n>0)] : '').filter(Boolean);
    if (shift.length) changes.push('Moved '+shift.join(' and ')+' to keep pads clear of the edge and controls.');
  }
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
  // Pitch is the reference unit for the slider. The shape retains every offset.
  if (u.span < 1 || points.some(([x,y]) => !Number.isFinite(x+y))) return;
  const pitch = clamp(u.span/range(expected, 0).span,48,165);
  if (chart.thumb) {
    const {index, anchor} = chart.thumb;
    const side = Math.sign(expected[index]![1]-expected[anchor]![1]);
    if ((ordered[index]![1]-ordered[anchor]![1])*side < 36) return;
  }
  const fullEdge = fit.edge !== 'bottom' && b.sideNavigation !== undefined;
  const {start,end} = limits(b, fit.edge, fullEdge);
  const center = (u.min+u.max)/2;
  if (end <= start) return;
  return { ...fit, fullEdge, along: clamp(100*(center-start)/(end-start),0,100), reach: v.min, pitch,
    shape: ordered.map(([x,y]) => [(x-center)/pitch, (y-v.min)/pitch]) };
}

/** A hand already placed on this screen, in chart order. The host's own bounds turn it into a fit. */
export function fitTo(chart: HandChart, b: Bounds, on: Edge, points: readonly Point[]): Fit | undefined {
  // A strip along the bottom of a sideways phone would leave no room for the music. The same spot, held from the side, does.
  const edge = phone(b) && on === 'bottom' ? points.reduce((sum,p) => sum+p[0],0) > points.length*b.width/2 ? 'right' : 'left' : on;
  const fullEdge = edge !== 'bottom' && b.sideNavigation !== undefined;
  const base: Fit = { ...automatic(chart,b), edge, flip:false, fullEdge };
  const spots = points.map(p => axes(p,b,edge)), expected = pattern(chart,base);
  const u = range(spots,0), v = range(spots,1), {start,end,near,far} = limits(b,edge,fullEdge);
  if (spots.length !== chart.fingers.length || end <= start || spots.some(([x,y]) => !Number.isFinite(x+y))) return;
  // Practice pads are square, so diagonal neighbors may need a little more room than round valves.
  let apart = Infinity;
  for (const [i,a] of spots.entries()) for (const c of spots.slice(i+1)) apart = Math.min(apart,Math.max(Math.abs(a[0]-c[0]),Math.abs(a[1]-c[1])));
  if (apart < 1) return;
  const grow = Math.max(1,52/apart), pitch = clamp(u.span*grow/range(expected,0).span,48,165), center = (u.min+u.max)/2;
  // The title and buttons share the reading region, so a tall hand on a small phone leaves a tiny staff.
  // Sliding the whole hand toward its edge gives the music that room back.
  const reach = edge === 'bottom' ? Math.min(v.min,Math.max(near+base.size/2,far-200-base.size/2-v.span*grow)) : v.min;
  const fit: Fit = { ...base, flip: (spots[2]![0]-spots[0]![0])*(expected[2]![0]-expected[0]![0]) < 0,
    along: clamp(100*(center-start)/(end-start),0,100), reach: Math.max(0,reach), pitch, from:'warm-up',
    shape: spots.map(([x,y]) => [(x-center)*grow/pitch,(y-v.min)*grow/pitch]) };
  return place(chart,b,fit) ? fit : undefined;
}

const offers = new Map<string, { edge: Edge; points: readonly Point[] }>();
/** Remember where a student's hand went, for the next time they practice on this instrument, this way up. */
export function offerHand(chart: HandChart, b: Device, hand: { edge: Edge; points: readonly Point[] }) { offers.set(key(chart,b),hand); }
/** Practice asks once it knows its own bounds. A fit the student made with Fit to my hand always stays. */
export function acceptHand(chart: HandChart, b: Bounds) {
  const id = key(chart,b), offer = offers.get(id);
  if (!offer) return;
  offers.delete(id);
  const saved = readFit(chart,b);
  if (saved && saved.from !== 'warm-up') return;
  const fit = fitTo(chart,b,offer.edge,offer.points);
  if (fit) saveFit(chart,b,fit);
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
      && (f.fullEdge === undefined || typeof f.fullEdge === 'boolean')
      && (f.shape === undefined || Array.isArray(f.shape) && f.shape.length === chart.fingers.length
        && f.shape.every(pair => Array.isArray(pair) && pair.length === 2 && pair.every(n => Number.isFinite(n) && Math.abs(n)<100)))) return f;
  } catch { /* Invalid or unavailable storage selects automatic placement. */ }
}
