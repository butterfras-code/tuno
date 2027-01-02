// What they are doing at one moment. `stage` turns the options into a pose for each of them and a frame around them.
// Everything is worked out from the options alone, so the same moment always gives the same drawing.
import { release, solve } from './body.js';
import { add, blend, clamp, dist, ease, mix } from './ink.js';
import { ICON, PORTRAIT, SOLO, TOGETHER, merge } from './poses.js';
export const durations = Object.freeze({
  idle: 12000, listen: 4000, pitch: 3000, agree: 1600, highFive: 1250, chestBump: 5050, rest: 6000, sleep: 5000, expectant: 3600, skeptical: 3600, concern: 3600, delight: 1600,
  beat: 1000, tap: 420, mischief: 3200, startle: 1500, broadcast: 4000, guard: 3000, throw: 1500, front: 4000, profile: 4000, threeQuarter: 4000,
});
const TAU = Math.PI * 2,
  both = (s, c) => ({ steph: s, carl: c }),
  on = (base, s = {}, c = {}) => both(merge(base.steph, s), merge(base.carl, c)),
  pulse = (t, at, len) => Math.sin(Math.PI * clamp((t - at) / len)),
  out = (x) => 1 - (1 - clamp(x)) ** 2,
  into = (x) => clamp(x) ** 2,
  line = (x) => clamp(x),
  soft = ease;
/** One smooth path through [ms, [x, y]] points. It never swings past a point where the motion stops or turns back. */
function glide(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  const n = keys.length - 1;
  if (t >= keys[n][0]) return keys[n][1];
  let i = 0;
  while (keys[i + 1][0] <= t) i++;
  const slope = (j, k) => (j < 0 || j >= n ? 0 : (keys[j + 1][1][k] - keys[j][1][k]) / (keys[j + 1][0] - keys[j][0])),
    tangent = (j, k) => {
      const a = slope(j - 1, k),
        b = slope(j, k);
      return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
    },
    h = keys[i + 1][0] - keys[i][0],
    u = (t - keys[i][0]) / h;
  return keys[i][1].map((p, k) => {
    const q = keys[i + 1][1][k];
    return p * (1 + 2 * u) * (1 - u) ** 2 + tangent(i, k) * h * u * (1 - u) ** 2 + q * u * u * (3 - 2 * u) - tangent(i + 1, k) * h * u * u * (1 - u);
  });
}
/** Keyframes: [ms, pose, how it arrives]. */
function play(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [b, q, how = soft] = keys[i],
      [a, p] = keys[i - 1];
    if (t < b) return blend(p, q, how((t - a) / (b - a)));
  }
  return keys.at(-1)[1];
}
/** Each frame changes only what it names from the one before. */
function keyed(first, list) {
  let last = first;
  return [[0, first], ...list.map(([ms, s, c, how]) => [ms, (last = on(last, s, c)), how])];
}
// ---- breath, blinks and tails. The two of them never share a rhythm.
function alive(pose, t, span, calm = 1) {
  const k = (n, p = 0) => Math.sin((TAU * n * t) / span + p),
    beats = Math.max(1, Math.round(span / 1900)),
    s = pose.steph,
    c = pose.carl,
    shut = (list) => Math.max(...list.map((at) => pulse(t, at * span, 170))),
    a = shut([0.19, 0.47, 0.83]),
    b = shut([0.31, 0.72]),
    flag = (p, amp, n, ph) => p.tail.map((v, i) => v + amp * (i / 6) ** 1.3 * k(n, ph - i * 0.55)),
    // Nobody blinks in the middle of a fright.
    lids = (f, x) => (f.pupil < 0.8 ? f.lids : f.lids.map((v) => mix(v, 1, x))),
    n1 = Math.max(1, Math.round(span / 2300)),
    n2 = Math.max(1, Math.round(span / 4100));
  return both(
    { ...s, chest: [s.chest[0], s.chest[1] - 1.6 * k(beats)], head: [s.head[0], s.head[1] - 2 * k(beats, -0.4)], tail: flag(s, 7 * calm, n1, 0), face: { ...s.face, lids: lids(s.face, a), ears: [s.face.ears[0] + 11 * pulse(t, span * 0.58, 260) * calm, s.face.ears[1]] } },
    { ...c, chest: [c.chest[0], c.chest[1] - 1.8 * k(n1, 1)], head: [c.head[0], c.head[1] - 1.8 * k(n1, 0.6)], tail: flag(c, 4 * calm, n2, 2), face: { ...c.face, lids: lids(c.face, b), ears: [c.face.ears[0], c.face.ears[1] + 13 * pulse(t, span * 0.4, 240) * calm] } },
  );
}
// ---- places to start from
const LEAN = TOGETHER;
// Upright tails, for when they stand further apart.
const TALL = { steph: [195, 233, 252, 265, 284, 341, 441], carl: [199, 237, 254, 265, 287, 344, 447] };
const APART = on(LEAN,
  { x: 330, chest: [34, -204], head: [58, -334], tilt: 0, near: { hand: [62, -150], bend: 0, curl: 0.7, fan: 0.05 }, far: { hand: [92, -156], bend: 0, curl: 0.7 }, tail: TALL.steph, face: { yaw: 0.8, open: 0.12, smile: 0.8, gaze: [0.3, 0] } },
  { x: 684, tilt: 0, tail: TALL.carl, face: { yaw: 0.8, gaze: [0.5, 0] } });
const UP = { steph: { hip: [0, -104], chest: [28, -246], head: [40, -376], near: { foot: [4, -13], hand: [54, -186] }, far: { foot: [40, -12], hand: [84, -196] } }, carl: { hip: [0, -114], chest: [18, -250], head: [28, -384], near: { foot: [6, -15], hand: [46, -166] }, far: { foot: [52, -14], hand: [72, -170] } } };
const glee = { open: 0.85, smile: 1, lids: [-0.5, -0.5], brows: [1, 1], tilts: [-0.3, -0.3], under: [0.2, 0.2] };
const ACTS = {};
// ---- holding poses
ACTS.expectant = on(LEAN,
  { chest: [58, -206], head: [72, -344], tilt: 3, near: { hand: [92, -178], bend: -30, curl: 0.7 }, far: { hand: [112, -182], bend: -30, curl: 0.7 }, face: { yaw: 0.35, open: 0.1, smile: 0.8, gaze: [0.1, -0.35], lids: [-0.5, -0.5], brows: [0.9, 0.9], tilts: [-0.5, -0.5], ears: [-4, -4], pupil: 1.12 } },
  { head: [30, -358], tilt: 1, face: { yaw: 0.25, gaze: [-0.05, -0.2], lids: [0.12, 0.12], brows: [0.4, 0.5], tilts: [0, 0], smile: -0.1, ears: [-3, -3] } });
ACTS.skeptical = on(LEAN,
  { chest: [56, -204], head: [72, -338], tilt: -7, near: { hand: [70, -152], bend: 0, curl: 0.7 }, far: { hand: [106, -226], bend: -46, curl: 0.65 }, face: { yaw: 0.5, open: 0, smile: -0.2, gaze: [0.25, 0.1], lids: [0.2, 0.05], brows: [-0.3, 1.1], tilts: [0.5, -0.3] } },
  { tilt: -4, near: { hand: [70, -152], bend: 6, curl: 0.8 }, far: { hand: [34, -160], bend: -6, curl: 0.8 }, face: { yaw: 0.3, gaze: [0.9, 0.05], lids: [0.45, 0.36], brows: [-0.2, 1.1], tilts: [0.35, -0.1], smile: -0.6 } });
ACTS.concern = on(LEAN,
  { chest: [56, -198], head: [70, -328], tilt: 5, near: { hand: [92, -190], bend: -26, curl: 0.6 }, far: { hand: [114, -196], bend: -30, curl: 0.6 }, face: { yaw: 0.4, open: 0.06, smile: -0.7, gaze: [0, 0.05], lids: [0, 0], brows: [0.5, 0.5], tilts: [-1.3, -1.3], ears: [16, 16] } },
  { tilt: 6, head: [40, -346], face: { yaw: 0.3, gaze: [0.05, 0.05], lids: [0.16, 0.16], brows: [0.3, 0.3], tilts: [-1.2, -1.2], smile: -0.6, ears: [14, 14] } });
