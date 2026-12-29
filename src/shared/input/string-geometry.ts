import type { HandChart } from './fingering-layout.ts';
import { readFit, saveFit, type Bounds, type Fit, type Point } from './hand-geometry.ts';

export type StringGrip = Record<'fingers' | 'strings', Fit>;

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
  return {
    fingers: readFit(part(chart, 'fingers'), b) ?? base.fingers,
    strings: readFit(part(chart, 'strings'), b) ?? base.strings,
  };
}
export function saveGrip(chart: HandChart, b: Bounds, grip: StringGrip) {
  saveFit(part(chart, 'fingers'), b, grip.fingers);
  saveFit(part(chart, 'strings'), b, grip.strings);
}

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const gap = 4, inset = 8;
/** A print is independent of contact order. Keep the natural stagger and
 * spacing in the existing hand-fit format, in units of average pitch. */
export function measureStringHand(b: Bounds, hand: keyof StringGrip, points: readonly Point[]): Fit | undefined {
  const fingers = hand === 'fingers';
  const spots = points.map(([x,y]): Point => fingers ? [y, b.width-b.safe.right-x] : [x, b.height-b.safe.bottom-y])
    .sort((a,b) => a[0]-b[0]);
  if (spots.length !== 4 || spots.some(([u,v]) => !Number.isFinite(u+v))) return;
  const gaps = spots.slice(1).map(([u],i) => u-spots[i]![0]);
  const closest = Math.min(...gaps);
  if (closest < 24) return;
  const size = clamp(Math.min(closest-gap,2*Math.min(...spots.map(p => p[1]))-4),48,68), pitch = clamp((spots[3]![0]-spots[0]![0])/3,52,124);
  const length = fingers ? b.height : b.width, middle = (spots[0]![0]+spots[3]![0])/2;
  const near = Math.min(...spots.map(p => p[1]));
  return { edge: fingers ? 'right' : 'bottom', flip: false, size, pitch, reach: clamp(near-size/2,0,110),
    at: { middle, length }, along: clamp(middle/length*100,0,100),
    shape: spots.map(([u,v]) => [(u-middle)/pitch,(v-near)/pitch]) };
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
export function stringLayout(b: Bounds, grip: StringGrip) {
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

/** Split the interval at its midpoint. Keep the middle half of each finger's
 * reach ordinary. Toward the nut is low, toward the bridge is high. */
export function touchedStop(finger: string, delta: number, span: number, placements: readonly string[]) {
  const altered = finger + (delta < 0 ? '-' : '+');
  return Math.abs(delta) > clamp(span*.26,14,24) && placements.includes(altered) ? altered : finger;
}
