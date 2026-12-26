// Yard Guard. He sits under the tree looking up. Drawn to read at 40 to 100 px beside the pack.
import { uno, smooth } from './figure.js';
import { throat, lap } from './props.js';
import { whip, bendy, taper, fallen, TAIL } from './tail.js';
export const GUARD = '-245 -60 1190 1190';
// bark: ms since the bark began, or -1. tired 0..1, dizzy 0..1, joy 0..1, bonk ms or -1
export function guard({
  bark = -1,
  tired = 0,
  dizzy = 0,
  joy = 0,
  bonk = -1,
  clock = 0,
  still = false,
  level = 0,
  box = GUARD,
} = {}) {
  const t = clock,
    B = Math.sin,
    e = (a, d) => smooth(a / d);
  const k = bark < 0 || bark > 420 ? 0 : bark < 70 ? e(bark, 70) : 1 - e(bark - 120, 300);
  const hit = bonk < 0 ? 0 : Math.exp(-bonk / 130) * e(bonk, 40);
  const pant = still ? 0.5 : 0.5 + 0.5 * B(t * 0.021),
    up = (1 - 0.8 * tired) * (1 - dizzy) * (1 - 0.45 * joy);
  const turn = 1 - 0.45 * tired * (1 - dizzy) - 0.5 * dizzy - 0.75 * joy;
  const wag = joy * (still ? 0 : B(t * 0.02)),
    alert = still ? 0 : B(t * 0.004);
  const spine = bendy(
    ...TAIL,
    350,
    (s) =>
      fallen(s) -
      22 * joy * s -
      34 * (1 - tired) * (1 - dizzy) * s +
      14 * (tired + dizzy) * s +
      wag * (12 + 20 * s) +
      alert * 4 * s -
      10 * k * s,
  );
  const p = {
    tailArt: whip(spine, (s) => taper(s) * 1.12),
    throat,
    prop: lap(
      turn,
      (1 - smooth(level)) * Math.max(tired * (1 - k) * (0.7 + 0.3 * pant), 0.45 * dizzy),
      still ? 0 : 5 * B(t * 0.021),
    ),
    jawDrop: 12 * k,
    turn,
    roll: 21 * up + 11 * k,
    head: -3 * tired + (dizzy ? dizzy * (9 * (still ? 1 : B(t * 0.006))) : 0) + 4 * joy,
    headX: -16 * k * (1 - tired * 0.4) + 10 * hit,
    headY: -8 * up - 14 * k + 30 * tired + 3 * tired * pant + 44 * dizzy + 34 * hit - 6 * joy,
    lean: -1.6 * k + 2.2 * hit + (dizzy && !still ? dizzy * 2.4 * B(t * 0.006) : 0),
    liftL: [0, -10 * k],
    mouth: Math.max(1.45 * k, tired * (1 - dizzy) * (0.74 + 0.16 * pant), 0.98 * joy, 0.6 * dizzy),
    gaze: [
      -7 * (1 - joy) * (1 - dizzy) * (1 - 0.6 * tired) + dizzy * 9 * Math.cos(still ? 2 : t * 0.009),
      -9 * up + dizzy * 8 * B(still ? 2 : t * 0.009),
    ],
    blink: Math.min(1, hit * 1.4),
    earR: 9 * up - 16 * k + 16 * tired + 14 * dizzy - 22 * hit + 2 * alert,
    earL: -4 * up + 8 * k - 10 * tired - 10 * dizzy + 16 * hit,
    browL: 5 * up + 5 * k + 3 * tired + 5 * joy,
    browR: 7 * up + 6 * k + 6 * tired + 6 * joy,
    tag: 14 * k - 10 * hit + 5 * alert,
    breath: pant * (0.4 + tired),
  };
  // level: head straight ahead, exactly as the walking drawing carries it, so one can take over from the other
  const n = smooth(level),
    flat = {
      roll: 0,
      turn: 1,
      head: 6,
      headX: 0,
      headY: 0,
      mouth: 0.65,
      gaze: [-7, -2],
      blink: p.blink,
      earR: -8,
      earL: 6,
      browL: 3,
      browR: 4,
      jawDrop: 0,
      lean: 0,
      tag: 0,
      breath: 0,
    };
  if (n)
    for (const k in flat)
      p[k] = Array.isArray(flat[k])
        ? p[k].map((v, i) => v + (flat[k][i] - v) * n)
        : p[k] + (flat[k] - p[k]) * n;
  return uno(p, 'Uno guarding the yard', box, 'uno/guard');
}
