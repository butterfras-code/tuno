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
  /** Percent along the edge, for a window of another size. */
  along: number;
  /** The exact middle in CSS pixels, for the window it was measured in. Hosts with different navigation agree on it. */
  at?: { middle: number; length: number };
  flip: boolean;
  // Chart order, in units of pitch relative to the midpoint and nearest center.
  shape?: Point[];
  fullEdge?: boolean;
  /** The side the hand came from, when a sideways phone holds the spot from another edge. */
  from?: Edge;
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
function screenPoint(u: number, v: number, b: Bounds, edge: Edge): Point {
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
  // The clock, the score and the buttons share the reading region, so a high hand leaves them room too.
  const free = b.height - b.top - b.reading.height;
  const far = bottom ? phone(b) ? Math.min(free, 118) : Math.max(Math.min(free, 240), free - 200)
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
  const middle = fit.at && Math.abs(fit.at.length-(fit.edge === 'bottom' ? b.width : b.height)) < 120 ? clamp(fit.at.middle,start,end) : start + fit.along * (end-start)/100;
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
    points: shape.map(([x,y]) => screenPoint(center+(x-(u.min+u.max)/2)*pitch, depth+(y-v.min)*pitch, b, fit.edge)),
    size, depth: Math.ceil(depth+v.span*pitch+size/2+10), changes,
  };
}

/** Fingertips that are all where the student put them, as a fit for these bounds. */
function measure(chart: HandChart, b: Bounds, edge: Edge, points: readonly Point[]): Fit | undefined {
  const fullEdge = edge !== 'bottom' && b.sideNavigation !== undefined;
  const base: Fit = { ...automatic(chart,b), edge, flip:false, fullEdge };
  const spots = points.map(p => axes(p,b,edge)), u = range(spots,0), v = range(spots,1), {start,end} = limits(b,edge,fullEdge);
  if (spots.length !== chart.fingers.length || end <= start || spots.some(([x,y]) => !Number.isFinite(x+y))) return;
  // Pads are square, so diagonal neighbors may need a little more room than round ones.
  let apart = Infinity;
  for (const [i,a] of spots.entries()) for (const c of spots.slice(i+1)) apart = Math.min(apart,Math.max(Math.abs(a[0]-c[0]),Math.abs(a[1]-c[1])));
  if (apart < 1) return;
  const grow = Math.max(1,52/apart), pitch = clamp(u.span*grow/range(pattern(chart,base),0).span,48,165), center = (u.min+u.max)/2;
  return { ...base, flip: reversed(chart,b,edge,points),
    along: clamp(100*(center-start)/(end-start),0,100), at: { middle: center, length: edge === 'bottom' ? b.width : b.height }, reach: Math.max(0,v.min), pitch,
    shape: spots.map(([x,y]) => [(x-center)*grow/pitch,(y-v.min)*grow/pitch]) };
}
/** Do the fingers run the other way from this instrument's usual order? */
function reversed(chart: HandChart, b: Bounds, edge: Edge, points: readonly Point[]) {
  const last = chart.fingers.length - (chart.thumb ? 2 : 1), usual = pattern(chart,{ ...automatic(chart,b), edge });
  return (axes(points[last]!,b,edge)[0]-axes(points[0]!,b,edge)[0]) * (usual[last]![0]-usual[0]![0]) < 0;
}
const depthOf = (chart: HandChart, fit: Fit) => range(fit.shape ?? pattern(chart,fit),1).span * fit.pitch;

/** A hand already placed on this screen, in chart order. The host's own bounds turn it into a fit. */
export function fitTo(chart: HandChart, b: Bounds, from: Edge | 'top', points: readonly Point[]): Fit | undefined {
  if (points.length !== chart.fingers.length) return;
  // A hand from above plays the same shape, below the music. On a sideways phone a strip along the bottom would
  // leave no room for the music. The same spot, held from its nearer side, does.
  const level = from === 'top' ? 'bottom' : from;
  const edge = phone(b) && level === 'bottom' ? points.reduce((sum,p) => sum+p[0],0) > points.length*b.width/2 ? 'right' : 'left' : level;
  const spot = measure(chart,b,edge,points);
  if (!spot) return;
  // A deep hand slides toward its edge as a whole, so its shape stays and the music gets room.
  const {near,far} = limits(b,edge,spot.fullEdge), deepest = edge !== 'bottom' && phone(b) ? b.width-470 : far;
  const reach = Math.min(spot.reach,Math.max(near+spot.size/2,deepest-spot.size/2-depthOf(chart,spot)));
  const fit: Fit = { ...spot, reach, flip: reversed(chart,b,level,points), from: level };
  return place(chart,b,fit) ? fit : undefined;
}

