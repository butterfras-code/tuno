// The Classic super toasts: one longer performance for each practice buddy, played by ../../signature.ts.
import type { Buddy } from '../../../../../shared/theme/buddy.ts';
import { chestBump } from '../../squirrel-performer.ts';
import * as Uno from './uno.js';
import * as Percy from './percy.js';
import * as Trooper from './trooper.js';
import * as Daisy from './daisy.js';
import * as Ollie from './ollie.js';

export interface Toast {
  /** Length of the performance in ms. */
  LENGTH: number;
  /** The moment that stands for all of it with reduced motion. */
  HELD: number;
  /** When the message comes, for a toast that keeps it back. */
  REVEAL?: number;
  /** Whether the message arrives as a shout, larger than usual. */
  LOUD?: boolean;
  frameGap?: number;
  /** The whole drawing at a time in ms. `half` is how much floor shows each side of the middle, in its own units. */
  draw(ms: number, half?: number, still?: boolean): string;
}
export const toasts: Record<Buddy, Toast> = { Uno, Percy, Trooper, Daisy, Ollie, Squirrels: chestBump('classic') };
