import { readHand } from './hand-reading.ts';
import { stringSpace, type Area } from './string-space.ts';
import type { HandChart } from './fingering-layout.ts';
import { readFit, saveFit, type Bounds, type Fit, type Point } from './hand-geometry.ts';

type StringFit = Fit & { points?: Point[]; viewport?: Point };
export type StringGrip = Record<'fingers' | 'strings', StringFit>;

// Keep the old four-finger hand intact. A single row of pads cannot describe
// the two independent reaches, and neither should inherit a brass arrangement.
function part(chart: HandChart, hand: keyof StringGrip) {
  return { ...chart, instrument: chart.instrument + '-' + hand };
}
export function defaultGrip(b: Bounds): StringGrip {
  const small = Math.min(b.width, b.height) < 500;
  return {
    fingers: { edge: 'right', pitch: small ? 64 : 78, size: small ? 56 : 68, reach: 12, along: 50, flip: false },
    strings: { edge: 'bottom', pitch: small ? 76 : 90, size: small ? 64 : 74, reach: 14, along: 50, flip: false },
  };
}
export function readGrip(chart: HandChart, b: Bounds): StringGrip {
  const base = defaultGrip(b);
  function read(hand: keyof StringGrip) {
    const fit: StringFit | undefined = readFit(part(chart, hand),b);
    if (!fit) return base[hand];
    if (fit.points === undefined) return fit;
    const valid = (p: unknown): p is Point => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
    if (!valid(fit.viewport) || fit.viewport.some(v => v <= 0) ||
        !Array.isArray(fit.points) || fit.points.length !== 4 || !fit.points.every(valid)) return base[hand];
    return fit;
  }
  return { fingers:read('fingers'), strings:read('strings') };
}
export function saveGrip(chart: HandChart, b: Bounds, grip: StringGrip) {
  saveFit(part(chart, 'fingers'), b, grip.fingers);
  saveFit(part(chart, 'strings'), b, grip.strings);
}

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const gap = 4, inset = 8;
function center(points: Point[]): Point {
  return [points.reduce((sum,p) => sum+p[0],0)/4,points.reduce((sum,p) => sum+p[1],0)/4];
}

/** Keep the measured shape in CSS pixels. On resize, move the center with
 * the viewport without stretching the student's fingers apart. */
function restored(b: Bounds, fit: StringFit, scale = 1, along = fit.along, reach = fit.reach) {
  const [x,y] = center(fit.points!);
  const dx = b.width === fit.viewport![0] && along === fit.along ? x : b.width*along/100;
  const dy = b.height === fit.viewport![1] && reach === fit.reach ? y : b.height*reach/100;
  return fit.points!.map(([u,v]): Point => [dx+(u-x)*scale,dy+(v-y)*scale]);
}

export function adjustStringHand(b: Bounds, _hand: keyof StringGrip, fit: StringFit, values: Partial<StringFit>): StringFit {
  const changed = {...fit,...values};
  if (!fit.points) {
    if (values.along !== undefined) delete changed.at;
    return changed;
  }
  changed.points = restored(b,fit,changed.pitch/fit.pitch,changed.along,changed.reach);
  changed.viewport = [b.width,b.height];
  return changed;
}

/** Read finger order independently of contact order, including a palm-down
 * typing posture. The editor can reverse this guess without moving a pad. */
export function measureStringHand(b: Bounds, hand: keyof StringGrip, points: readonly Point[]): StringFit | undefined {
  if (points.length !== 4 || points.some(([x,y]) => !Number.isFinite(x+y))) return;
  const separation = Math.min(...points.flatMap(([x,y],i) => points.slice(i+1).map(([u,v]) => Math.hypot(x-u,y-v))));
  if (separation < 16) return;
  const fingers = hand === 'fingers';
  const {order} = readHand(points.map(([x,y]) => ({x,y})),b,fingers ? 'left' : 'right',undefined,true);
  const sorted = order.map(i => points[i]!);
  const [x,y] = center(sorted);
  const pitch = sorted.slice(1).reduce((sum,[u,v],i) => sum+Math.hypot(u-sorted[i]![0],v-sorted[i]![1]),0)/3;
  return {edge:fingers ? 'right' : 'bottom', flip:false, size:clamp(Math.floor(separation-gap),48,68),
    pitch:clamp(pitch,52,124), along:clamp(x/b.width*100,0,100), reach:clamp(y/b.height*100,0,100),
    points:sorted, viewport:[b.width,b.height]};
}

function strip(fit: Fit, length: number, ceiling: number, start: number, extent: number) {
  const size = clamp(fit.size, 48, Math.floor(Math.min(ceiling, (length - 3 * gap) / 4)));
  const pitch = clamp(fit.pitch, size + gap, (length - size) / 3);
  const travel = Math.max(0, length - size - pitch * 3);
  const middle = fit.at && fit.at.length === extent ? fit.at.middle : undefined;
  const offset = middle === undefined ? travel * fit.along / 100 : clamp(middle-start-1.5*pitch-size/2,0,travel);
  const step = size + gap;
  const positions = [0];
  for (let i=1; i<3; i++) {
    const ideal = ((fit.shape?.[i]?.[0] ?? i-1.5)+1.5)*pitch;
    positions.push(clamp(ideal, positions[i-1]!+step, 3*pitch-(3-i)*step));
  }
  positions.push(3*pitch);
  const inward = (i: number) => Math.max(0,(fit.shape?.[i]?.[1] ?? 0)*pitch);
  return { size, pitch, travel, offset, positions, inward };
}

