// The everyday catch in practice. Same throw, bite and shake as the long story, then he finishes it sitting up.
// Fast answers simply interrupt: the next throw always starts from wherever he is.
import { caught, CONTACT } from './catch.js';
export const QUICK = 3700;
const s = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
export function quick(ms, raised, catchPose) {
  const p = caught(Math.min(ms, CONTACT + 1900), raised, catchPose),
    a = ms - CONTACT - 1560;
  if (a <= 0) return p;
  const at = (t, d) => s((a - t) / d),
    chew = at(0, 90) * (1 - at(1180, 200)) * (0.5 - 0.5 * Math.cos(a * 0.0215)),
    n = [150, 440, 730, 1000].filter((t) => a >= t).length,
    gulp = Math.exp(-(((a - 1250) / 110) ** 2)),
    glad = at(1330, 240) * (1 - at(1850, 280)),
    b = [150, 440, 730, 1000].filter((t) => a >= t && a < t + 520).pop();
  const live = caught(ms, raised, catchPose);
  return {
    ...p,
    down: 0,
    chin: 0,
    hold: 0,
    press: [0, 0],
    turn: live.turn > p.turn ? p.turn : p.turn,
    mouth: Math.max(0.5 * chew * (1 - at(1180, 100)), 0.95 * glad),
    headY: p.headY + 7 * chew + 20 * gulp - 6 * glad,
    head: p.head + 2.5 * chew * Math.sin(a * 0.0108) + 3 * glad,
    blink: Math.max(p.blink * (1 - at(0, 60)), 0.95 * gulp),
    earL: p.earL - 6 * chew - 9 * gulp,
    earR: p.earR + 6 * chew + 9 * gulp,
    browL: 5 + 3 * glad,
    browR: 5 + 3 * glad,
    tag: 10 * gulp,
    tail: 3 - 26 * glad * (0.5 - 0.5 * Math.cos(a * 0.016)),
    treat: [0, 0, -6, n < 4 ? 1 : 0],
    eaten: [0, 0.24, 0.45, 0.66, 0.7][n],
    crumbs: b ? [(a - b) / 520, 318, 512, 120] : [0, 0, 0, 0],
    breath: p.breath,
  };
}
