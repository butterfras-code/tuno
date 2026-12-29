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
    fingers: { edge: 'right', pitch: small ? 64 : 78, size: small ? 56 : 68, reach: 12, along: 100, flip: false },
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
  const size = clamp(closest-gap,48,68), pitch = clamp((spots[3]![0]-spots[0]![0])/3,52,124);
  const length = fingers ? b.height : b.width, middle = (spots[0]![0]+spots[3]![0])/2;
  const near = Math.min(...spots.map(p => p[1]));
  return { edge: fingers ? 'right' : 'bottom', flip: false, size, pitch, reach: clamp(near-size/2,inset,90),
    at: { middle, length }, along: clamp(middle/length*100,0,100),
    shape: spots.map(([u,v]) => [(u-middle)/pitch,(v-near)/pitch]) };
}

function strip(fit: Fit, length: number, ceiling: number, start: number, extent: number) {
  const size = clamp(fit.size, 48, Math.min(ceiling, (length - 3 * gap) / 4));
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

/** The editor and every game lay out the same two strips in viewport CSS
 * pixels. Protect the music, the actions, and a full 48 px square per pad.
 * Hand order stays anatomical even when the selected range changes. */
export function stringLayout(b: Bounds, grip: StringGrip, placements?: readonly string[]) {
  const { width, height, safe } = b;
  const side = width > height && width >= 660;
  const edge = side ? 'right' : 'bottom';
  const right = width - safe.right, bottom = height - safe.bottom;
  const left = side ? Math.max(b.sideNavigation?.width ?? 370, right - clamp(width * .38, 308, 530)) : safe.left;
  const top = side ? b.sideNavigation?.top ?? 0 : Math.min(bottom - 276, Math.max(b.top + b.reading.height, Math.min(368, height * .56)));
  const room = right - left - 2 * inset;
  const available = bottom - top - 3 * inset;
  if (room < 280 || available < 252) return;
  const maxGap = Math.min(90, inset + (available - 252) * .3);
  const stringGap = clamp(grip.strings.reach, inset, maxGap);
  const strings = strip(grip.strings, room, Math.min(96, 48 + (available - 252) * .25), left + inset, width);
  const stringInset = (i: number) => Math.min(maxGap, stringGap + strings.inward(i));
  const y = bottom - Math.max(...[0,1,2,3].map(stringInset)) - strings.size;
  // Hold a lane for low and high variants even when a row uses just one.
  const fingers = strip(grip.fingers, y - top - 2 * inset, Math.min(88, (room - 124 - 2 * gap) / 3), top + inset, height);
  const fingerGap = clamp(grip.fingers.reach, inset, Math.min(90, room - 124 - 2 * gap - 3 * fingers.size + inset));
  // After tapping the right edge, keep the ordinary stops under the fingers.
  // Altered stops occupy the two lanes toward the palm.
  const measured = !!grip.fingers.shape;
  const padX = (i: number) => right - fingers.size/2 - Math.min(room - 124 - 2*gap - 3*fingers.size + inset, fingerGap + fingers.inward(i));
  const x = Math.min(...[0,1,2,3].map(padX)) - fingers.size - gap;
  const fingerTop = top + inset + fingers.offset;
  const actions = { left: left + inset, top: fingerTop, width: x - 1.5 * fingers.size - gap - 2 * inset - left, height: 3 * fingers.pitch + fingers.size };
  const stop = (placement: string): Point => {
    const row = Number(placement[0]) - 1;
    const shift = placement.endsWith('-') ? -1 : placement.endsWith('+') ? 1 : 0;
    const lane = measured ? (shift === 0 ? 0 : shift === 1 && (placements ? placements.includes(placement[0] + '-') : row === 3) ? 2 : 1) : 1-shift;
    return [padX(row) - lane*(fingers.size+gap), fingerTop + fingers.size / 2 + fingers.positions[grip.fingers.flip ? 3-row : row]!];
  };
  const attack = (i: number): Point => [left + inset + strings.offset + strings.size / 2 + strings.positions[grip.strings.flip ? 3-i : i]!, bottom - stringInset(i) - strings.size/2];
  return { edge, depth: Math.ceil(side ? width - left : height - fingerTop + inset), actions, fingers: { ...fingers, reach: fingerGap }, strings: { ...strings, reach: stringGap }, stop, attack } as const;
}