ACTS.delight = on(LEAN,
  { ...UP.steph, x: 352, chest: [38, -248], head: [54, -382], tilt: -3, near: { ...UP.steph.near, hand: [-86, -300], bend: 10, curl: 0.05, fan: 0.24, elbow: 1 }, far: { ...UP.steph.far, hand: [150, -318], bend: -24, curl: 0.05, fan: 0.24, elbow: 1 }, face: { ...glee, yaw: 0.45, gaze: [0.1, 0], ears: [-5, -5] } },
  { x: 682, tail: TALL.carl, near: { hand: [54, -196], bend: -34, curl: 0.2, fan: 0.16 }, far: { hand: [96, -204], bend: -34, curl: 0.2, fan: 0.16, elbow: 1 }, head: [26, -360], face: { yaw: 0.4, gaze: [0.2, 0], lids: [-0.45, -0.45], brows: [1.2, 1.2], tilts: [-0.4, -0.4], open: 0.5, smile: 0.7, ears: [-6, -6] } });
ACTS.mischief = on(LEAN,
  { chest: [66, -188], head: [88, -314], tilt: 9, near: { hand: [94, -193], bend: -30, curl: 0.36 }, far: { hand: [109, -146], bend: 22, curl: 0.66 }, face: { yaw: 0.7, open: 0.16, smile: 1, gaze: [0.75, 0], lids: [0.34, 0.34], under: [0.35, 0.35], brows: [-0.3, 0.5], tilts: [0.9, 0.5] } },
  { tilt: 8, head: [46, -338], face: { yaw: 0.6, gaze: [0.8, 0.1], lids: [0.42, 0.42], under: [0.3, 0.3], brows: [0, 0.6], tilts: [0.8, 0.5], smile: 0.6 } });
ACTS.guard = on(APART,
  { ...UP.steph, chest: [50, -238], head: [84, -362], tilt: 6, near: { ...UP.steph.near, hand: [4, -152], bend: 24, elbow: -1 }, far: { ...UP.steph.far, hand: [168, -246], bend: 6, curl: 0.5 }, tail: [195, 232, 253, 268, 285, 338, 433], puff: 1.12, face: { yaw: 0.9, open: 0.55, smile: -0.5, gaze: [0.4, 0.2], lids: [0.18, 0.18], brows: [-0.7, -0.7], tilts: [1.2, 1.2], ears: [8, 8] } },
  { near: { hand: [70, -152], bend: 6, curl: 0.8 }, far: { hand: [34, -160], bend: -6, curl: 0.8 }, puff: 1.08, face: { yaw: 0.7, gaze: [-0.4, 0.1], lids: [0.4, 0.4], brows: [-0.4, 0.1], tilts: [0.7, 0.4], smile: -0.7 } });
const SEAT = on(APART,
  { x: 322, chest: [30, -206], head: [52, -340], near: { hand: [54, -170], bend: -20 }, far: { hand: [112, -178], bend: -20 }, face: { yaw: 0.62, open: 0.05, smile: 0.7, gaze: [0.1, 0] } },
  { x: 684, head: [32, -352], face: { yaw: 0.55, gaze: [0.2, 0], smile: -0.3 } });
ACTS.broadcast = SEAT;
// Splayed feet, square shoulders and the tail rising from behind: the drummer and the foreman start here.
ACTS.front = on(APART,
  { x: 320, square: 1, hip: [0, -66], chest: [0, -206], head: [0, -338], bow: 2, near: { hand: [-36, -103], bend: 35, curl: 0.5, foot: [-34, -13], sole: 180, point: .83, knee: 1, elbow: 1 }, far: { hand: [22, -145], bend: -41, curl: 0.5, foot: [34, -13], sole: 0, point: .83, knee: -1, elbow: -1 }, tail: [192, 224, 244, 264, 277, 332, 446], face: { yaw: 0, gaze: [0, 0], open: 0.1 } },
  { x: 690, square: 1, hip: [0, -86], chest: [0, -218], head: [0, -352], bow: 2, near: { hand: [-33, -121], bend: 36, curl: 0.5, foot: [-40, -15], sole: 180, point: .83, knee: 1, elbow: 1 }, far: { hand: [37, -110], bend: -32, curl: 0.5, foot: [40, -15], sole: 0, point: .83, knee: -1, elbow: -1 }, tail: [200, 228, 250, 266, 281, 336, 446], face: { yaw: 0, gaze: [0, 0] } });
ACTS.threeQuarter = on(APART, { face: { yaw: 1, gaze: [0, 0] } }, { face: { yaw: 1, gaze: [0, 0] } });
ACTS.profile = on(APART, { x: 300, square: 0, head: [58, -334], face: { yaw: 2, gaze: [0, 0] } }, { x: 704, square: 0, head: [18, -350], face: { yaw: 2, gaze: [0, 0] } });
// Steph folds over her knees first. Carl shifts his hips over his heels before his eyes close.
const DOZE = on(LEAN,
  { hip: [6, -62], chest: [67, -162], head: [85, -256], tilt: 16, bow: 34, near: { hand: [88, -115], bend: 40, curl: 0.68 }, far: { hand: [113, -121], bend: 22, curl: 0.7 }, tail: [191, 221, 241, 256, 286, 348, 450], face: { yaw: 0.62, open: 0, smile: 0.5, gaze: [0, 0.3], lids: [1, 1], brows: [0.1, 0.1], tilts: [-0.3, -0.3], ears: [15, -14] } },
  { hip: [16, -76], chest: [32, -206], tilt: -2, head: [34, -340], face: { yaw: 0.32, gaze: [0.8, 0.5], lids: [0.46, 0.46], smile: 0.04 } });
