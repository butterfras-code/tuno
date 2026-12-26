// UnoMet with Trooper. The sound owns the time: fraction 0 is the beat, index counts beats.
// His tail is a stiff whip. Bounce brings it down on the floor with each beat. Sides sweeps the floor behind him and
// arrives at each side on the beat.
import { C, P, trooper } from './figure.js';
import { ease } from './time.js';
import { lerp, limb } from '../uno/story/trot.js';
import { bendy, curve } from '../uno/story/tail.js';

export const BOX = '-195 -95 1190 1190';
// the end of his spine, where his back meets his rump
const ROOT = [562, 786],
  LONG = 446,
  floorward = (s) => 36 * (1 - ease((s - 0.1) / 0.6)) + 4;
const INK = '#2a1512',
  N = 12,
  f1 = (v) => v.toFixed(1);
const width = (s) => (s < 0.12 ? 29 : 29 - 19 * ((s - 0.12) / 0.88) ** 0.9);
function whip(spine) {
  const pts = Array.from({ length: N + 1 }, (_, i) => spine(i / N));
  const tail = limb([...pts, lerp(pts[N - 1], pts[N], 1.4)], [...pts.map((_, i) => width(i / N)), 4]);
  // Light falls from above, so the lit edge swaps when the tail points the other way.
  const up = tail.L[5][1] <= tail.R[5][1],
    at = (i, k) => (up ? lerp(tail.L[i], tail.R[i], k) : lerp(tail.R[i], tail.L[i], k));
  const shade = curve([0, 3, 6, 9, 9, 6, 3, 0].map((i, n) => at(i, n < 4 ? 0.6 : 1.2)), true);
  const tip =
    'M' +
    [at(9, -0.3), at(9, 0.2), at(10, 0.4), at(9, 0.6), at(10, 0.8), at(9, 1.3), at(13, 2.6), at(13, -1.6)]
      .map((p) => p.map(f1).join(' '))
      .join('L') +
    'Z';
  return (
    `<g id="trooper-tail">` +
    P(tail.d, INK, `stroke="${INK}" stroke-width="15"`) +
    P(tail.d, C.coat) +
    `<clipPath id="trooper-tail-c"><path d="${tail.d}"/></clipPath><g clip-path="url(#trooper-tail-c)">${P(shade, C.shade)}${P(tip, C.white)}</g></g>`
  );
}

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
} = {}) {
  const wag = playing && mode !== 'edges' ? 1 : 0,
    f = ((fraction % 1) + 1) % 1;
  // 0 on the beat, 1 between beats. A little hang at the top, a quicker fall.
  const lift = (x) => ((1 - Math.cos(2 * Math.PI * x)) / 2) ** 0.8;
  let spine;
  if (mode === 'sides' && wag) {
    // The tail lies flat and whips across the floor behind him, from beside his haunch to beyond his front feet.
    // The floor climbs the page as it goes away from us, so the tip follows a low arch: out to the right it is nearest,
    // straight behind him it is hidden, and out to the left it shows past his legs.
    const swing = (delay) => {
      const c = Math.cos(Math.PI * ((((index % 2) + 2) % 2) + f - delay));
      return Math.sign(c) * Math.abs(c) ** 0.75;
    };
    // His rump goes with it a little.
    let [x, y] = [ROOT[0] - 24 * (1 - swing(0)), ROOT[1]];
    const points = [[x, y]];
    for (let i = 1; i <= 48; i++) {
      const s = (i - 0.5) / 48,
        a = ((66 - 106 * swing(0.12 * (1 - s))) * Math.PI) / 180;
      x += (Math.cos(a) * (a < Math.PI / 2 ? 0.92 : 1) * LONG) / 48;
      y -= (Math.sin(a) * 0.27 * LONG) / 48;
      points.push([x, y + 86 * (1 - 0.6 * Math.max(0, Math.sin(a))) * ease(s / 0.45)]);
    }
    spine = (s) => {
      const k = Math.min(47, Math.floor(s * 48));
      return lerp(points[k], points[k + 1], s * 48 - k);
    };
  } else {
    // The root leads and the tip arrives exactly with the sound. It stays nearly straight, curling a little toward his back.
    const angle = (s) => {
      const u = wag ? lift(f + 0.08 * (1 - s)) : 0.06;
      return (1 - u) * (floorward(s) - 28 * s * s) - u * (26 + 48 * s);
    };
    spine = bendy(...ROOT, 408, angle);
  }
  const tip = spine(1),
    flat = mode === 'sides' && wag,
    floor = flat ? 1 : Math.max(0, 1 - (905 - tip[1]) / 200),
    nod = playing && !still ? Math.exp(-f * 5) * Math.sin(Math.min(1, f * 3) * Math.PI) : 0,
    hold = ease(look);
  // Always drawn, so a change of tail mode only changes attributes.
  const puff = [
    [-150, 14, -160],
    [30, 0, -60],
    [48, 18, -18],
  ]
    .map(([x, y, a]) => {
      const r = f * 2.6,
        o = wag && mode === 'bounce' ? Math.max(0, 1 - r) * (0.45 + 0.55 * accent) : 0,
        c = Math.cos((a * Math.PI) / 180),
        s = Math.sin((a * Math.PI) / 180);
      return `<path d="M${f1(tip[0] + x + c * (14 + 40 * r))} ${f1(916 + y + s * (10 + 30 * r))}l${f1(c * 26)} ${f1(s * 22)}" stroke="#c89a63" stroke-width="9" opacity="${o.toFixed(2)}"/>`;
    })
    .join('');
  const [sx, sy] = spine(0.75),
    long = flat ? Math.abs(tip[0] - spine(0.4)[0]) * 0.56 : 150 - 40 * (1 - floor);
  return trooper({
    drawing: 'trooper/beat',
    title: 'Trooper keeping the beat with his tail',
    box: BOX,
    behind: `<ellipse cx="${f1(sx)}" cy="${f1(flat ? sy + 16 : 922)}" rx="${f1(long)}" ry="20" fill="#5b3a33" opacity="${(0.2 * floor).toFixed(2)}"/>`,
    crumbs: puff,
    tailArt: whip(spine),
    headTurn: 2 + 4 * hold - 2.4 * nod,
    headAt: [-2 * nod - 4 * hold, 6 * nod + 34 * tap + 3 * accent],
    look: {
      gaze: [-2 - 7 * hold, (1 - hold) - dial * 0.13],
      blink: Math.max(blink, tap > 0.05 ? ease(tap * 1.6) : 0),
      worry: 0.2 + 0.5 * accent + 0.2 * hold,
      mouth: (playing ? 0.34 : 0.12) + 0.05 * nod + 0.3 * tap,
      earN: 6 * hold - 6 * nod - 11 * accent - 12 * tap,
      earF: 6 * hold - 6 * nod - 11 * accent - 12 * tap,
    },
  });
}