/** The staff shares the height of the stopping hand. Only the string
 * attacks and the toolbar below the staff need a bottom reservation. */
function edgeLayout(b: Bounds, grip: StringGrip) {
  const { width, height, safe } = b;
  const side = width > height && width >= 660;
  const edge = side ? 'right' : 'bottom';
  const right = width - safe.right, bottom = height - safe.bottom;
  const left = side ? Math.max(b.sideNavigation?.width ?? 370, right - clamp(width * .38, 308, 530)) : safe.left;
  const top = side ? b.sideNavigation?.top ?? 0 : 120;
  const room = right - left;
  if (room < 280 || bottom-top < 260) return;
  const strings = strip(grip.strings, room, Math.min(88, (bottom-top-208)*.55), left, width);
  const stringGap = Math.min(grip.strings.reach, 100);
  const depthAt = (fit: Fit, size: number, gap: number, inward: number) =>
    Math.max(size/2, gap + (fit.shape ? fit.size : size)/2 + inward);
  const attack = (i: number): Point => [
    left + strings.offset + strings.size/2 + strings.positions[grip.strings.flip ? 3-i : i]!,
    bottom - Math.min(bottom-top-208-strings.size/2, depthAt(grip.strings, strings.size, stringGap, strings.inward(i))),
  ];
  const floor = Math.min(...[0,1,2,3].map(i => attack(i)[1])) - strings.size/2 - gap;
  const fingers = strip(grip.fingers, floor-top, Math.min(84,Math.floor(room*.21)), top, height);
  const fingerGap = Math.min(grip.fingers.reach, 90);
  const stop = (placement: string): Point => {
    const row = Number(placement[0]) - 1;
    return [right - Math.min(room - (side ? 150 : 224) - fingers.size/2,
      depthAt(grip.fingers, fingers.size, fingerGap, fingers.inward(row))),
      top + fingers.offset + fingers.size/2 + fingers.positions[grip.fingers.flip ? 3-row : row]!];
  };
  const inside = Math.min(...['1','2','3','4'].map(n => stop(n)[0])) - fingers.size/2 - gap;
  const rail = Math.min(inside, right - clamp(width*.2,64,112));
  const actions = { left:left+inset, top:side ? top+inset : floor-48, width:rail-left-inset-gap,
    height:side ? floor-top-inset : 48 };
  const depth = Math.ceil(side ? width-left : Math.max(height-actions.top+gap, Math.min(height*.2,180)));
  return { edge, depth, rail, floor, rightInset: side ? 0 : Math.ceil(width-rail), actions,
    fingers: { ...fingers, reach: fingerGap }, strings: { ...strings, reach: stringGap }, stop, attack } as const;
}

type Layout = Omit<NonNullable<ReturnType<typeof edgeLayout>>,keyof StringGrip> &
  Record<keyof StringGrip,Pick<Fit,'size'|'pitch'|'reach'>> & {reading?: Area; adjustment?: string};

/** Saved edge fits and automatic hands keep their original geometry. Once a
 * hand is measured, the screen fits around both sets of absolute centers. */
export function stringLayout(b: Bounds, grip: StringGrip): Layout | undefined {
  const {fingers,strings} = grip;
  if (!fingers.points && !strings.points && !fingers.flip && !strings.flip) return edgeLayout(b,grip);
  // Use the untouched automatic group as a suggestion until it is measured.
  // The other hand's X/Y percentages must not shift this suggestion.
  const automatic = defaultGrip(b);
  const edges = edgeLayout(b,{
    fingers:fingers.points ? automatic.fingers : {...fingers,flip:false},
    strings:strings.points ? automatic.strings : {...strings,flip:false},
  });
  if (!edges && (!fingers.points || !strings.points)) return;
  const raw = [
    ...(fingers.points ? restored(b,fingers) : ['1','2','3','4'].map(edges!.stop)),
    ...(strings.points ? restored(b,strings) : [0,1,2,3].map(edges!.attack)),
  ];
  const layout = stringSpace(b,raw,fingers.size,strings.size,!fingers.points);
  if (!layout) return edges && { ...edges, adjustment:'Try a larger window to fit both hands and the music.' };
  const { reading, actions, adjustment, points } = layout;
  // Reverse labels only after settling, so a correction never shifts a target.
  return { edge:'bottom', reading, actions, adjustment, rail:b.width, floor:b.height,
    depth:b.height-reading.top-reading.height, rightInset:b.width-reading.left-reading.width,
    fingers:{size:layout.fingerSize, pitch:fingers.pitch, reach:fingers.reach},
    strings:{size:layout.stringSize, pitch:strings.pitch, reach:strings.reach},
    stop:n => points[fingers.flip ? 4-Number(n[0]) : Number(n[0])-1]!,
    attack:i => points[strings.flip ? 7-i : i+4]!,
  };
}

/** Split the interval at its midpoint. Keep the middle half of each finger's
 * reach ordinary. Toward the nut is low, toward the bridge is high. */
export function touchedStop(finger: string, delta: number, span: number, placements: readonly string[]) {
  const altered = finger + (delta < 0 ? '-' : '+');
  return Math.abs(delta) > clamp(span*.26,14,24) && placements.includes(altered) ? altered : finger;
}