ACTS.sleep = on(DOZE, {}, {
  hip: [24, -64], chest: [46, -182], head: [52, -292], tilt: 9, bow: 26,
  near: { hand: [68, -122], bend: 52 }, far: { hand: [98, -137], bend: 28 },
  tail: [195, 220, 246, 260, 282, 343, 448],
  face: { yaw: 0.34, lids: [1, 1], gaze: [0, 0.3], smile: 0.26, brows: [0, 0], tilts: [-0.2, -0.2], ears: [14, 12] },
});
// How a broadcast feels. The dogs, the circumstances or the score are always the cause, never the student.
const MOODS = {
  protest: (w, hop) => on(SEAT,
    { chest: [46, -208], head: [68, -340], tilt: 5, near: { hand: [58, -158] }, far: { hand: [168, -226 - 38 * hop], bend: -24, curl: 1, fan: 0 }, puff: 1.12, face: { yaw: 0.45, smile: -0.5, gaze: [0, 0], lids: [0.08, 0.08], brows: [-0.6, -0.6], tilts: [1.2, 1.2], ears: [14, 14] } },
    { tilt: 4, near: { hand: [44, -176] }, far: { hand: [158, -222 - 36 * hop], bend: -14, curl: 1, fan: 0 }, puff: 1.08, face: { yaw: 0.35, smile: -0.7, gaze: [0, 0], lids: [0.2, 0.2], brows: [-0.6, -0.6], tilts: [1.2, 1.2], ears: [14, 14] } }),
  cheer: (w, hop) => on(SEAT,
    { chest: [36, -214 - 4 * hop], head: [48, -350 - 5 * hop], tilt: -3 + 3 * w, near: { hand: [-60, -276 - 12 * hop], bend: 8, curl: 0.05, fan: 0.24 }, far: { hand: [146, -290 - 14 * hop], bend: -24, curl: 0.05, fan: 0.24 }, face: { ...glee, yaw: 0.45, gaze: [0.1, 0], ears: [-5, -5] } },
    { head: [26, -360 - 3 * hop], near: { hand: [46, -190 - 8 * hop], bend: 0, curl: 0.4 }, far: { hand: [140, -262 - 16 * hop], bend: -20, curl: 0.9 }, face: { yaw: 0.35, gaze: [0.2, 0], lids: [-0.2, -0.2], brows: [1, 1], tilts: [-0.2, -0.2], smile: 1, ears: [-6, -6] } }),
  dry: (w) => on(SEAT,
    { tilt: -5, near: { hand: [60, -158] }, far: { hand: [106, -168], bend: 10 }, face: { yaw: 0.75, gaze: [0.8, 0], lids: [0.2, 0.1], brows: [-0.1, 1.1], smile: 0.3 } },
    { tilt: -2 + w, face: { yaw: 0.15, gaze: [-0.05, 0.05], lids: [0.52, 0.52], brows: [0, 0.6 + 0.2 * w], tilts: [0.1, 0], smile: -0.15 } }),
  // The rest are the poses above, seated. The desk hides a paw that hangs low.
  asleep: () => seated(ACTS.sleep),
  startled: () => seated(play(360, STARTLE)),
  skeptical: () => seated(ACTS.skeptical),
  sly: () => seated(ACTS.mischief),
  hopeful: () => on(seated(ACTS.expectant), {}, { face: { lids: [-0.1, -0.1], brows: [0.9, 1], tilts: [-0.5, -0.5], smile: 0.4 } }),
  // The yard is far below, over the front edge of the desk.
  down: (w) => on(SEAT,
    { chest: [58, -190], head: [82, -304], tilt: 17 + w, face: { yaw: 0.45, gaze: [0.2, 1], lids: [0.3, 0.3], brows: [0.8, 0.9], smile: 0.3, ears: [8, 8] } },
    { chest: [34, -204], head: [44, -320], tilt: 15 - w, face: { yaw: 0.4, gaze: [0.2, 1], lids: [0.36, 0.36], brows: [0.5, 0.9], smile: -0.05, ears: [8, 8] } }),
};
const seated = (p) => on(p, { x: SEAT.steph.x }, { x: SEAT.carl.x });
// ---- moving parts
// Two quick flicks. He checks that nobody is looking, then copies her a little too well.
const FLICK = {
  steph: [210, 236, 244, 255, 275, 292, 400],
  carl: [213, 240, 249, 254, 270, 292, 408],
};
const IDLE = keyed(LEAN, [
  [1000, {}, {}],
  [1420, { tilt: -6, face: { yaw: 0.04, gaze: [-0.94, -0.34], open: 0.1, brows: [1, 0.6] } }, {}],
  [1700, { tail: FLICK.steph, head: [49, -345], face: { open: 0.46 } }, { face: { gaze: [0.93, -0.26] } }],
  [2000, { tail: LEAN.steph.tail, head: [53, -335] }, { tilt: 3, face: { brows: [0.1, 1.1] } }],
  [2290, { tail: FLICK.steph, head: [49, -344] }, {}],
  [2850, { tail: LEAN.steph.tail, head: [63, -336], tilt: 5, face: { yaw: 0.8, gaze: [0.91, -0.06], brows: [0.65, 1], open: 0.34 } },
    { tilt: 5, face: { yaw: 0.68, gaze: [0.87, 0.04] } }],
  [3700, {}, {}],
  [4080, {}, { tilt: -3, face: { yaw: 0.05, gaze: [-0.94, -0.22], ears: [9, -5], lids: [0.13, 0.13], smile: 0.05 } }],
  [4900, { tilt: 8, face: { gaze: [0.94, -0.29], open: 0.12 } }, {}],
  [5300, {}, { tail: FLICK.carl, head: [21, -356] }],
  [5740, {}, { tail: LEAN.carl.tail, head: [27, -348] }],
  [6100, { head: [72, -344], face: { lids: [-0.24, -0.24], brows: [1, 1], open: 0.65 } },
    { tail: FLICK.carl, head: [22, -360], tilt: -6, face: { brows: [1, 1], open: 0.24, smile: 0.75 } }],
  [6790, { tilt: 2, face: { gaze: [0.88, -0.05] } },
    { tail: LEAN.carl.tail, head: [30, -351], tilt: 1, face: { yaw: 0.7, gaze: [0.91, 0.06], open: 0.06, smile: 0.54, ears: [0, 0] } }],
  [7330, {}, {}],
  [7610, { head: [64, -327], tilt: 5, face: { ...glee, lids: [1, 1] } }, { tilt: 4, face: { smile: 0.85, open: 0.27 } }],
  [8070, { head: [58, -343], tilt: -2, face: { lids: [0, 0], open: 0.5 } },
    { head: [35, -344], tilt: 6, face: { lids: [0.65, 0.65], smile: 0.92, open: 0.39 } }],
  [8610, { tilt: 3 }, { head: [26, -354], tilt: 2, face: { lids: [0.14, 0.14], smile: 0.7, open: 0.08 } }],
  [9300, {}, {}],
]).concat([[10700, LEAN]]);
const looped = {
  idle: (t) => play(t, IDLE),
  listen: (t) => {
    const lean = on(LEAN,
      { chest: [62, -197], head: [74, -331], tilt: 9, near: { hand: [76, -152] }, far: { hand: [115, -167] }, face: { yaw: 0.35, open: 0, smile: 0.5, gaze: [-0.1, -0.1], lids: [-0.2, -0.2], brows: [0.8, 0.8], ears: [-10, -12] } },
      { face: { gaze: [-0.75, -0.15], lids: [0.46, 0.46], ears: [0, 0] } });
    return play(t, [[0, LEAN], [500, lean], [1300, lean], [1900, on(lean, {}, { tilt: 5, face: { ears: [0, 24] } })], [2700, on(lean, {}, { tilt: 6, face: { ears: [-4, 24], gaze: [0.1, 0], lids: [0.28, 0.28] } })], [3400, lean], [4000, LEAN]]);
  },
  broadcast: (t, o) => {
    // Speech is four uneven syllables to a second, so it never chatters. A host that knows the words moves the mouth itself.
    const own = o.mouth !== undefined,
      say = (n) => own ? clamp(o.mouth) : clamp(0.42 + 0.34 * Math.sin((TAU * 13 * t) / 4000 + n) + 0.24 * Math.sin((TAU * 21 * t) / 4000 + n * 2)) * 0.8 * (1 - 0.9 * pulse(t, 1700, 260)),
      s = o.speaker === 'steph' || o.speaker === 'both',
      c = o.speaker === 'carl' || o.speaker === 'both',
      w = Math.sin((TAU * 2 * t) / 4000),
      hop = Math.sin((TAU * 8 * t) / 4000) ** 2,
      // One mood for both, or one for each.
      acted = (who) => MOODS[typeof o.mood === 'string' ? o.mood : o.mood?.[who]]?.(w, hop)[who],
      steph = acted('steph'),
      carl = acted('carl');
    // A fright holds the mouth open. Anyone else closes it to listen.
    const mouth = (p, open) => Math.max(open, p.face.pupil < 1 ? p.face.open * 0.7 : 0);
    return both(
      steph
        ? merge(steph, { face: { open: mouth(steph, s ? Math.max(own ? 0.05 : 0.12, say(0)) : 0.05) } })
        : merge(SEAT.steph, s ? { chest: [38, -206], head: [62, -338], tilt: 3 + 3 * w, near: { hand: [62, -168 - 8 * w] }, far: { hand: [120 + 10 * w, -204 - 14 * w], curl: 0.3, fan: 0.16, bend: -34 }, face: { open: say(0), smile: 0.8, brows: [0.8 + 0.3 * w, 0.9] } } : c ? { tilt: 5, face: { yaw: 0.95, gaze: [0.7, 0], brows: [0.7, 0.8] } } : {}),
      carl
        ? merge(carl, { face: { open: mouth(carl, c ? say(2) * 0.85 : 0) } })
        : merge(SEAT.carl, c ? { tilt: 1 - 2 * w, far: { hand: [84, -158 - 6 * w], curl: 0.4, bend: -20 }, face: { open: say(2) * 0.8, brows: [0, 0.6 + 0.3 * w], gaze: [0.1, 0], lids: [0.32, 0.32] } } : s ? { face: { gaze: [0.85, 0], ears: [0, 6 * w] } } : {}),
    );
  },
  guard: (t) => {
    // Squirrels scold with the tail. It flicks from the root and the tip arrives late.
    const p = ACTS.guard,
      flick = (i, n) => 15 * (i / 6) * Math.sin((TAU * n * t) / 3000 - i * 0.7);
    return on(p, { tail: p.steph.tail.map((v, i) => v + flick(i, 5)), far: { hand: [168 + 7 * Math.sin((TAU * 5 * t) / 3000), -246] }, face: { open: 0.35 + 0.3 * Math.sin((TAU * 7 * t) / 3000) ** 2 } }, { tail: p.carl.tail.map((v, i) => v + flick(i, 2) * 0.6) });
  },
};
const REST = [
  [0, LEAN],
  [1300, on(LEAN, { face: { lids: [0.45, 0.45], open: 0.05, smile: 0.4, ears: [6, 6] }, head: [80, -316], tilt: 9 })],
  [2000, on(LEAN, { face: { lids: [0.2, 0.2], open: 0.02, smile: 0.4, ears: [4, 4] }, head: [71, -334], tilt: 5 })],
  [3600, on(DOZE, {}, { face: { lids: [0.2, 0.2], brows: [0.4, 0.8], gaze: [0.9, 0.35] } })],
  [4600, on(DOZE, {}, { head: [30, -348], face: { gaze: [-0.2, -0.7], lids: [0.5, 0.5] } })],
  [5000, DOZE],
  [6000, ACTS.sleep],
];
// Both stretch up from a half crouch. Heads stay back over their own feet, so the palms meet in open air.
const FACE_S = { yaw: 0.95, gaze: [0.7, 0] },
  FACE_C = { yaw: 0.9, gaze: [0.7, 0] };
