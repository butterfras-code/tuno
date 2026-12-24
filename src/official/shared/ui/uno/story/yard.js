// Yard Guard, sent home. A bonk, stars, he gets up, shakes it off and trots away to screen left.
// The page mirrors him when he guards from the other side.
import { smooth } from './figure.js';
import { guard } from './guard.js';
import { trot, STRIDE } from './trot.js';
// when each thing happens, in ms from the bonk
export const UP = 1150,
  GONE = 3300;
const s = (x, d) => smooth(x / d),
  clamp = (x) => Math.max(0, Math.min(1, x)),
  SPEED = 2.1;
export function getsUp(t, clock = 0) {
  // level carries his head to the spot both drawings share, then one drawing takes over from the other in 5 frames
  const swap = clamp((t - UP - 20) / 70);
  const seated = guard({
    dizzy: s(t - 120, 260) * (1 - s(t - UP + 260, 200)),
    bonk: t,
    level: s(t - UP + 260, 240),
    clock,
  });
  // off he goes: up on his feet, and already leaning into the first steps
  const go = Math.max(0, t - UP - 330),
    x = go < 420 ? (SPEED * go * go) / 840 : SPEED * (go - 210);
  const moving = trot(x / STRIDE, {
    joy: 0.9,
    run: s(go, 260),
    sit: 1 - s(t - UP - 90, 360),
    mouth: 0.65 + 0.13 * s(go, 300),
  });
  const fade = 1 - s(t - GONE + 420, 400);
  return { seated, moving, x, over: 1 - clamp(swap * 2 - 1), under: clamp(swap * 2) * fade };
}