type Hand = { edge: Edge | 'top'; points: readonly Point[] };
const offers = new Map<string, Hand>();
/** Where a hand would play on a screen that keeps only a little room for reading. */
export function openBounds(b: Device): Bounds {
  return { ...b, top: 0, reading: { width: 196, height: 118 }, safe: { bottom: 0, left: 0, right: 0 } };
}
/**
 * Keep where a student's hand went on this instrument, this way up. The newest hand wins. Screens with their own
 * bounds, such as Practice, measure it again when they next lay out.
 */
export function rememberHand(chart: HandChart, b: Device, hand: Hand) {
  const fit = newHand(chart,openBounds(b),hand);
  if (!fit) return;
  saveFit(chart,b,fit); offers.set(key(chart,b),hand);
}
export function acceptHand(chart: HandChart, b: Bounds) {
  const id = key(chart,b), offer = offers.get(id);
  if (!offer) return;
  offers.delete(id);
  const fit = newHand(chart,b,offer);
  if (fit) store(id,fit);
}
/** A target size someone chose outlives a new hand. */
export function newHand(chart: HandChart, b: Bounds, hand: Hand): Fit | undefined {
  const fit = fitTo(chart,b,hand.edge,hand.points), size = readFit(chart,b)?.size;
  return fit && size ? { ...fit, size } : fit;
}

const session = new Map<string, Fit | undefined>();
function key(chart: HandChart, b: Device) {
  const orientation = b.width > b.height ? 'landscape' : 'portrait';
  return ['tunotes:hand-fit:v1',chart.instrument,chart.fingers.length,orientation,b.touch ? 'touch' : 'keys',phone(b) ? 'short' : 'regular'].join(':');
}
export function saveFit(chart: HandChart, b: Device, fit?: Fit) { offers.delete(key(chart,b)); store(key(chart,b),fit); }
function store(id: string, fit?: Fit) {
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
      && (f.from === undefined || ['left','right','bottom'].includes(f.from))
      && (f.at === undefined || Number.isFinite(f.at?.middle) && Number.isFinite(f.at?.length))
      && (f.fullEdge === undefined || typeof f.fullEdge === 'boolean')
      && (f.shape === undefined || Array.isArray(f.shape) && f.shape.length === chart.fingers.length
        && f.shape.every(pair => Array.isArray(pair) && pair.length === 2 && pair.every(n => Number.isFinite(n) && Math.abs(n)<100)))) return f;
  } catch { /* Invalid or unavailable storage selects automatic placement. */ }
}

/** A first hand was rested, placed automatically or skipped, so nothing asks again. A turned screen is another place to rest. */
const steps = new Set<string>();
const step = (chart: HandChart, way: string) => ['tunotes:hand-step',chart.instrument,chart.fingers.length,way].join(':');
export function markHandStep(chart: HandChart, ways: readonly string[] = ['portrait','landscape']) {
  for (const way of ways) {
    steps.add(step(chart,way));
    try { localStorage.setItem(step(chart,way),'done'); } catch { /* Remember for this visit. */ }
  }
}
export function handStepDone(chart: HandChart, b: Device) {
  const id = step(chart,b.width > b.height ? 'landscape' : 'portrait');
  if (steps.has(id) || readFit(chart,b)) return true;
  // Someone who dismissed the earlier tip already knows where Move my hand is.
  try { return !!localStorage.getItem(id) || localStorage.getItem('tunotes:fingering-tip-dismissed') === 'true'; } catch { return false; }
}