const FIVE = keyed(LEAN, [
  [150, { head: [60, -342], tilt: -1, near: { hand: [92, -164], bend: 10, curl: 0.5 }, face: { ...FACE_S, open: 0.2 } }, { face: { ...FACE_C, lids: [0.1, 0.1], brows: [0.7, 0.9], smile: 0.3 } }],
  [330, { x: 356, hip: [0, -64], chest: [16, -190], head: [16, -322], tilt: -6, tail: TALL.steph, near: { hand: [36, -138] }, far: { hand: [92, -118], bend: 0, curl: 0.25, fan: 0.12 }, face: { ...glee, open: 0.3 } }, { x: 690, hip: [0, -86], chest: [6, -208], head: [4, -340], tilt: -4, tail: TALL.carl, near: { hand: [40, -140], bend: 20 }, far: { hand: [98, -126], bend: 0, curl: 0.25, fan: 0.12 }, face: { lids: [-0.1, -0.1], brows: [0.8, 0.8], tilts: [0, 0], smile: 0.6 } }],
  [500, { hip: [0, -126], chest: [42, -270], head: [8, -394], tilt: -9, bow: 6, near: { hand: [22, -206], foot: [4, -14] }, far: { hand: [144, -358], bend: -30, curl: 0.02, fan: 0.2, foot: [40, -13] }, face: { yaw: 0.75, open: 0.8 } }, { hip: [0, -136], chest: [34, -276], head: [2, -404], tilt: -8, bow: 6, near: { hand: [28, -196], bend: 20 }, far: { hand: [157, -336], bend: -30, curl: 0.02, fan: 0.2 }, face: { yaw: 0.7, open: 0.6, smile: 1, lids: [-0.3, -0.3] } }, into],
  [620, { chest: [44, -268], head: [6, -392], tilt: -11 }, { chest: [36, -274], head: [0, -402], tilt: -10 }, line],
  // Each paw goes home on its own side.
  [760, { hip: [0, -96], chest: [26, -238], head: [30, -370], tilt: -4, bow: 16, far: { hand: [104, -286], bend: -24, curl: 0.1 } }, { hip: [0, -108], chest: [14, -244], head: [14, -378], tilt: -4, bow: 14, far: { hand: [106, -284], bend: -24, curl: 0.1 } }, out],
  [920, { hip: [0, -62], chest: [32, -206], head: [46, -340], tilt: 0, bow: 20, near: { hand: [60, -156], bend: 10 }, far: { hand: [92, -186], bend: -10, curl: 0.5 } }, { hip: [0, -84], chest: [16, -218], head: [26, -352], tilt: 0, bow: 18, near: { hand: [46, -166], bend: 50, curl: 0.5 }, far: { hand: [104, -184], bend: 40, curl: 0.5 }, face: { open: 0.2, smile: 0.7 } }],
]).concat([[1190, LEAN]]);
const FIVE_HANDS = {
  steph: [[0, LEAN.steph.far.hand], [150, [139, -128]], [330, [96, -122]], [400, [118, -196]], [450, [130, -280]], [500, [156, -341]], [620, [156, -339]], [690, [127, -304]], [760, [124, -240]], [860, [108, -194]], [960, [102, -170]], [1190, LEAN.steph.far.hand]],
  carl: [[0, [94, -156]], [150, [104, -142]], [330, [98, -130]], [400, [120, -202]], [450, [132, -284]], [500, [157, -336]], [620, [157, -334]], [690, [129, -306]], [760, [126, -244]], [860, [110, -200]], [960, [102, -176]], [1190, [94, -156]]],
};
/** Feet leave the ground whenever they change places. */
const hop = (t, a, b, high) => -high * Math.sin(Math.PI * clamp((t - a) / (b - a)));
function highFive(t) {
  const p = play(t, FIVE),
    up = (h) => hop(t, 150, 330, h) + hop(t, 920, 1190, h);
  return on(p, { y: up(12), far: { hand: glide(t, FIVE_HANDS.steph) } }, { y: up(9), far: { hand: glide(t, FIVE_HANDS.carl) } });
}
export const FIVE_AT = { from: 500, to: 620 };
// ---- the chest bump
// The ribs lead. The spine arches, the head goes back, and hips and hind legs trail well behind the chest, so all they share is
// the one place they meet. Elbows always fold behind.
const BUMP = keyed(LEAN, [
  // They look at each other, and both have the same idea.
  [240, { chest: [40, -206], head: [52, -340], tilt: 0, near: { hand: [66, -152], bend: 20, curl: 0.6 }, far: { hand: [100, -166], bend: 10 }, face: { ...FACE_S, open: 0.3, brows: [1, 1] } }, { face: { ...FACE_C, lids: [0, 0], brows: [0.9, 0.9], tilts: [0, 0], smile: 0.4 } }],
  [500, { x: 292, tail: TALL.steph, near: { hand: [40, -160] }, far: { hand: [134, -196], bend: 0, curl: 0.3 }, face: { open: 0.7, smile: 1 } }, { x: 712, tail: TALL.carl, near: { hand: [24, -168], bend: 20 }, far: { hand: [134, -206], bend: 0, curl: 0.3 }, face: { smile: 0.9, open: 0.25, under: [0.25, 0.25] } }],
  // Down, arms back.
  [800, { hip: [-12, -62], chest: [44, -154], head: [60, -268], tilt: 4, bow: 34, near: { hand: [-66, -122], bend: 0, curl: 0.5 }, far: { hand: [-20, -112], curl: 0.5 }, tail: [196, 236, 254, 275, 288, 350, 438], face: { yaw: 0.95, open: 0.15, lids: [0, 0], tilts: [0.3, 0.3], brows: [0.2, 0.2] } },
    { hip: [-12, -86], chest: [36, -178], head: [46, -294], tilt: 4, bow: 34, near: { hand: [-74, -134], bend: 0, curl: 0.5 }, far: { hand: [-20, -122], curl: 0.5 }, tail: [205, 243, 257, 271, 286, 347, 440], face: { yaw: 0.95, open: 0, lids: [0.1, 0.1], tilts: [0.4, 0.4], brows: [0, 0] } }],
  [890, { hip: [-12, -60], chest: [46, -150], head: [62, -262] }, { chest: [38, -174], head: [48, -289] }, line],
  // Hips, knees and ankles open in turn while the toes stay down, and the arms throw upward.
  [1040, { x: 356, hip: [10, -222], chest: [58, -350], head: [24, -474], tilt: -10, bow: -6, near: { hand: [-40, -262], bend: 0, foot: [-13.3, -82.3], sole: 64, curl: 0.2 }, far: { hand: [20, -240], foot: [22.7, -81.3], sole: 64 }, tail: [181, 211, 239, 261, 274, 325, 413], face: { ...glee, yaw: 0.75, gaze: [0.5, -0.2], open: 0.5 } },
    { x: 640, hip: [8, -235], chest: [48, -363], head: [16, -490], tilt: -10, bow: -6, near: { hand: [-46, -268], bend: 0, foot: [-10.8, -91.5], sole: 64, curl: 0.2 }, far: { hand: [16, -246], foot: [31.2, -90.5], sole: 64 }, tail: [182, 220, 247, 264, 273, 322, 409], face: { yaw: 0.7, gaze: [0.5, -0.2], open: 0.5, smile: 1, lids: [-0.3, -0.3], brows: [1, 1], tilts: [0, 0], under: [0, 0] } }, into],
  [1320, { x: 412, hip: [-20, -138], chest: [58, -254], head: [-8, -376], tilt: -23, bow: -20, near: { hand: [-86, -258], bend: -10, curl: 0.05, fan: 0.24, foot: [-96, -62], sole: 112 }, far: { hand: [-40, -250], bend: -10, curl: 0.05, fan: 0.24, foot: [-64, -48], sole: 104 }, tail: [167, 188, 221, 248, 263, 302, 384], face: { yaw: 0.55, gaze: [0.35, -0.2], open: 0.95 } },
    { x: 631, hip: [-22, -146], chest: [46, -264], head: [-18, -388], tilt: -21, bow: -10, near: { hand: [-98, -264], bend: -10, curl: 0.05, fan: 0.24, foot: [-100, -70], sole: 112 }, far: { hand: [-48, -256], bend: -10, curl: 0.05, fan: 0.24, foot: [-62, -54], sole: 104 }, tail: [175, 214, 244, 262, 274, 312, 398], face: { yaw: 0.5, gaze: [0.35, -0.2], open: 0.85 } }, out],
  // Contact. The ribs give a little and the hips swing on underneath.
  [1400, { x: 415, hip: [-6, -138], chest: [54, -252], head: [-18, -370], tilt: -27, near: { foot: [-70, -48], sole: 98 }, far: { foot: [-34, -38], sole: 90 }, tail: [168, 180, 214, 240, 253, 296, 372] }, { x: 628, hip: [-8, -146], chest: [42, -262], head: [-28, -382], tilt: -25, near: { foot: [-72, -56], sole: 98 }, far: { foot: [-30, -44], sole: 90 }, tail: [175, 205, 243, 259, 269, 307, 395] }, out],
  // Off each other, legs reaching for their own patch of ground.
  [1570, { x: 366, hip: [6, -130], chest: [14, -266], head: [4, -396], tilt: -9, bow: 8, near: { hand: [-104, -262], foot: [4, -30], sole: 16 }, far: { hand: [-52, -262], foot: [42, -28], sole: 14 }, tail: [186, 212, 236, 252, 272, 313, 412], face: { yaw: 0.7, gaze: [0.6, 0], open: 0.85 } }, { x: 680, hip: [4, -140], chest: [4, -274], head: [-6, -402], tilt: -8, bow: 8, near: { hand: [-114, -268], foot: [6, -34], sole: 16 }, far: { hand: [-60, -270], foot: [50, -32], sole: 14 }, tail: [189, 222, 244, 260, 271, 316, 417], face: { yaw: 0.7, gaze: [0.6, 0], open: 0.7 } }, line],
  // Carl is heavier, so he is down first and deeper.
  [1740, { x: 334, hip: [2, -118], chest: [26, -250], head: [26, -380], tilt: -2, near: { hand: [-86, -208], foot: [8, -16], sole: 2, curl: 0.2 }, far: { hand: [-32, -204], foot: [44, -15], sole: 2, curl: 0.2 }, tail: [196, 229, 249, 263, 275, 328, 430] }, { x: 694, hip: [-2, -106], chest: [22, -236], head: [20, -364], tilt: 0, near: { hand: [-98, -200], foot: [14, -16], sole: 0, curl: 0.2 }, far: { hand: [-42, -196], foot: [56, -15], sole: 0, curl: 0.2 }, tail: [196, 233, 251, 269, 281, 334, 432] }, into],
  [1890, { hip: [-8, -62], chest: [38, -168], head: [54, -290], tilt: 5, bow: 30, near: { hand: [-68, -132], foot: [8, -14], sole: 0 }, far: { hand: [-22, -126], foot: [44, -13], sole: 0 }, tail: [193, 229, 247, 265, 287, 348, 430], face: { open: 0.7 } }, { hip: [-6, -85], chest: [26, -186], head: [36, -308], tilt: 5, bow: 32, near: { hand: [-78, -142] }, far: { hand: [-26, -136] }, tail: [195, 237, 255, 267, 285, 339, 442], face: { open: 0.4, under: [0.3, 0.3] } }, out],
  [2040, { hip: [0, -64], chest: [32, -204], head: [46, -336], tilt: 0, bow: 20, near: { hand: [-32, -118] }, far: { hand: [126, -166] } }, { hip: [0, -86], chest: [16, -218], head: [28, -350], tilt: 0, bow: 18, near: { hand: [-46, -126] }, far: { hand: [130, -178] } }],
  [2230, { hip: [0, -62], chest: [36, -210], head: [52, -344], near: { hand: [66, -160], bend: 24, curl: 0.6, fan: 0.06 }, far: { hand: [100, -170], bend: 10, curl: 0.6, fan: 0.06 }, tail: TALL.steph, face: { open: 0.6 } }, { hip: [0, -86], chest: [16, -222], head: [28, -356], near: { hand: [46, -166], bend: 58, curl: 0.5, fan: 0.06 }, far: { hand: [108, -176], bend: 62, curl: 0.5, fan: 0.06 }, tail: TALL.carl, face: { open: 0.08, smile: 0.7, yaw: 0.9, gaze: [0.6, 0], under: [0, 0] } }],
  // He remembers himself: chest smoothed, eyes elsewhere. She is not fooled.
  [2440, { tilt: 4, face: { yaw: 0.9, gaze: [0.85, 0], open: 0.3 } }, { tilt: -4, near: { hand: [46, -196], bend: 10 }, face: { yaw: 0.2, gaze: [-0.7, -0.35], lids: [0.5, 0.5], brows: [0.5, 0.8], tilts: [0, 0], smile: -0.1, open: 0 } }],
  [2600, { head: [56, -340] }, { near: { hand: [46, -172], bend: 40 } }],
  // He tries to look serious. His tail gives him away. They share the laugh, then turn out.
  [2950, { tilt: 8, face: { brows: [0.3, 1.2] } }, { tail: FLICK.carl, face: { gaze: [0.86, 0], smile: 0.2 } }],
  [3250, { face: { open: 0.66 } }, { tail: TALL.carl, tilt: 3, face: { yaw: 0.75, lids: [0, 0], brows: [0.85, 0.85], smile: 0.89, open: 0.4 } }],
  [3510, { head: [55, -326], tilt: 4, face: { ...glee, lids: [1, 1] } }, { head: [30, -362], tilt: 0, face: { ...glee } }],
  [3720, { head: [48, -348], tilt: -3, tail: FLICK.steph, face: { lids: [0, 0] } }, { head: [35, -341], tilt: 5, face: { lids: [1, 1] } }],
  [4040, { head: [59, -340], tilt: 3, tail: TALL.steph, face: { open: 0.56 } },
    { head: [31, -358], tilt: 2, face: { lids: [0, 0], open: 0.56 } }],
  [4550, { head: [54, -344], tilt: 1, face: { yaw: 0.3, gaze: [0.03, 0], open: 0.7 } },
    { head: [27, -356], tilt: 0, face: { yaw: 0.2, gaze: [0.12, 0], lids: [0.12, 0.12], brows: [0.4, 0.88], open: 0.25 } }],
  [5050, { head: [54, -339], tilt: 4, face: { open: 0.46 } }, { head: [26, -352], tilt: 2, face: { open: 0.09, smile: 0.87 } }],
]);
// Paths for the four wrists. Each one passes low, in front of the ribs, on its way behind the body and on its way back.
const BUMP_HANDS = {
  steph: {
    near: [[0, LEAN.steph.near.hand], [240, [84, -138]], [400, [50, -124]], [500, [34, -112]], [620, [8, -84]], [710, [-32, -84]], [800, [-66, -122]], [890, [-66, -118]], [1040, [-46, -334]], [1320, [-86, -258]], [1400, [-86, -256]], [1570, [-104, -262]], [1740, [-86, -208]], [1890, [-68, -132]], [1980, [-40, -100]], [2070, [16, -96]], [2160, [56, -128]], [2260, [66, -160]]],
    far: [[0, LEAN.steph.far.hand], [240, [98, -138]], [400, [104, -150]], [500, [112, -128]], [620, [98, -88]], [710, [40, -72]], [800, [-14, -104]], [890, [-16, -100]], [1040, [8, -322]], [1320, [-40, -250]], [1400, [-40, -248]], [1570, [-52, -262]], [1740, [-32, -204]], [1890, [-18, -126]], [1980, [30, -92]], [2070, [96, -96]], [2160, [116, -130]], [2260, [102, -168]]],
  },
  carl: {
    near: [[0, [46, -168]], [240, [46, -160]], [400, [40, -146]], [500, [30, -130]], [620, [2, -98]], [710, [-44, -100]], [800, [-74, -134]], [890, [-74, -130]], [1040, [-60, -350]], [1320, [-98, -264]], [1400, [-98, -262]], [1570, [-114, -268]], [1740, [-98, -200]], [1890, [-78, -142]], [1980, [-46, -108]], [2070, [6, -102]], [2160, [38, -134]], [2260, [46, -166]], [2440, [46, -196]], [2600, [46, -172]]],
    far: [[0, [94, -156]], [240, [92, -154]], [400, [104, -160]], [500, [114, -140]], [620, [102, -98]], [710, [42, -80]], [800, [-14, -118]], [890, [-16, -114]], [1040, [0, -338]], [1320, [-48, -256]], [1400, [-48, -254]], [1570, [-60, -270]], [1740, [-42, -196]], [1890, [-22, -136]], [1980, [30, -98]], [2070, [100, -104]], [2160, [126, -142]], [2260, [108, -176]]],
  },
};
// The toes that push off stay exactly where they are until they leave: [near, far], from the hips at the crouch.
const PUSH = { from: 890, to: 1040, sole: 64, steph: { x: 292, toe: [[84, -14], [120, -13]], foot: 76 }, carl: { x: 712, toe: [[98, -16], [140, -15]], foot: 84 } };
function chestBump(t) {
  const p = play(t, BUMP),
    // One leap each, under one gravity. Carl is heavier, so his is lower and he is down first.
    leap = (h, half) => (t > PUSH.to ? -h * Math.max(0, 1 - ((t - PUSH.to - half) / half) ** 2) : 0),
    put = (who, h, half, step) => {
      const s = p[who],
        way = who === 'carl' ? -1 : 1,
        P = PUSH[who],
        hands = BUMP_HANDS[who],
        feet = (i) => {
          const a = PUSH.sole * into((t - PUSH.from) / (PUSH.to - PUSH.from)),
            [tx, ty] = P.toe[i];
          return t >= PUSH.from && t <= PUSH.to ? { sole: a, foot: [(P.x - s.x) * way + tx - P.foot * Math.cos((a * Math.PI) / 180), ty - P.foot * Math.sin((a * Math.PI) / 180)] } : {};
        };
      return { y: leap(h, half) + hop(t, 240, 500, step), near: { hand: glide(t, hands.near), ...feet(0) }, far: { hand: glide(t, hands.far), ...feet(1) } };
    };
  return on(p, put('steph', 112, 360, 24), put('carl', 100, 340, 14));
}
const AGREE = [[0, LEAN], [350, on(LEAN, { head: [66, -342], tilt: 2, face: { ...FACE_S, open: 0.25, brows: [1, 1] } }, { face: { ...FACE_C, lids: [0.12, 0.12], brows: [0.5, 0.8], tilts: [0, 0], smile: 0.4 } })]];
AGREE.push([600, on(AGREE[1][1], { head: [72, -324], tilt: 7 }, { head: [30, -338], tilt: 6 })], [850, AGREE[1][1]], [1080, on(AGREE[1][1], { head: [71, -327], tilt: 6 }, { head: [29, -341], tilt: 5 })], [1600, on(AGREE[1][1], { face: { smile: 1, open: 0.4 } }, { face: { smile: 0.6, under: [0.2, 0.2] } })]);
const STARTLE = keyed(LEAN, [
  [110, { x: 350, y: -34, hip: [0, -84], chest: [24, -224], head: [18, -352], tilt: -7, near: { hand: [30, -212], bend: -40, curl: 0.05, fan: 0.24, foot: [18, -8], sole: 24 }, far: { hand: [84, -226], bend: -40, curl: 0.05, fan: 0.24, foot: [60, -6], sole: 24 }, puff: 1.3, tail: [200, 239, 256, 259, 275, 326, 421], face: { yaw: 0.3, open: 0.6, smile: -0.4, lids: [-1, -1], brows: [1.5, 1.5], tilts: [-0.6, -0.6], pupil: 0.62, gaze: [0, 0], ears: [10, 10] } },
    { x: 688, y: -20, hip: [0, -98], chest: [8, -232], head: [4, -364], tilt: -5, near: { hand: [26, -198], bend: -30, curl: 0.1, fan: 0.2 }, far: { hand: [80, -204], bend: -30, curl: 0.1, fan: 0.2 }, puff: 1.24, tail: [199, 235, 251, 267, 280, 336, 420], face: { yaw: 0.25, open: 0.4, smile: -0.5, lids: [-0.8, -0.8], brows: [1.5, 1.5], tilts: [-0.4, -0.4], pupil: 0.62, gaze: [0, 0], ears: [10, 10] } }, out],
  [240, { y: 0, hip: [0, -62], chest: [26, -192], head: [30, -318], near: { foot: [8, -14], sole: 0 }, far: { foot: [44, -13], sole: 0 } }, { y: 0, hip: [0, -84], chest: [10, -206], head: [10, -334] }, into],
  [360, { hip: [0, -62], chest: [22, -204], head: [24, -334] }, { hip: [0, -84], chest: [10, -218], head: [10, -350] }],
  [1000, { puff: 1.2 }, { puff: 1.14 }],
  // Neither will mention it.
  [1500, { puff: 1.06, near: { hand: [70, -152], bend: 0, curl: 0.6, fan: 0.05 }, far: { hand: [98, -160], bend: 0, curl: 0.6, fan: 0.05 }, face: { yaw: 0.8, gaze: [0.8, 0], pupil: 1, lids: [0, 0], brows: [0.6, 0.6], open: 0, ears: [0, 0] } }, { puff: 1, near: { hand: [46, -168], bend: 58, curl: 0.5 }, far: { hand: [108, -178], bend: 62, curl: 0.5, elbow: 1 }, face: { yaw: 0.6, gaze: [0.8, 0], pupil: 1, lids: [0.4, 0.4], brows: [0, 0.6], tilts: [0.3, 0], open: 0, ears: [0, 0] } }],
]);
// Swing past the knee and scoop up from below. The near paw and the
// acorn stay in front of the coat and clear of Steph's lowered cheek.
const THROW = keyed(on(APART, { near: { acorn: 1, hand: [72, -150], bend: 2 } }), [
  [420, { ...UP.steph, chest: [4, -240], head: [20, -370], tilt: -8, near: { acorn: 1, hand: [-93, -134], bend: -8, elbow: 1, curl: 0.4, foot: [8, -14] }, far: { hand: [119, -174], bend: 8, foot: [44, -13] }, tail: [198, 231, 252, 266, 282, 333, 424], face: { yaw: 0.95, tilts: [0.8, 0.8], brows: [0, 0], open: 0.2, gaze: [0.5, 0] } }, { face: { gaze: [0.9, -0.1], lids: [0.2, 0.2] } }],
  [506, { chest: [26, -239], head: [29, -370], near: { hand: [54, -142], bend: 4 } }, {}, into],
  // Carl ducks, then peeks with one eye before he risks the other.
  [560, { chest: [62, -238], head: [44, -370], tilt: -3, near: { hand: [139, -225], bend: -14, curl: 0.3 }, far: { hand: [84, -168] }, tail: [203, 239, 258, 277, 291, 347, 431], face: { open: 0.7 } },
    { head: [-27, -292], chest: [3, -184], tilt: 8, face: { lids: [1, 1], ears: [22, 16], gaze: [0.9, -0.4] } }, line],
  [600, { near: { acorn: 0, hand: [143, -229], bend: -21, curl: 0.1, fan: 0.2 }, face: { gaze: [0.9, -0.45] } }, {}, line],
  [660, { near: { hand: [142, -198], bend: -11 }, face: { gaze: [0.65, -0.92] } }, { tilt: 5, face: { lids: [0.1, 1], gaze: [0.35, -0.98] } }, line],
  [800, { chest: [60, -228], near: { hand: [140, -150], bend: 30, elbow: 1 } }, { head: [30, -364], chest: [16, -218], face: { ears: [0, 0], lids: [-0.2, -0.2], brows: [1, 1], gaze: [-0.6, -0.4], open: 0.3 } }, out],
]).concat([[1500, on(APART, { face: { gaze: [0.7, 0], open: 0.35 } }, { face: { gaze: [0.8, 0] } })]]);
// Release on the rising stroke. The last attached frame and first free frame
// share the same hand geometry, also when Steph takes the stage alone.
const RELEASE = 548;
const SOLO_SHIFT = 545 - LEAN.steph.x;
const launch = release(play(RELEASE, THROW).steph);
const once = { agree: AGREE, highFive: FIVE, chestBump: BUMP, startle: STARTLE, throw: THROW, rest: REST };
const still = { idle: LEAN, listen: 800, agree: 1600, highFive: 560, chestBump: 1400, startle: 400, throw: 420, rest: 6000 };

