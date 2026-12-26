// UnoMet. The sound owns the time: fraction 0 is the beat, index counts beats.
// Bounce thumps the floor on the beat. Sides sweeps the floor behind him and arrives at each side on the beat.
import { uno, smooth } from './figure.js';
import { whip, bendy, taper, fallen, TAIL } from './tail.js';
export const BOX = '-245 -66 1190 1190';
const cos = Math.cos,
  PI = Math.PI;
export function beat({
  playing = false,
  still = false,
  index = 0,
  fraction = 0,
  mode = 'bounce',
  accent = 0,
  tap = 0,
  look = 0,
  dial = 0,
  blink = 0,
  breath = 0,
} = {}) {
  const on = playing ? 1 : 0,
    wag = on && mode !== 'edges' ? 1 : 0,
    f = ((fraction % 1) + 1) % 1;
  // lift: 0 on the beat, 1 between beats. A little hang at the top, a quicker fall.
  const lift = (x) => {
    const c = (1 - cos(2 * PI * x)) / 2;
    return c ** 0.8;
  };
  let spine,
    far = 0;
  if (mode === 'sides' && wag) {
    const sw = (d) => cos(PI * ((((index % 2) + 2) % 2) + f - d)),
      L = 412;
    far = smooth((1 - sw(0)) / 2);
    spine = (s) => {
      const th = sw(0.1 * (1 - s)) * 1.42,
        x = Math.sin(th),
        z = cos(th);
      return [
        314 + x * L * s,
        TAIL[1] + 12 + 72 * smooth(s / 0.8) - z * 64 * s - 30 * s * s * s * Math.abs(x),
      ];
    };
  } else {
    // the root leads and the tip arrives exactly with the sound
    const at = (s) => {
      const u = wag ? lift(f + 0.1 * (1 - s)) : 0.04;
      return (1 - u) * (fallen(s) - 30 * s * s * s) - u * (4 + 66 * smooth(s / 0.55));
    };
    spine = bendy(...TAIL, 362, at);
  }
  const thump = wag ? Math.exp(-f * 9) : 0,
    tip = spine(1),
    floor = mode === 'sides' ? 0.55 : Math.max(0, 1 - (900 - tip[1]) / 170);
  const nod = playing && !still ? Math.exp(-f * 5) * Math.sin(Math.min(1, f * 3) * PI) : 0;
  const shade = `<ellipse cx="${spine(0.75)[0].toFixed(1)}" cy="916" rx="${(150 - 40 * (1 - floor)).toFixed(1)}" ry="20" fill="url(#uno-shade)" opacity="${(floor * 0.8).toFixed(2)}"/>`;
  // Always drawn, so a change of tail mode only changes attributes.
  const puff = [
    [-150, 14, -160],
    [34, -2, -60],
    [52, 16, -18],
  ]
    .map(([x, y, a]) => {
      const r = f * 2.6,
        o = wag && mode === 'bounce' ? Math.max(0, 1 - r) * (0.45 + 0.55 * accent) : 0,
        A = (a * PI) / 180;
      return `<path d="M${(tip[0] + x + cos(A) * (14 + 40 * r)).toFixed(1)} ${(912 + y + Math.sin(A) * (10 + 30 * r)).toFixed(1)}l${(cos(A) * 26).toFixed(1)} ${(Math.sin(A) * 22).toFixed(1)}" stroke="#c89a63" stroke-width="9" opacity="${o.toFixed(2)}"/>`;
    })
    .join('');
  const t = tap,
    hold = smooth(look);
  return uno(
    {
      behind: shade,
      front: puff,
      tailArt: whip(spine, taper, 'uno-tail', far),
      turn: 0.24 + 0.54 * hold,
      gaze: [-1 - 8 * hold, -2 * (1 - hold) - dial * 0.13],
      head: -1 + 4 * hold - 2.2 * nod,
      headY: 4 + 7 * nod + 34 * t + 3 * accent,
      headX: -3 * nod,
      breath,
      mouth: playing ? 0.5 + 0.1 * nod + 0.35 * t : 0.36 + 0.4 * t,
      blink: Math.max(blink, t > 0.05 ? smooth(t * 1.6) : 0),
      earL: -6 * nod - 9 * accent - 12 * t,
      earR: 6 * nod + 9 * accent + 12 * t,
      browL: 3 * on + 7 * accent + 4 * hold,
      browR: 4 * on + 8 * accent + 6 * hold,
      tag: 9 * nod - 5 * accent,
    },
    'Uno keeping the beat with his tail',
    BOX,
    'uno/beat',
  );
}
