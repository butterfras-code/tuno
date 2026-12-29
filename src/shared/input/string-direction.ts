import type { Point } from './hand-geometry.ts';
import { touchedStop } from './string-geometry.ts';

/** Nut to bridge follows the hand, independently of the screen axes. */
export function fingerAxis(index: Point, little: Point): Point {
  const dx = little[0]-index[0], dy = little[1]-index[1];
  const length = Math.hypot(dx,dy);
  return length ? [dx/length,dy/length] : [0,1];
}

export function direction([x,y]: Point, placement: string) {
  const sign = placement.endsWith('-') ? -1 : 1;
  if (Math.abs(x) > Math.abs(y)) return x*sign < 0 ? 'left of' : 'right of';
  return y*sign < 0 ? 'above' : 'below';
}

/** A player may land in the outer band or slide there while preparing.
 * Re-entering the ordinary zone has a small deadband to ignore touch jitter. */
export function projectedStop(finger: string, dx: number, dy: number, axis: Point, span: number,
  placements: readonly string[], previous?: string) {
  const distance = dx*axis[0]+dy*axis[1];
  const sign = Math.sign(distance);
  const returning = previous === finger + (sign < 0 ? '-' : '+');
  return touchedStop(finger,distance + (returning ? sign*4 : 0),span,placements);
}
