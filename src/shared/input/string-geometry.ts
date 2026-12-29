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
function strip(fit: Fit, length: number, ceiling: number) {
  const size = clamp(fit.size, 48, Math.min(ceiling, (length - 3 * gap) / 4));
  const pitch = clamp(fit.pitch, size + gap, (length - size) / 3);
  const travel = Math.max(0, length - size - pitch * 3);
  return { size, pitch, travel, offset: travel * fit.along / 100 };
}

/** The editor and every game lay out the same two strips in viewport CSS
 * pixels. Protect the music, the actions, and a full 48 px square per pad.
 * Hand order stays anatomical even when the selected range changes. */
export function stringLayout(b: Bounds, grip: StringGrip) {
  const { width, height, safe } = b;
  const side = width > height && width >= 660;
  const edge = side ? 'right' : 'bottom';
  const right = width - safe.right, bottom = height - safe.bottom;
  const left = side ? Math.max(b.sideNavigation?.width ?? 370, right - clamp(width * .38, 308, 530)) : safe.left;
  const top = side ? b.sideNavigation?.top ?? 0 : Math.min(bottom - 276, Math.max(b.top + b.reading.height, Math.min(368, height * .56)));
  const room = right - left - 2 * inset;
  const available = bottom - top - 3 * inset;
  if (room < 280 || available < 252) return;
  const stringGap = clamp(grip.strings.reach, inset, Math.min(90, inset + (available - 252) * .3));
  const strings = strip(grip.strings, room, Math.min(96, 48 + (available - 252) * .25));
  const y = bottom - stringGap - strings.size;
  // Hold a lane for low and high variants even when a row uses just one.
  const fingers = strip(grip.fingers, y - top - 2 * inset, Math.min(88, (room - 124 - 2 * gap) / 3));
  const fingerGap = clamp(grip.fingers.reach, inset, Math.min(90, room - 124 - 2 * gap - 3 * fingers.size + inset));
  const x = right - fingerGap - fingers.size * 1.5 - gap;
  const fingerTop = top + inset + fingers.offset;
  const actions = { left: left + inset, top: fingerTop, width: x - 1.5 * fingers.size - gap - 2 * inset - left, height: 3 * fingers.pitch + fingers.size };
  const stop = (placement: string): Point => {
    const row = Number(placement[0]) - 1;
    const shift = placement.endsWith('-') ? -1 : placement.endsWith('+') ? 1 : 0;
    return [x + shift * (fingers.size + gap), fingerTop + fingers.size / 2 + (grip.fingers.flip ? 3 - row : row) * fingers.pitch];
  };
  const attack = (i: number): Point => [left + inset + strings.offset + strings.size / 2 + (grip.strings.flip ? 3 - i : i) * strings.pitch, y + strings.size / 2];
  return { edge, depth: Math.ceil(side ? width - left : height - fingerTop + inset), actions, fingers: { ...fingers, reach: fingerGap }, strings: { ...strings, reach: stringGap }, stop, attack } as const;
}
