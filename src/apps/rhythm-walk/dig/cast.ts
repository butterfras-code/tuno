import { portrait } from '../../../official/shared/ui/buddies.ts';
import type { Buddy } from '../../../shared/theme/buddy.ts';

/** How far a drawing is moved from its place while its animal works. */
export interface Motion { y: number; turn: number; squash?: number }
/** One animal in the yard. A new drawing or performance changes only its entry here. */
export interface Actor {
  name: Buddy;
  picture: () => string;
  /** Mirror the drawing, to face the hole. */
  flip?: boolean;
  /** The performance, at a time in milliseconds. */
  work: (now: number) => Motion;
  /** Whether dirt leaves the paws, or the shovel, at this moment. */
  throws: (now: number) => boolean;
}
const rock = (now: number, late: number) => Math.sin(now / 62 + late);
const helper = (name: Buddy, side: -1 | 1, late: number) => ({
  name, side, flip: side < 0, picture: () => portrait(name),
  work: (now: number): Motion => ({ y: -Math.abs(rock(now, late)) * 3, turn: rock(now, late) * 3.2 }), throws: (now: number) => rock(now, late) > -.2,
});
/** Who digs. `at` is where in the hole, from one wall (-1) to the other (1), and `share` is how much of its width the
 * animal may fill, so a second one can join. The first goes down the side tunnels. */
export const diggers: readonly (Actor & { at: number; share: number })[] = [{
  name: 'Uno', at: 0, share: 1, picture: () => portrait('Uno'),
  work: now => { const beat = Math.sin(now / 52); return { y: 4 + Math.abs(beat) * 6, turn: beat * 7, squash: .95 }; }, throws: () => true,
}];
/** Who kicks dirt in when Uno wants up, one on each side of the hole. These sitting portraits stand in for a digging pose. */
export const helpers: readonly (Actor & { side: -1 | 1 })[] = [helper('Daisy', 1, 0), helper('Trooper', -1, 1.9)];

/** The part of a square that a drawing really fills. */
export interface Ink { left: number; top: number; right: number; bottom: number }
const whole: Ink = { left: 0, top: 0, right: 1, bottom: 1 }, known = new Map<string, Promise<Ink>>();
/** Drawings leave different margins. Measured once each, so any of them can stand exactly on the ground. */
export function inkOf(src: string): Promise<Ink> {
  let ink = known.get(src);
  if (!ink) known.set(src, ink = measure(src).catch(() => whole));
  return ink;
}
async function measure(src: string): Promise<Ink> {
  const image = new Image(), size = 96; image.src = src; await image.decode();
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  const pen = canvas.getContext('2d', { willReadFrequently: true })!, wide = image.naturalWidth || 1, tall = image.naturalHeight || 1, fit = size / Math.max(wide, tall);
  pen.drawImage(image, (size - wide * fit) / 2, (size - tall * fit) / 2, wide * fit, tall * fit);
  const { data } = pen.getImageData(0, 0, size, size); let left = size, top = size, right = 0, bottom = 0;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (data[(y * size + x) * 4 + 3]! > 100) { left = Math.min(left, x); right = Math.max(right, x + 1); top = Math.min(top, y); bottom = Math.max(bottom, y + 1); }
  return right > left ? { left: left / size, top: top / size, right: right / size, bottom: bottom / size } : whole;
}
