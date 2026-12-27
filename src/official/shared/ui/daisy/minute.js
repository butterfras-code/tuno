// Daisy's quiet minute, in her bed beside a student. Her ears do most of the talking, and she would like it known that she was not looking.
// Times are milliseconds. In a pose, `gaze` and the head count forward as negative: ahead of her is -x, and back toward you is +x.
// `face` is which way her head points: ahead of her (0) or round to the front (0.5).
import { bump, clamp, ease, full, span } from '../storybook/napper.js';

export const LENGTH = 60000;
// keys(t, [[ms, value], ...]) eases from one value to the next. A value may be a list of numbers.
const keys = (t, k) => {
  if (t <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++)
    if (t < k[i][0]) {
      const [a, x] = k[i - 1],
        [b, y] = k[i],
        e = ease((t - a) / (b - a));
      return Array.isArray(x) ? x.map((v, j) => v + (y[j] - v) * e) : x + (y - x) * e;
    }
  return k.at(-1)[1];
};
const pulse = (t, a, b, up = 200, off = up) => span(t, a, a + up) * (1 - span(t, b, b + off));
const flick = (t, ...at) => at.reduce((s, a) => s + (t < a || t > a + 360 ? 0 : Math.sin(((t - a) / 360) * Math.PI * 3) * (1 - (t - a) / 360)), 0);
const BLINKS = [1300, 5900, 8300, 9900, 14300, 21700, 26700, 31900, 33100, 38700, 40300, 56600, 58900];

// The body: down onto the bed, chin to the toy, and up again.
const LIE = 28000,
  REST = LIE + 2500,
  CHIN = 33400,
  WAKE = 51600,
  RISE = 53700;
/** Where the minute starts for a dog who is already asleep. */
export const ASLEEP = 44200;
/** She finishes these before she stops for a hand: the yawn, lying down, seeing to the flamingo and getting up. */
export const busy = (time) => {
  const t = time % LENGTH;
  return [[22700, 26300], [LIE - 1300, REST + 200], [CHIN - 300, 37000], [WAKE - 200, RISE + 2000]].some(([a, b]) => t > a && t < b);
};
export function minutePose(time) {
  const t = ((time % LENGTH) + LENGTH) % LENGTH;
  const down = clamp((t - LIE) / 2500) * (1 - clamp((t - RISE) / 1900)),
    nap = ease((t - CHIN) / 1500) * (1 - ease((t - WAKE - 500) / 1500));
  const gaze = keys(t, [[0, [-4, 1]], [3900, [-4, 1]], [4040, [8, -1]], [7300, [8, -1]], [7500, [-2, 0]], [9300, [-3, 1]], [9500, [2, 0]], [14600, [2, 0]], [14900, [-9, -4]], [17300, [-9, -4]], [17420, [8, 1]], [18500, [8, 1]], [18590, [-9, -5]], [19700, [-9, -4]], [19820, [7, 1]], [20300, [7, 1]], [20390, [-9, -5]], [21600, [-7, -2]], [22200, [-3, 1]], [26500, [-3, 1]], [26800, [-5, 8]], [REST - 900, [-5, 7]], [REST, [-4, 1]], [32300, [-4, 1]], [32500, [-4, 8]], [CHIN + 1500, [-3, 6]], [36900, [-3, 5]], [37100, [3, -6]], [41800, [3, -5]], [WAKE, [2, -4]], [54000, [-4, 1]], [LENGTH, [-4, 1]]]);
  // A noise behind her: the ears hear it, then the eyes go, and the head follows when it has decided to.
  const face = keys(t, [[0, 0], [4700, 0], [5500, 0.62], [7300, 0.62], [8300, 0], [9300, 0], [9900, 0.5], [14500, 0.5], [15100, 0], [CHIN, 0], [CHIN + 1400, 0.15], [WAKE + 500, 0.15], [WAKE + 2000, 0], [LENGTH, 0]]);
  const tilt = pulse(t, 9900, 13700, 520, 640),
    aloof = pulse(t, 14800, 21300, 520, 900),
    caught = pulse(t, 18590, 19500, 110, 500) + pulse(t, 20390, 21300, 110, 500);
  const y = pulse(t, 23000, 24850, 950, 330),
    push = bump(t, 35500, 36050) + bump(t, 36250, 36800),
    glad = pulse(t, 37300, 41600, 700, 900);
  const doze = pulse(t, 43600, 50600, 700, 350),
    lids = keys(t, [[41200, 0], [42000, 0.45], [42500, 0.3], [43400, 0.75], [44100, 1], [50700, 1], [50950, 0], [51200, 0.5], [WAKE, 0], [LENGTH, 0]]);
  const smack = (0.5 - 0.5 * Math.cos((clamp((t - 25350) / 760) * 2 * Math.PI) * 2)) * pulse(t, 25350, 26000, 60, 60);
  const breath = 0.5 - 0.5 * Math.cos((t / LENGTH) * 2 * Math.PI * 16);
  const head = [
    2 * aloof - 8 * tilt + 10 * y - 13 * push,
    -5 * tilt - 13 * aloof - 6 * caught - 34 * y + 10 * bump(t, 24950, 25500) + 34 * pulse(t, CHIN + 900, WAKE + 100, 700, 700) + 5 * push + 12 * pulse(t, 26700, LIE + 700, 300, 900) + 9 * pulse(t, 32400, CHIN + 300, 300, 600),
    -24 * tilt + 7 * aloof + 20 * y - 16 * pulse(t, CHIN + 700, WAKE + 100, 800, 700) - 6 * push - 8 * pulse(t, 26700, LIE + 700, 300, 900) + 5 * pulse(t, 5100, 7300, 700, 700),
  ];
  // [the ear on the side she faces, the one behind]
  const alert = pulse(t, 3000, 7400, 150, 700);
  const ears = [
    -11 * pulse(t, 3300, 7400, 150, 700) - 9 * flick(t, 1900, 31600, 57800) + 8 * bump(t, 17360, 18600) + 9 * bump(t, 19760, 20420) - 10 * bump(t, 46800, 47100),
    15 * alert + 8 * flick(t, 8900, 39800) + 10 * tilt - 11 * bump(t, 47050, 47400) + 14 * bump(t, 50500, 50900),
  ];
  return full({
    down,
    nap,
    // Asleep she already faces round, so this is only the difference.
    turn: face - ease(nap * 1.1),
    gaze,
    head,
    ears,
    ear: 6 * tilt + 3 * caught - 5 * glad,
    fold: 0.7 * y + 0.12 * doze,
    brow: 4 * tilt + 3 * y + 3 * pulse(t, 37050, 41000, 300, 800) + 2 * alert,
    blink: Math.max(lids, pulse(t, 23250, 24900, 420, 420), 0.38 * glad * (t < 41200 ? 1 : 0), 0.3 * pulse(t, 15300, 17300, 300, 120), ...BLINKS.map((b) => bump(t, b - 95, b + 95))),
    mouth: Math.max(y, 0.16 * smack),
    yawn: ease((y - 0.25) / 0.75),
    breath: breath * (1 + 0.5 * doze) + 1.2 * y,
    wag: 0.5 * bump(t, 37200, 38400) * Math.sin(t / 88),
    swing: 3 * Math.sin(t / 900) * (tilt + aloof) * 0.5,
    toy: [30, 3, 5].map((v) => v * (0.5 * ease((t - 35560) / 330) + 0.5 * ease((t - 36310) / 330)) * (1 - ease((t - WAKE - 500) / 700))),
  });
}