function pitch({ cents, time }) {
  const c = clamp(cents / 50, -1, 1),
    near = 1 - ease(Math.abs(c)),
    // The last few cents bring recognition: they catch each other's eye.
    yes = ease((near - 0.82) / 0.18),
    // Low is to the left. He faces the other way, so his side is reversed.
    lost = on(LEAN,
      { chest: [70, -200], head: [62 + c * 2, -336], tilt: 1 + c * 6, face: { yaw: 0.2 + c * 0.3, open: 0.06, smile: 0.45, gaze: [c * 1.04, -.74 + Math.abs(c)*.32], lids: [0, 0], brows: [0.4, 1], tilts: [-0.2, -0.3], ears: [c < 0 ? 12 * -c : 0, c > 0 ? 12 * c : 0] } },
      { tilt: 4 - c * 5, head: [30, -354], face: { yaw: 0.2 - c * 0.2, gaze: [-c * 1.04, -.71 + Math.abs(c)*.36], lids: [0.12, 0.1], brows: [0.5, 1], tilts: [-0.2, -0.3], smile: 0.1, ears: [c > 0 ? 24 * c : 0, c < 0 ? 24 * -c : 0] } }),
    found = on(LEAN,
      { chest: [70, -206], head: [68, -348], tilt: 3, face: { yaw: mix(0.35, 0.75, yes), open: mix(0.25, 0.7, yes), smile: 1, gaze: [mix(0, 0.78, yes), mix(-.65, -.04, yes)], lids: [-0.2, -0.2], brows: [0.9, 0.9], ears: [-6, -6], pupil: 1.06 } },
      { head: [30, -362], tilt: 1, face: { yaw: mix(0.25, 0.55, yes), gaze: [mix(0, 0.8, yes), mix(-.6, -.08, yes)], lids: [0, 0], brows: [0.7, 0.9], tilts: [-0.1, -0.2], smile: 0.8, open: 0.34 * yes, under: [0.2 * yes, 0.2 * yes], ears: [-5, -5] } });
  return alive(blend(lost, found, near), time % durations.pitch, durations.pitch, 0.5);
}
// Both sets of feet stay on their marks. Begin reaching on the last
// beat so the high five lands on one, even if that click is unaccented.
const meet = highFive(560);
function pattyCake(f, barEdge, lift, toe) {
  const clap = barEdge === 'last' ? ease((f - 0.43) / 0.57) : barEdge === 'first' ? 1 - ease((f - 0.16) / 0.46) : 0;
  const dip = 1 - lift;
  const paws = on(
    APART,
    {
      x: meet.steph.x,
      chest: [36, -195 - 13 * lift],
      head: [59, -313 - 24 * lift],
      tilt: 6 * dip,
      near: { hand: [40, -124 - 52 * lift], bend: 10 + 26 * lift, curl: 0.2 },
      far: { hand: [89 + 24 * lift, -127 - 54 * lift], bend: 39 - 5 * lift, curl: 0.18 },
      face: { yaw: 0.76, gaze: [0.45, 0.35 * dip], smile: 0.88, open: 0.32, brows: [0.75, 0.88] },
    },
    {
      x: meet.carl.x,
      chest: [20, -213 - 8 * lift],
      head: [41, -338 - 15 * lift],
      tilt: 4 * dip,
      near: { hand: [38, -136 - 44 * lift], bend: 16 + 14 * lift, curl: 0.22 },
      far: { hand: [99 + 15 * lift, -137 - 43 * lift], bend: 31 + 4 * lift, curl: 0.18 },
      face: { yaw: 0.66, gaze: [0.58, 0.25 * dip], smile: 0.52, lids: [0.2, 0.25] },
    },
  );
  const p = clap ? blend(paws, meet, clap) : paws;
  return on(
    p,
    { near: { foot: paws.steph.near.foot }, far: { foot: paws.steph.far.foot }, tail: p.steph.tail.map((v, i) => v - i * 1.4 * lift) },
    { near: { sole: toe }, tail: p.carl.tail.map((v, i) => v + i * 1.8 * lift) },
  );
}
function beat({ fraction, accent, index, mode, still, barEdge }) {
  const f = clamp(fraction),
    lift = Math.sin(Math.PI * f) ** 1.3,
    sway = (index % 2 ? 1 : -1) * Math.cos(Math.PI * f),
    down = 1 - lift;
  // Explicit reduced-motion pulses move paws and tail tips only.
  if (still) {
    const base = ACTS.front;
    const small = (p, amp) => ({
      near: { hand: add(p.near.hand, [0, 10 * down]) },
      far: { hand: add(p.far.hand, [0, 10 * down]) },
      tail: p.tail.map((v, i) => v + (i / 6) ** 1.5 * amp * (mode === 'sides' ? sway : -down)),
    });
    return on(base, small(base.steph, 14), small(base.carl, 10));
  }
  // Carl keeps the beat with his toes as well as his paws.
  const toe = -32 * lift;
  if (mode === 'sides') return pattyCake(f, barEdge, lift, toe);
  return on(
    APART,
    {
      x: 336,
      hip: [sway * 7, -62],
      chest: [34 + sway * 22, -204 + 8 * down],
      head: [58 + sway * 38, -334 + 14 * down],
      tilt: 3 + 4 * down + sway * 7,
      near: { hand: [66 + 12 * sway, -150], bend: 24 },
      far: { hand: [132 + 16 * sway + 15 * lift, -142 - 66 * lift], bend: 12 - 38 * lift, curl: 0.35, fan: 0.1 },
      tail: APART.steph.tail.map((v, i) => v + (i / 6) * (8 * Math.sin(TAU * f - i * 0.5) + sway * 9)),
      face: { yaw: 0.5, gaze: [0.14 + 0.4 * sway, 0], brows: [0.6 + 0.5 * accent, 0.6 + 0.5 * accent], open: 0.18 + 0.5 * accent, smile: 0.8 },
    },
    {
      chest: [16 - sway * 17, -218 + 4 * down],
      head: [30 - sway * 29, -350 + 9 * down],
      tilt: -sway * 5 + 3 * down,
      near: { hand: [46 - 8 * sway, -166 - 12 * lift], sole: toe },
      far: { hand: [102 - 10 * sway, -156] },
      tail: APART.carl.tail.map((v, i) => v + (i / 6) ** 2 * (16 * Math.cos(TAU * f - 0.44) - sway * 9)),
      face: {
        yaw: 0.45,
        gaze: [0.18 - 0.32 * sway, 0],
        ears: [0, 14 * down],
        brows: [-0.1 + accent, 0.8 + 0.4 * accent],
        lids: [0.37 - 0.2 * accent, 0.37 - 0.2 * accent],
      },
    },
  );
}
// ---- on top of anything else
function touch(pose, o) {
  // With reduced motion a tap shows in the ears and brows, and heads stay where they are.
  const tap = clamp(o.tap),
    dip = o.still ? 0 : tap,
    look = clamp(o.look);
  if (!tap && !look) return pose;
  const s = pose.steph,
    c = pose.carl,
    dial = clamp((o.dial ?? 0) / 60, -1, 1),
    toward = (f, yaw, side) => ({
      yaw: mix(f.yaw, yaw, look * 0.7),
      gaze: [mix(f.gaze[0], 0.85 * side, look), mix(f.gaze[1], -0.75 * dial, look)],
    });
  return on(pose,
    { head: [s.head[0], s.head[1] + 13 * dip], tilt: s.tilt + 4 * dip, chest: [s.chest[0], s.chest[1] + 5 * dip], face: { ...toward(s.face, -0.3, -1), brows: s.face.brows.map((v) => v + 0.5 * tap), ears: s.face.ears.map((v) => v - 7 * tap) } },
    { head: [c.head[0], c.head[1] + 9 * dip], face: { ...toward(c.face, 0.9, 1), ears: [c.face.ears[0], c.face.ears[1] + 16 * tap], brows: [c.face.brows[0], c.face.brows[1] + 0.6 * tap], lids: c.face.lids.map((v) => v - 0.18 * tap) } });
}
const wrap = (t, d) => ((t % d) + d) % d;
function acting(o) {
  const { act, time } = o,
    d = durations[act] ?? durations.idle;
  if (act === 'pitch') return o.still ? pitch({ ...o, time: 0 }) : pitch(o);
  if (act === 'beat') return beat(o);
  if (act === 'tap') return touch(LEAN, { still: o.still, tap: o.still ? 1 : pulse(time, 0, d), look: 0 });
  if (o.still) {
    const s = still[act];
    if (act === 'highFive') return highFive(s);
    if (act === 'chestBump') return chestBump(s);
    return typeof s === 'number' ? play(s, once[act] ?? [[0, looped[act](s, o)]]) : s ?? (act === 'broadcast' ? looped.broadcast(700, o) : ACTS[act] ?? LEAN);
  }
  if (act === 'rest') return play(time, REST);
  if (act === 'highFive') return highFive(time);
  if (act === 'chestBump') return chestBump(time);
  if (act === 'throw') return on(play(time, THROW), { near: { acorn: time < RELEASE ? 1 : 0 } });
  if (once[act]) return play(time, once[act]);
  const t = wrap(time, d),
    p = looped[act] ? looped[act](t, o) : ACTS[act] ?? LEAN;
  if (act === 'delight') {
    // One bounce, then they hold it.
    const k = pulse(time, 0, 420) * 26 + pulse(time, 420, 300) * 10;
    return on(p, { y: -k }, {});
  }
  if (act === 'sleep') {
    const b = Math.sin((TAU * 2 * t) / d),
      c = Math.sin((TAU * 3 * t) / d);
    const breath = (q, ribs, chin) => ({ chest: add(q.chest, [0, -3 * ribs]), head: add(q.head, [0, -3 * chin]) });
    return on(p, breath(p.steph, b, c), breath(p.carl, c, b));
  }
  return alive(p, t, d);
}
const ALONE = { steph: { portrait: '384 196 420 420', icon: '404 214 312 312' }, carl: { portrait: '260 222 420 420', icon: '340 240 300 300' } };
const FULL = '0 0 1000 800';
// [x, y, angle, visible, scale]. Three leaves shaken loose by the bump
// drift behind the tails. The separate toss keeps its own single acorn.
const leaves = [[167, 0, 1], [820, 120, -1], [276, 380, -1]];
export function loose({ act, time, still, who, jumpLayers }) {
  if (layered(act) || jumpLayers) {
    const elapsed = layered(act) ? (still ? 555 : time - 1400) : 0;
    return leaves.map(([x, delay, side]) => {
      const u = clamp((elapsed - delay) / 1540);
      const swing = Math.sin(TAU * u);
      const scale = Math.min(1, u * 9, (1 - u) * 5);
      return [x + side * 48 * swing, 42 + 451 * u, side * (50 + 72 * swing + 90 * u), who === 'pair' && scale > 0, scale];
    });
  }
  if (act !== 'throw' || still || who === 'carl') return [[0, 0, 0, false, 1]];
  const u = clamp((time - RELEASE) / 460);
  const [x, y, tilt] = launch;
  return [[x + (who === 'steph' ? SOLO_SHIFT : 0) + 560 * u, y - 1610 * u + 1590 * u * u,
    tilt + 520 * u, time >= RELEASE && u < 1, 1.45 - .45 * clamp(u * 3)]];
}
// Reserve the same layers for the opening nod and the jump.
export const layered = (act) => act === 'chestBump';
// Blend body targets, then carry wrists around the shoulder, never through it. The
// reach is measured after solving, so an extended arm starts moving immediately.
// Steph's low backswing goes under her chin when she throws her arms up.
function enter(from, to, progress) {
  const t = ease(progress);
  if (t === 0) return from;
  if (t === 1) return to;
  const p = blend(from, to, t);
  const angle = ({ shoulder: s, wrist: w }) => {
    const a = Math.atan2(w[1] - s[1], w[0] - s[0]);
    return a < -Math.PI * 0.6 ? a + TAU : a;
  };
  for (const who of ['steph', 'carl']) {
    const a = solve(who, from[who]).limb, b = solve(who, to[who]).limb, middle = solve(who, p[who]).limb;
    for (const side of ['near', 'far']) {
      const u = a[side], v = b[side];
      const r = mix(dist(u.shoulder, u.wrist), dist(v.shoulder, v.wrist), t);
      const theta = mix(angle(u), angle(v), t);
      p[who][side].hand = add(middle[side].shoulder, [Math.cos(theta), Math.sin(theta)], r);
    }
  }
  return p;
}
// Seat the skull down between the shoulders. The muzzle stays forward
// on a reach. A curled-up head already resting on its chest stays put.
function settle(p, focus = 0) {
  const drop = clamp((p.chest[1] - p.head[1] - 87) * 0.93, 0, 45);
  return { ...p, head: add(p.head, [0, drop]), focus };
}
export function stage(o) {
  const act = acting(o);
  if (o.crop === 'full') {
    let pose = touch(act, o);
    if (o.working) {
      const expression = ({ face }) => ({ face: { ...face, yaw: face.yaw * 0.24 } });
      pose = on(ACTS.front, expression(act.steph), expression(act.carl));
    }
    // The same close-up carries through listening, agreement and the wait
    // for a catch. Store it in the sample so an interruption can pull back.
    const focus = Number((o.huddle || o.act === 'pitch') && o.who === 'pair' && !o.working);
    pose = both(settle(pose.steph, focus), settle(pose.carl, focus));
    if (o.transition) {
      const target = pose;
      pose = enter(o.transition.from, pose, o.transition.progress);
      // The words do not wait for the rest of the body.
      if (o.mouth !== undefined && target[o.speaker]) pose = on(pose, ...['steph', 'carl'].map((who) => (who === o.speaker ? { face: { open: target[who].face.open } } : {})));
    }
    if (o.blink > 0) {
      const close = (p, k) => ({ face: { lids: p.face.lids.map((lid) => mix(lid, 1, k)) } });
      pose = on(pose, close(pose.steph, o.blink), close(pose.carl, o.blink ** 2));
    }
    if (o.metronome) {
      // Curl the brushes up behind the ears so both players fit beside the BPM dial.
      // Keep the planted feet, tapping heads and downbeat contact in stage coordinates.
      const lift = [10, 17, 16, 9, 3, 0, 0];
      const tuck = (p) => ({ ...p, tail: p.tail.map((angle, i) => angle + lift[i]) });
      return { box: '72 138 864 662', pose: both(tuck(pose.steph), tuck(pose.carl)) };
    }
    if (o.who === 'pair') return { box: FULL, pose };
    return { box: FULL, pose: both({ ...pose.steph, x: pose.steph.x + SOLO_SHIFT }, { ...pose.carl, x: pose.carl.x - LEAN.carl.x + 430 }) };
  }
  // Portraits keep their own staging and take the acting from the faces. A calm portrait keeps its own face too.
  const base = o.who !== 'pair' ? SOLO : o.crop === 'icon' ? ICON : PORTRAIT,
    calm = o.act === 'idle' && o.still,
    wear = (w) => (calm ? base[w] : { ...base[w], tilt: base[w].tilt + (act[w].tilt - LEAN[w].tilt) * 0.8, face: act[w].face });
  const posed = touch(both(wear('steph'), wear('carl')), o);
  return { box: o.who === 'pair' ? base.box : ALONE[o.who][o.crop], pose: both(settle(posed.steph), settle(posed.carl)) };
}
