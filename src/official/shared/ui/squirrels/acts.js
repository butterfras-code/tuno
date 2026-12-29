// What they are doing at one moment. `stage` turns the options into a pose for each of them and a frame around them.
// Everything is worked out from the options alone, so the same moment always gives the same drawing.
import { blend, clamp, ease, mix } from './ink.js';
import { ICON, PORTRAIT, SOLO, TOGETHER, carl, merge, steph } from './poses.js';
export const durations = Object.freeze({
  idle: 12000, listen: 4000, pitch: 3000, agree: 1600, highFive: 1250, chestBump: 2600, rest: 6000, sleep: 5000, expectant: 3600, skeptical: 3600, concern: 3600, delight: 1600,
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
    lids = (f, x) => f.lids.map((v) => mix(v, 1, x)),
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
const TALL = { steph: [186, 226, 264, 288, 290, 258, 200], carl: [188, 230, 270, 290, 308, 338, 378] };
const APART = on(LEAN,
  { x: 330, chest: [34, -204], head: [58, -334], tilt: 0, near: { hand: [62, -150], bend: 0, curl: 0.7, fan: 0.05 }, far: { hand: [92, -156], bend: 0, curl: 0.7 }, tail: TALL.steph, face: { yaw: 0.8, open: 0.12, smile: 0.8, gaze: [0.3, 0] } },
  { x: 684, tilt: 0, tail: TALL.carl, face: { yaw: 0.8, gaze: [0.5, 0] } });
const UP = { steph: { hip: [0, -104], chest: [28, -246], head: [40, -376], near: { foot: [4, -13], hand: [54, -186] }, far: { foot: [40, -12], hand: [84, -196] } }, carl: { hip: [0, -114], chest: [18, -250], head: [28, -384], near: { foot: [6, -15], hand: [46, -166] }, far: { foot: [52, -14], hand: [72, -170] } } };
const glee = { open: 0.85, smile: 1, lids: [-0.5, -0.5], brows: [1, 1], tilts: [-0.3, -0.3], under: [0.2, 0.2] };
const ACTS = {};
// ---- holding poses
ACTS.expectant = on(LEAN,
  { chest: [60, -206], head: [84, -344], tilt: 3, near: { hand: [92, -178], bend: -30, curl: 0.7 }, far: { hand: [112, -182], bend: -30, curl: 0.7 }, face: { yaw: 0.35, open: 0.1, smile: 0.8, gaze: [0.1, -0.35], lids: [-0.5, -0.5], brows: [0.9, 0.9], tilts: [-0.5, -0.5], ears: [-4, -4], pupil: 1.12 } },
  { head: [30, -358], tilt: 1, face: { yaw: 0.25, gaze: [-0.05, -0.2], lids: [0.12, 0.12], brows: [0.4, 0.5], tilts: [0, 0], smile: -0.1, ears: [-3, -3] } });
ACTS.skeptical = on(LEAN,
  { chest: [56, -204], head: [72, -338], tilt: -7, near: { hand: [70, -152], bend: 0, curl: 0.7 }, far: { hand: [106, -226], bend: -46, curl: 0.65 }, face: { yaw: 0.5, open: 0, smile: -0.2, gaze: [0.25, 0.1], lids: [0.2, 0.05], brows: [-0.3, 1.1], tilts: [0.5, -0.3] } },
  { tilt: -4, near: { hand: [70, -152], bend: 6, curl: 0.8 }, far: { hand: [34, -160], bend: -6, curl: 0.8 }, face: { yaw: 0.3, gaze: [0.9, 0.05], lids: [0.45, 0.36], brows: [-0.2, 1.1], tilts: [0.35, -0.1], smile: -0.6 } });
ACTS.concern = on(LEAN,
  { chest: [58, -198], head: [84, -326], tilt: 6, near: { hand: [92, -190], bend: -26, curl: 0.6 }, far: { hand: [114, -196], bend: -30, curl: 0.6 }, face: { yaw: 0.4, open: 0.06, smile: -0.7, gaze: [0, 0.05], lids: [0, 0], brows: [0.5, 0.5], tilts: [-1.3, -1.3], ears: [16, 16] } },
  { tilt: 6, head: [40, -346], face: { yaw: 0.3, gaze: [0.05, 0.05], lids: [0.16, 0.16], brows: [0.3, 0.3], tilts: [-1.2, -1.2], smile: -0.6, ears: [14, 14] } });
ACTS.delight = on(LEAN,
  { ...UP.steph, x: 352, chest: [38, -248], head: [54, -382], tilt: -3, near: { ...UP.steph.near, hand: [-86, -300], bend: 10, curl: 0.05, fan: 0.24, elbow: -1 }, far: { ...UP.steph.far, hand: [150, -318], bend: -24, curl: 0.05, fan: 0.24, elbow: 1 }, face: { ...glee, yaw: 0.45, gaze: [0.1, 0], ears: [-5, -5] } },
  { x: 682, tail: TALL.carl, near: { hand: [54, -196], bend: -34, curl: 0.2, fan: 0.16 }, far: { hand: [96, -204], bend: -34, curl: 0.2, fan: 0.16, elbow: -1 }, head: [26, -360], face: { yaw: 0.4, gaze: [0.2, 0], lids: [-0.45, -0.45], brows: [1.2, 1.2], tilts: [-0.4, -0.4], open: 0.5, smile: 0.7, ears: [-6, -6] } });
ACTS.mischief = on(LEAN,
  { chest: [78, -188], head: [104, -314], tilt: 10, near: { hand: [150, -206], bend: -44, curl: 0.4 }, far: { hand: [108, -134], acorn: 1, bend: -10, curl: 0.5 }, face: { yaw: 0.7, open: 0.16, smile: 1, gaze: [0.75, 0], lids: [0.34, 0.34], under: [0.35, 0.35], brows: [-0.3, 0.5], tilts: [0.9, 0.5] } },
  { tilt: 8, head: [46, -338], face: { yaw: 0.6, gaze: [0.8, 0.1], lids: [0.42, 0.42], under: [0.3, 0.3], brows: [0, 0.6], tilts: [0.8, 0.5], smile: 0.6 } });
ACTS.guard = on(APART,
  { ...UP.steph, chest: [50, -238], head: [84, -362], tilt: 6, near: { ...UP.steph.near, hand: [4, -152], bend: 24, elbow: -1 }, far: { ...UP.steph.far, hand: [168, -246], bend: 6, curl: 0.5 }, tail: [194, 240, 272, 292, 280, 246, 206], puff: 1.12, face: { yaw: 0.9, open: 0.55, smile: -0.5, gaze: [0.4, 0.2], lids: [0.18, 0.18], brows: [-0.7, -0.7], tilts: [1.2, 1.2], ears: [8, 8] } },
  { near: { hand: [70, -152], bend: 6, curl: 0.8 }, far: { hand: [34, -160], bend: -6, curl: 0.8 }, puff: 1.08, face: { yaw: 0.7, gaze: [-0.4, 0.1], lids: [0.4, 0.4], brows: [-0.4, 0.1], tilts: [0.7, 0.4], smile: -0.7 } });
const SEAT = on(APART,
  { x: 322, chest: [30, -206], head: [52, -340], near: { hand: [54, -170], bend: -20 }, far: { hand: [112, -178], bend: -20 }, face: { yaw: 0.62, open: 0.05, smile: 0.7, gaze: [0.1, 0] } },
  { x: 684, head: [32, -352], face: { yaw: 0.55, gaze: [0.2, 0], smile: -0.3 } });
ACTS.broadcast = SEAT;
// Splayed feet, square shoulders and the tail rising from behind: the drummer and the foreman start here.
ACTS.front = on(APART,
  { x: 320, square: 1, hip: [0, -66], chest: [0, -206], head: [0, -338], bow: 2, near: { hand: [-32, -172], bend: 50, curl: 0.5, foot: [-34, -13], sole: 172, knee: 1, elbow: 1 }, far: { hand: [32, -172], bend: -50, curl: 0.5, foot: [34, -13], sole: 8, knee: -1, elbow: -1 }, tail: [184, 226, 256, 272, 286, 262, 208], face: { yaw: 0, gaze: [0, 0], open: 0.1 } },
  { x: 690, square: 1, hip: [0, -86], chest: [0, -218], head: [0, -352], bow: 2, near: { hand: [-38, -172], bend: 50, curl: 0.5, foot: [-40, -15], sole: 172, knee: 1, elbow: 1 }, far: { hand: [38, -172], bend: -50, curl: 0.5, foot: [40, -15], sole: 8, knee: -1, elbow: -1 }, tail: [184, 226, 258, 276, 294, 326, 368], face: { yaw: 0, gaze: [0, 0] } });
ACTS.threeQuarter = on(APART, { face: { yaw: 1, gaze: [0, 0] } }, { face: { yaw: 1, gaze: [0, 0] } });
ACTS.profile = on(APART, { x: 322, square: 0, head: [64, -334], face: { yaw: 2, gaze: [0, 0] } }, { x: 692, square: 0, head: [26, -350], face: { yaw: 2, gaze: [0, 0] } });
const DOZE = on(LEAN,
  { hip: [4, -58], chest: [82, -164], head: [132, -268], tilt: 17, bow: 34, near: { hand: [146, -120], bend: 10, curl: 0.7 }, far: { hand: [150, -112], curl: 0.7 }, tail: [184, 204, 232, 256, 280, 312, 342], face: { yaw: 0.7, open: 0.02, smile: 0.5, gaze: [0, 0.3], lids: [1, 1], brows: [0.1, 0.1], tilts: [-0.3, -0.3], ears: [15, 15] } },
  { tilt: -3, head: [14, -356], face: { yaw: 0.42, gaze: [0.75, 0.5], lids: [0.46, 0.46], smile: -0.3 } });
ACTS.sleep = on(DOZE, {}, { chest: [14, -206], head: [30, -338], tilt: 9, near: { hand: [44, -112] }, far: { hand: [66, -118] }, tail: [190, 222, 256, 284, 310, 340, 380], face: { yaw: 0.55, lids: [1, 1], gaze: [0, 0.3], smile: 0.1, brows: [0, 0], tilts: [-0.2, -0.2], ears: [12, 12] } });
// ---- moving parts
const looped = {
  idle(t) {
    // She finds an acorn, he watches the acorn, and she shows it to him.
    const k = play(t, keyed(LEAN, [
      [2600, {}, {}],
      [3500, { chest: [60, -200], head: [82, -326], tilt: -5, near: { hand: [74, -162], bend: 0, curl: 0.6 }, far: { hand: [106, -168], acorn: 1, bend: -16 }, face: { yaw: 0.7, open: 0.05, gaze: [0.35, 0.75], lids: [-0.1, -0.1], brows: [0.3, 0.9], tilts: [0, -0.4] } }, { face: { gaze: [0.9, 0.55] } }],
      [5200, { head: [86, -322], tilt: 3, far: { hand: [110, -178] } }, { tilt: 6, face: { lids: [0.5, 0.3], brows: [-0.5, 1.1] } }],
      [6600, { tilt: 6, far: { hand: [126, -200] }, face: { yaw: 0.95, gaze: [0.8, 0], open: 0.35 } }, { face: { gaze: [0.85, 0.4] } }],
      [8200, {}, { tilt: 0, face: { gaze: [-0.75, -0.2], lids: [0.48, 0.48], brows: [0.2, 0.7] } }],
    ]).concat([[10400, LEAN]]));
    return k;
  },
  listen: (t) => {
    const lean = on(LEAN,
      { chest: [78, -194], head: [102, -320], tilt: 12, near: { hand: [178, -216] }, face: { yaw: 0.35, open: 0, smile: 0.5, gaze: [-0.1, -0.1], lids: [-0.2, -0.2], brows: [0.8, 0.8], ears: [-10, -12] } },
      { face: { gaze: [-0.75, -0.15], lids: [0.46, 0.46], ears: [0, 0] } });
    return play(t, [[0, LEAN], [500, lean], [1300, lean], [1900, on(lean, {}, { tilt: 5, face: { ears: [0, 24] } })], [2700, on(lean, {}, { tilt: 6, face: { ears: [-4, 24], gaze: [0.1, 0], lids: [0.28, 0.28] } })], [3400, lean], [4000, LEAN]]);
  },
  broadcast: (t, o) => {
    // Speech is four uneven syllables to a second, so it never chatters.
    const say = (n) => clamp(0.42 + 0.34 * Math.sin((TAU * 13 * t) / 4000 + n) + 0.24 * Math.sin((TAU * 21 * t) / 4000 + n * 2)) * 0.8 * (1 - 0.9 * pulse(t, 1700, 260)),
      s = o.speaker === 'steph' || o.speaker === 'both',
      c = o.speaker === 'carl' || o.speaker === 'both',
      w = Math.sin((TAU * 2 * t) / 4000);
    return on(SEAT,
      s ? { chest: [38, -206], head: [62, -338], tilt: 3 + 3 * w, near: { hand: [62, -168 - 8 * w] }, far: { hand: [120 + 10 * w, -204 - 14 * w], curl: 0.3, fan: 0.16, bend: -34 }, face: { open: say(0), smile: 0.8, brows: [0.8 + 0.3 * w, 0.9] } } : c ? { tilt: 5, face: { yaw: 0.95, gaze: [0.7, 0], brows: [0.7, 0.8] } } : {},
      c ? { tilt: 1 - 2 * w, far: { hand: [84, -158 - 6 * w], curl: 0.4, bend: -20 }, face: { open: say(2) * 0.8, brows: [0, 0.6 + 0.3 * w], gaze: [0.1, 0], lids: [0.32, 0.32] } } : s ? { face: { gaze: [0.85, 0], ears: [0, 6 * w] } } : {});
  },
  guard: (t) => {
    // Squirrels scold with the tail. It flicks from the root and the tip arrives late.
    const p = ACTS.guard,
      flick = (i, n) => 15 * (i / 6) * Math.sin((TAU * n * t) / 3000 - i * 0.7);
    return on(p, { tail: p.steph.tail.map((v, i) => v + flick(i, 5)), far: { hand: [168 + 7 * Math.sin((TAU * 5 * t) / 3000), -246] }, face: { open: 0.35 + 0.3 * Math.sin((TAU * 7 * t) / 3000) ** 2 } }, { tail: p.carl.tail.map((v, i) => v + flick(i, 2) * 0.6) });
  },
};
const REST = [[0, LEAN], [1300, on(LEAN, { face: { lids: [0.45, 0.45], open: 0.05, smile: 0.4, ears: [6, 6] }, head: [104, -318], tilt: 9 })], [2000, on(LEAN, { face: { lids: [0.2, 0.2], open: 0.02, smile: 0.4, ears: [4, 4] }, head: [100, -326], tilt: 6 })], [3600, on(DOZE, {}, { face: { lids: [0.2, 0.2], brows: [0.4, 0.8], gaze: [0.9, 0.35] } })], [4600, on(DOZE, {}, { head: [30, -354], face: { gaze: [-0.2, -0.7], lids: [0.5, 0.5] } })], [6000, DOZE]];
// Both spring from half a crouch to a stand, and their inner palms meet between their faces.
const FACE_S = { yaw: 1.05, gaze: [0.7, 0] },
  FACE_C = { yaw: 1, gaze: [0.7, 0] };
const FIVE = keyed(LEAN, [
  [150, { head: [82, -340], tilt: 0, near: { hand: [110, -170], bend: 0 }, face: { ...FACE_S, open: 0.2 } }, { face: { ...FACE_C, lids: [0.15, 0.15], brows: [0.7, 0.9], smile: 0.1 } }],
  [330, { x: 344, hip: [0, -60], chest: [14, -188], head: [18, -318], tilt: -6, tail: TALL.steph, near: { hand: [40, -140] }, far: { hand: [84, -122], bend: 0, curl: 0.3, fan: 0.12, elbow: 1 }, face: { ...glee, open: 0.3 } }, { x: 690, hip: [0, -84], chest: [4, -206], head: [6, -334], tilt: -4, tail: TALL.carl, far: { hand: [94, -130], bend: 0, curl: 0.3, fan: 0.12, elbow: 1 }, face: { lids: [-0.1, -0.1], brows: [0.8, 0.8], tilts: [0, 0], smile: 0.6 } }],
  [500, { x: 352, hip: [6, -112], chest: [42, -252], head: [38, -384], tilt: 2, near: { hand: [44, -188], foot: [8, -13] }, far: { hand: [161, -322], bend: -45, curl: 0.03, fan: 0.17, foot: [50, -12] }, face: { open: 0.8 } }, { x: 681, hip: [6, -122], chest: [24, -258], head: [16, -392], tilt: 2, near: { hand: [40, -176] }, far: { hand: [156, -322], bend: -45, curl: 0.03, fan: 0.17 }, face: { open: 0.55, smile: 0.9, lids: [-0.3, -0.3] } }, into],
  [620, { chest: [46, -250], head: [42, -380], tilt: 5 }, { chest: [28, -256], head: [20, -388], tilt: 5 }, line],
  [800, { hip: [0, -84], chest: [30, -224], head: [40, -354], tilt: -3, far: { hand: [140, -214], bend: -10, curl: 0.3 } }, { hip: [0, -98], chest: [16, -234], head: [22, -366], tilt: -3, far: { hand: [134, -214], bend: -10, curl: 0.3 } }, out],
]).concat([[1250, LEAN]]);
export const FIVE_AT = { from: 500, to: 620 };
// ---- the chest bump
const CROUCH_S = { hip: [-14, -62], chest: [62, -146], head: [98, -250], tilt: 8, bow: 38, near: { hand: [4, -92], bend: 0, curl: 0.5, elbow: -1 }, far: { hand: [24, -84], curl: 0.5, elbow: -1, back: 1 }, tail: [190, 218, 252, 276, 290, 298, 300] },
  CROUCH_C = { hip: [-12, -86], chest: [54, -170], head: [80, -278], tilt: 8, bow: 40, near: { hand: [0, -98], bend: 0, curl: 0.5, elbow: -1 }, far: { hand: [30, -92], curl: 0.5, elbow: -1, back: 1 }, tail: [190, 246, 280, 296, 310, 326, 340] };
const BUMP = (() => {
  return keyed(LEAN, [
    // They look at each other, and both have the same idea.
    [240, { chest: [44, -206], head: [62, -340], tilt: 0, near: { hand: [66, -152], bend: 0, curl: 0.6 }, face: { ...FACE_S, open: 0.3, brows: [1, 1] } }, { face: { ...FACE_C, lids: [0, 0], brows: [0.9, 0.9], tilts: [0, 0], smile: 0.3 } }],
    [520, { x: 330, tail: TALL.steph, face: { open: 0.6, smile: 1 } }, { x: 694, tail: TALL.carl, face: { smile: 0.8, open: 0.2, under: [0.25, 0.25] } }],
    [820, { ...CROUCH_S, x: 312, face: { yaw: 1.3, open: 0.2, lids: [0, 0], tilts: [0.4, 0.4], brows: [0.2, 0.2] } }, { ...CROUCH_C, x: 706, face: { yaw: 1.3, open: 0, lids: [0.1, 0.1], tilts: [0.6, 0.6], brows: [0, 0] } }],
    [900, { x: 312 }, { x: 706 }, line],
    // Hips, knees and ankles open in turn while the toes stay down.
    [1040, { x: 324, hip: [28, -146], chest: [74, -278], head: [88, -404], tilt: 0, bow: 6, near: { hand: [26, -226], bend: 0, foot: [-24, -58], sole: 50, elbow: -1 }, far: { hand: [44, -216], foot: [14, -56], sole: 50, elbow: -1 }, tail: [176, 200, 240, 266, 284, 298, 306], face: { ...glee, open: 0.5 } },
      { x: 698, hip: [26, -156], chest: [66, -286], head: [74, -410], tilt: 0, bow: 6, near: { hand: [20, -232], bend: 0, foot: [-22, -64], sole: 50, elbow: -1 }, far: { hand: [38, -222], foot: [18, -62], sole: 50, elbow: -1 }, tail: [178, 212, 252, 278, 298, 318, 330], face: { open: 0.5, smile: 1, lids: [-0.3, -0.3], brows: [1, 1], tilts: [0, 0], under: [0, 0] } }, into],
    // Chests lead, arms swing clear and the hind feet trail.
    [1320, { x: 397, y: -104, hip: [14, -138], chest: [56, -262], head: [26, -384], tilt: -9, bow: -4, near: { hand: [-82, -196], bend: -16, curl: 0.05, fan: 0.24, foot: [-44, -66], sole: 74, elbow: -1 }, far: { hand: [-26, -196], bend: -16, curl: 0.05, fan: 0.24, foot: [-4, -52], sole: 66, elbow: 1 }, tail: [160, 180, 216, 248, 272, 288, 296], face: { yaw: 1.05, open: 0.9 } },
      { x: 624, y: -92, hip: [12, -146], chest: [44, -270], head: [6, -388], tilt: -9, bow: -4, near: { hand: [-92, -200], bend: -16, curl: 0.05, fan: 0.24, foot: [-44, -76], sole: 74, elbow: -1 }, far: { hand: [-36, -200], bend: -16, curl: 0.05, fan: 0.24, foot: [4, -60], sole: 66, elbow: 1 }, tail: [160, 188, 230, 264, 290, 312, 324], face: { yaw: 1, open: 0.8 } }, out],
    // Contact. Their bodies give a little and their hips swing on through.
    [1400, { x: 401, hip: [30, -136], chest: [50, -258], head: [12, -376], tilt: -13, near: { foot: [4, -50], sole: 52 }, far: { foot: [44, -44], sole: 46 }, tail: [164, 170, 200, 236, 264, 284, 294] }, { x: 620, hip: [28, -144], chest: [38, -264], head: [-6, -380], tilt: -12, near: { foot: [2, -60], sole: 52 }, far: { foot: [50, -52], sole: 46 }, tail: [164, 178, 214, 252, 282, 306, 322] }, out],
    [1580, { x: 358, y: -70, hip: [16, -128], chest: [36, -256], head: [34, -384], tilt: -3, bow: 10, near: { foot: [20, -24], sole: 14, hand: [-84, -238] }, far: { foot: [46, -22], sole: 12, hand: [134, -262], back: 0 }, tail: [178, 200, 232, 256, 268, 270, 266] }, { x: 666, y: -62, hip: [14, -138], chest: [26, -264], head: [20, -390], tilt: -3, bow: 10, near: { foot: [18, -30], sole: 14, hand: [-94, -244] }, far: { foot: [54, -28], sole: 12, hand: [118, -268], back: 0 }, tail: [180, 210, 242, 268, 286, 298, 306] }, line],
    // Carl is heavier, so he is down first and deeper.
    [1740, { x: 346, y: -10, hip: [6, -116], chest: [40, -240], head: [48, -366], near: { hand: [0, -200], foot: [18, -16], sole: 4, curl: 0.3 }, far: { hand: [120, -210], foot: [44, -15], sole: 4, curl: 0.3 }, tail: [192, 230, 258, 274, 276, 264, 250] }, { x: 684, y: 0, hip: [4, -108], chest: [32, -232], head: [36, -356], near: { hand: [0, -186], foot: [14, -16], sole: 0, curl: 0.3 }, far: { hand: [104, -200], foot: [56, -15], sole: 0, curl: 0.3 }, tail: [194, 234, 266, 286, 296, 300, 304] }, into],
    [1890, { x: 342, y: 0, hip: [-6, -62], chest: [44, -168], head: [72, -286], tilt: 6, bow: 30, near: { hand: [44, -110], foot: [8, -14], sole: 0, elbow: -1 }, far: { hand: [98, -112], foot: [44, -13], sole: 0, elbow: -1 }, tail: [192, 218, 248, 270, 284, 288, 284], face: { open: 0.7 } }, { x: 690, hip: [-4, -85], chest: [30, -184], head: [52, -304], tilt: 7, bow: 34, near: { hand: [32, -108], elbow: 1 }, far: { hand: [88, -112], elbow: -1 }, tail: [194, 224, 258, 288, 314, 340, 356], face: { open: 0.4, under: [0.3, 0.3] } }, out],
    [2130, { hip: [0, -62], chest: [38, -212], head: [58, -344], tilt: 0, bow: 18, near: { hand: [66, -168], elbow: 1, curl: 0.6, fan: 0.06 }, far: { hand: [96, -174], elbow: 1, curl: 0.6, fan: 0.06 }, x: 352, tail: [186, 214, 246, 272, 286, 264, 204], face: { open: 0.6 } }, { hip: [0, -86], chest: [16, -222], head: [28, -356], tilt: 0, bow: 16, near: { hand: [46, -166], bend: 58, curl: 0.5, fan: 0.06 }, far: { hand: [108, -176], bend: 62, curl: 0.5, fan: 0.06, elbow: 1 }, x: 670, tail: [188, 218, 254, 276, 298, 332, 374], face: { open: 0.08, smile: 0.7, yaw: 0.9, gaze: [0.6, 0], under: [0, 0] } }],
    // He remembers himself: chest smoothed, eyes elsewhere. She is not fooled.
    [2400, { tilt: 4, face: { gaze: [0.85, 0], open: 0.3 } }, { tilt: -4, near: { hand: [46, -196], bend: 10 }, face: { yaw: 0.2, gaze: [-0.7, -0.35], lids: [0.5, 0.5], brows: [0.5, 0.8], tilts: [0, 0], smile: -0.3, open: 0 } }],
    [2600, { head: [62, -340] }, { near: { hand: [46, -172], bend: 40 } }],
  ]);
})();
const AGREE = [[0, LEAN], [350, on(LEAN, { head: [90, -338], tilt: 3, face: { ...FACE_S, open: 0.25, brows: [1, 1] } }, { face: { ...FACE_C, lids: [0.12, 0.12], brows: [0.5, 0.8], tilts: [0, 0], smile: 0.4 } })]];
AGREE.push([600, on(AGREE[1][1], { head: [96, -322], tilt: 9 }, { head: [36, -338], tilt: 7 })], [850, AGREE[1][1]], [1080, on(AGREE[1][1], { head: [95, -325], tilt: 8 }, { head: [35, -341], tilt: 6 })], [1600, on(AGREE[1][1], { face: { smile: 1, open: 0.4 } }, { face: { smile: 0.6, under: [0.2, 0.2] } })]);
const STARTLE = keyed(LEAN, [
  [110, { x: 350, y: -34, hip: [0, -84], chest: [24, -224], head: [18, -352], tilt: -7, near: { hand: [30, -212], bend: -40, curl: 0.05, fan: 0.24, foot: [18, -8], sole: 24 }, far: { hand: [84, -226], bend: -40, curl: 0.05, fan: 0.24, foot: [60, -6], sole: 24 }, puff: 1.3, tail: [200, 240, 262, 272, 274, 270, 264], face: { yaw: 0.3, open: 0.6, smile: -0.4, lids: [-1, -1], brows: [1.5, 1.5], tilts: [-0.6, -0.6], pupil: 0.62, gaze: [0, 0], ears: [10, 10] } },
    { x: 688, y: -20, hip: [0, -98], chest: [8, -232], head: [4, -364], tilt: -5, near: { hand: [26, -198], bend: -30, curl: 0.1, fan: 0.2 }, far: { hand: [80, -204], bend: -30, curl: 0.1, fan: 0.2 }, puff: 1.24, tail: [200, 236, 260, 274, 282, 288, 294], face: { yaw: 0.25, open: 0.4, smile: -0.5, lids: [-0.8, -0.8], brows: [1.5, 1.5], tilts: [-0.4, -0.4], pupil: 0.62, gaze: [0, 0], ears: [10, 10] } }, out],
  [240, { y: 0, hip: [0, -62], chest: [26, -192], head: [30, -318], near: { foot: [8, -14], sole: 0 }, far: { foot: [44, -13], sole: 0 } }, { y: 0, hip: [0, -84], chest: [10, -206], head: [10, -334] }, into],
  [360, { hip: [0, -62], chest: [22, -204], head: [24, -334] }, { hip: [0, -84], chest: [10, -218], head: [10, -350] }],
  [1000, { puff: 1.2 }, { puff: 1.14 }],
  // Neither will mention it.
  [1500, { puff: 1.06, near: { hand: [70, -152], bend: 0, curl: 0.6, fan: 0.05 }, far: { hand: [98, -160], bend: 0, curl: 0.6, fan: 0.05 }, face: { yaw: 0.8, gaze: [0.8, 0], pupil: 1, lids: [0, 0], brows: [0.6, 0.6], open: 0, ears: [0, 0] } }, { puff: 1, near: { hand: [46, -168], bend: 58, curl: 0.5 }, far: { hand: [108, -178], bend: 62, curl: 0.5, elbow: 1 }, face: { yaw: 0.6, gaze: [0.8, 0], pupil: 1, lids: [0.4, 0.4], brows: [0, 0.6], tilts: [0.3, 0], open: 0, ears: [0, 0] } }],
]);
const THROW = keyed(on(APART, { far: { acorn: 1, hand: [100, -170] } }), [
  [420, { ...UP.steph, chest: [4, -240], head: [16, -368], tilt: -8, near: { hand: [92, -236], bend: -10, foot: [-8, -13] }, far: { acorn: 1, hand: [-30, -308], bend: -30, elbow: 1, foot: [54, -12] }, tail: [190, 222, 256, 282, 288, 264, 222], face: { yaw: 1, tilts: [0.8, 0.8], brows: [0, 0], open: 0.2, gaze: [0.5, 0] } }, { face: { gaze: [0.9, -0.1], lids: [0.2, 0.2] } }],
  [560, { chest: [60, -238], head: [86, -360], tilt: 6, near: { hand: [40, -180] }, far: { acorn: 1, hand: [150, -324], bend: 10, curl: 0.3 }, tail: [194, 236, 268, 288, 290, 266, 226], face: { open: 0.7 } }, {}, into],
  [640, { far: { acorn: 0, hand: [186, -244], bend: 30, curl: 0.1, fan: 0.2 } }, { tilt: 5 }, line],
  [800, { chest: [66, -226], far: { hand: [150, -160], bend: 30 } }, { head: [30, -364], face: { lids: [-0.2, -0.2], brows: [1, 1], gaze: [-0.6, -0.4], open: 0.3 } }, out],
]).concat([[1500, on(APART, { face: { gaze: [0.7, 0], open: 0.35 } }, { face: { gaze: [0.8, 0] } })]]);
const once = { agree: AGREE, highFive: FIVE, chestBump: BUMP, startle: STARTLE, throw: THROW, rest: REST };
const still = { idle: LEAN, listen: 800, agree: 1600, highFive: 560, chestBump: 1400, startle: 400, throw: 420, rest: 6000 };

function pitch({ cents, time }) {
  const c = clamp(cents / 50, -1, 1),
    near = 1 - ease(Math.abs(c)),
    // Low is to the left. He faces the other way, so his side is reversed.
    lost = on(LEAN,
      { chest: [66, -198], head: [92 + c * 8, -328], tilt: 4 + c * 7, near: { hand: [172, -218] }, face: { yaw: 0.3 + c * 0.25, open: 0, smile: 0.1, gaze: [c * 0.8, -0.15], lids: [0.12, 0.12], under: [0.12, 0.12], brows: [-0.1, 0.6], tilts: [0.3, 0] } },
      { tilt: 2 - c * 2, face: { yaw: 0.3, gaze: [-c * 0.8, -0.1], lids: [0.4, 0.4], brows: [0, 0.6], tilts: [0.1, -0.1], smile: -0.3, ears: [5, 5] } }),
    found = on(LEAN,
      { chest: [72, -204], head: [96, -342], tilt: 4, face: { yaw: 0.4, open: 0.22, smile: 0.9, gaze: [0, -0.1], lids: [-0.4, -0.4], brows: [0.9, 0.9], ears: [-6, -6], pupil: 1.08 } },
      { head: [30, -360], tilt: 1, face: { yaw: 0.28, gaze: [0, -0.1], lids: [0.06, 0.06], brows: [0.6, 0.7], tilts: [0, 0], smile: 0.15, ears: [-5, -5] } });
  return alive(blend(lost, found, near), time % durations.pitch, durations.pitch, 0.5);
}
function beat({ fraction, accent, index, mode, still }) {
  const f = clamp(fraction),
    hit = (1 - f) ** 3,
    strong = mix(0.55, 1, clamp(accent)),
    // Down on the beat, up between beats.
    lift = Math.sin(Math.PI * Math.min(1, f * 1.02)) ** 0.8,
    side = index % 2 ? 1 : -1,
    sway = mode === 'sides' ? side * Math.cos(Math.PI * f) : 0,
    arrive = Math.min(1, f / 0.45),
    down = hit * strong;
  // Reduced motion: heads, faces and bodies are exactly the still front view. Only paws and tail tips keep the pulse.
  if (still) {
    const f0 = ACTS.front,
      tail = (t, amp) => t.map((v, i) => v + (i / 6) ** 1.5 * (mode === 'sides' ? sway * amp : -amp * down));
    return on(f0, { far: { hand: [32, -172 + 12 * down] }, tail: tail(f0.steph.tail, 14) }, { near: { hand: [-38, -172 + 9 * down] }, tail: tail(f0.carl.tail, 10) });
  }
  const base = on(APART, { x: 350, near: { hand: [66, -150] }, face: { yaw: 0.5, gaze: [0.1, 0], open: 0.15 } }, { x: 680, face: { yaw: 0.45, gaze: [0.2, 0] } });
  return on(base,
    { hip: [sway * 5, -62], chest: [34 + sway * 14, -204 + 7 * down], head: [58 + sway * 22, -336 + 13 * down], tilt: 2 + 4 * down + sway * 4,
      far: { hand: [120 + 12 * lift, -184 - 62 * lift * strong], bend: -20 - 20 * lift, curl: 0.45 }, tail: base.steph.tail.map((v, i) => v + (i / 6) * (12 * Math.sin(TAU * f - i * 0.5) * strong + sway * 9)),
      face: { brows: [0.6 + 0.5 * accent * hit, 0.6 + 0.5 * accent * hit], open: 0.15 + 0.5 * accent * hit, smile: 0.8 } },
    { chest: [16 - sway * 7, -218 + 2 * down], head: [30 - sway * 12, -350 + 5 * down], tilt: -sway * 2, near: { hand: [46, -166 - 10 * lift * strong] },
      tail: base.carl.tail.map((v, i) => v + (i > 3 ? (i - 3) / 3 : 0) * (22 * Math.exp(-3 * f) * Math.cos(5 * f) * strong) - (i / 6) * sway * 8),
      face: { ears: [0, 18 * (1 - arrive) * strong], brows: [-0.3 + 1.1 * accent * hit, 0.8 + 0.4 * accent * hit], lids: [0.4 - 0.2 * accent * hit, 0.4 - 0.2 * accent * hit] } });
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
    toward = (f, yaw) => ({ yaw: mix(f.yaw, yaw, look * 0.7), gaze: [mix(f.gaze[0], 0.85, look), mix(f.gaze[1], 0, look)] });
  return on(pose,
    { head: [s.head[0], s.head[1] + 13 * dip], tilt: s.tilt + 4 * dip, chest: [s.chest[0], s.chest[1] + 5 * dip], face: { ...toward(s.face, 1), brows: s.face.brows.map((v) => v + 0.5 * tap), ears: s.face.ears.map((v) => v - 7 * tap) } },
    { head: [c.head[0], c.head[1] + 9 * dip], face: { ...toward(c.face, 0.9), ears: [c.face.ears[0], c.face.ears[1] + 16 * tap], brows: [c.face.brows[0], c.face.brows[1] + 0.6 * tap], lids: c.face.lids.map((v) => v - 0.18 * tap) } });
}
const wrap = (t, d) => ((t % d) + d) % d;
function acting(o) {
  const { act, time } = o,
    d = durations[act] ?? durations.idle;
  if (act === 'pitch') return o.still ? pitch({ ...o, time: 0 }) : pitch(o);
  if (act === 'beat') return beat(o);
  if (act === 'tap') return touch(LEAN, { tap: o.still ? 1 : pulse(time, 0, d), look: 0 });
  if (o.still) {
    const s = still[act];
    return typeof s === 'number' ? play(s, once[act] ?? [[0, looped[act](s, o)]]) : s ?? (act === 'broadcast' ? looped.broadcast(700, o) : ACTS[act] ?? LEAN);
  }
  if (act === 'rest') return play(time, REST);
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
      c = Math.sin((TAU * 2 * t) / d - 1.1);
    return on(p, { chest: [82, -164 - 3 * b], head: [132, -268 - 3 * c] }, { chest: [14, -206 - 3 * c], head: [30, -338 - 3 * b] });
  }
  return alive(p, t, d);
}
const ALONE = { steph: { portrait: '384 196 420 420', icon: '404 214 312 312' }, carl: { portrait: '260 222 420 420', icon: '340 240 300 300' } };
const FULL = '0 0 1000 800';
/** Loose things in the air: [x, y, turn, shown, size]. The throw clears Carl's ears, and the bump shakes a few acorns
 * down behind them, clear of both faces. */
export function loose({ act, time, still, who }) {
  const u = (time - 600) / 330;
  if (layered(act)) {
    const t = still ? 260 : time - 1360;
    return [[-2.1, -4.6, 0.55], [-1.1, -6.2, -0.7], [0.5, -6.8, 0.6], [1.5, -5.4, -0.5], [2.5, -4.2, 0.8]].map(([vx, vy, spin]) => {
      // They fall under one gravity and come to rest on the ground.
      const v = vy * 0.115,
        land = (-v + Math.sqrt(v * v + 4 * 0.00098 * 335)) / (2 * 0.00098),
        s = clamp(t, 0, land),
        y = 384 + v * s + 0.00098 * s * s;
      return [510 + vx * 0.125 * s, y, spin * s, t > 0 && t < 1230 && who === 'pair', 0.85 * clamp((1240 - t) / 180)];
    });
  }
  return [[mix(520, 1060, clamp(u)), 420 - 640 * clamp(u) + 330 * clamp(u) ** 2, 520 * clamp(u), act === 'throw' && !still && u > 0 && u < 1 && who !== 'carl', 1]];
}
/** Acts that move an arm behind the body are drawn with a place for it on both sides. */
export const layered = (act) => act === 'chestBump';
// Alone, Steph has no shoulder to lean on, so the paw she would rest there comes back to her chest.
function alone(s) {
  const k = clamp((s.near.hand[0] - 84) / 60);
  return { ...s, near: { ...s.near, hand: blend(s.near.hand, [70, -156], k), bend: mix(s.near.bend, 30, k), curl: mix(s.near.curl, 0.6, k) } };
}
export function stage(o) {
  const act = acting(o);
  if (o.crop === 'full') {
    const pose = touch(act, o);
    return { box: FULL, pose: o.who === 'pair' ? pose : both({ ...alone(pose.steph), x: pose.steph.x - LEAN.steph.x + 545 }, { ...pose.carl, x: pose.carl.x - LEAN.carl.x + 430 }) };
  }
  // Portraits keep their own staging and take the acting from the faces. A calm portrait keeps its own face too.
  const base = o.who !== 'pair' ? SOLO : o.crop === 'icon' ? ICON : PORTRAIT,
    calm = o.act === 'idle' && o.still,
    wear = (w) => (calm ? base[w] : { ...base[w], tilt: base[w].tilt + (act[w].tilt - LEAN[w].tilt) * 0.8, face: act[w].face });
  return { box: o.who === 'pair' ? base.box : ALONE[o.who][o.crop], pose: touch(both(wear('steph'), wear('carl')), o) };
}
