import type { Point } from '../../../shared/input/hand-geometry.ts';
import type { Area } from '../../../shared/input/string-space.ts';

export type Side = 'left' | 'right';
/** Where the partial hand reaches, as fractions of the screen. Up is always higher. */
export interface Reach { x: number; top: number; bottom: number }
/** Room for the heading over the rail. */
export const PARTIAL_HEADING = 28;
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));

/** A swipe in either direction, or nothing when it is too short to show a reach. */
export function readReach([a, b]: [Point, Point], screen: { width: number; height: number }): Reach | undefined {
  if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 72) return;
  return { x: (a[0] + b[0]) / 2 / screen.width, top: Math.min(a[1], b[1]) / screen.height, bottom: Math.max(a[1], b[1]) / screen.height };
}

/**
 * Put the partial rail in the space the first hand leaves, and give the music everything on its other side.
 * `side` is only the automatic choice. A reach decides for itself.
 */
export function fitPartials(area: Area, side: Side, screen: { width: number; height: number }, reach?: Reach) {
  const width = Math.min(screen.width < 520 ? 66 : 100, area.width);
  const room = Math.max(0, area.height - PARTIAL_HEADING), top = area.top + PARTIAL_HEADING;
  let center = area.left + (side === 'left' ? width / 2 : area.width - width / 2);
  let height = Math.min(room, 470), middle = top + room / 2;
  if (reach) {
    const x = reach.x * screen.width, inset = Math.max(width / 2, Math.min(area.width * .36, area.width - 196 - width / 2));
    side = x < area.left + area.width / 2 ? 'left' : 'right';
    center = side === 'left' ? area.left + clamp(x - area.left, width / 2, inset) : area.left + area.width - clamp(area.left + area.width - x, width / 2, inset);
    height = clamp((reach.bottom - reach.top) * screen.height, Math.min(264, room), room);
    middle = clamp((reach.top + reach.bottom) / 2 * screen.height, top + height / 2, top + room - height / 2);
  }
  const left = center - width / 2, end = area.left + area.width;
  return {
    side,
    rail: { left, top: middle - height / 2, width, height },
    reading: { top: area.top, height: area.height, ...(side === 'left' ? { left: left + width, width: end - left - width } : { left: area.left, width: left - area.left }) },
  };
}
