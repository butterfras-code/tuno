import { chirp } from './signal.ts';

/** How long after a click to keep listening for it, in seconds. Bluetooth can hold a click back. */
export const listenFor = .45;
// Devices move a click by a millisecond or two, so compare short stretches rather than single samples.
const stretch = .002;
// Noise, claps and speech seldom look this much like the click at one moment. A few clicks prove less than many.
const clearly = (clicks: number) => clicks < 8 ? .62 : .5;

/**
 * How late clicks are heard, from the sound that followed each one. A click too quiet to stand out is still
 * there after every click, at the same moment. Anything else, a clap included, is not.
 */
export function measureDelay(after: readonly Float32Array[], rate: number): number | undefined {
  if (after.length < 3) return;
  const click = chirp(rate), step = Math.max(1, Math.floor(rate / 12000)), block = Math.round(stretch * rate);
  const blocks = Math.floor((Math.min(...after.map(a => a.length)) - click.length) / block);
  let own = 0;
  for (let i = 0; i < click.length; i += step) own += click[i]! ** 2;
  const likeness = after.map(sound => Float32Array.from({ length: Math.max(0, blocks) }, (_, b) => {
    let best = 0;
    for (let lag = b * block; lag < (b + 1) * block; lag += 2) {
      let cross = 0, heard = 0;
      for (let i = 0; i < click.length; i += step) { const x = sound[lag + i]!; cross += x * click[i]!; heard += x * x; }
      best = Math.max(best, Math.abs(cross) / Math.sqrt(own * heard + 1e-20));
    }
    return best;
  }));
  const together = Array.from({ length: Math.max(0, blocks) }, (_, b) =>
    likeness.map(l => Math.max(l[b - 1] ?? 0, l[b]!)).sort((a, c) => a - c)[after.length >> 1]!);
  const most = Math.max(0, ...together);
  if (most < clearly(after.length)) return;
  // An echo can be as clear as the click, but it always comes later.
  return together.findIndex(x => x >= .85 * most) * stretch;
}
