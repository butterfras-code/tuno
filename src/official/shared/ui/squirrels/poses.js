// Poses are plain numbers, so any two can be blended. x runs forward from the hips, y is 0 on the ground and minus above it.
// Hands and feet are targets for wrists and heels. Tail angles are for each of its seven bones, where 180 is
// straight back, 270 is up and 360 is forward. They never wrap, so a blend cannot twist the tail.
const merge = (a, b) => {
  const out = { ...a };
  for (const k in b) out[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) ? merge(a[k] ?? {}, b[k]) : b[k];
  return out;
};
export { merge };
const face = { yaw: 1, open: 0, smile: 0.4, gaze: [0, 0], lids: [0, 0], under: [0, 0], brows: [0, 0], tilts: [0, 0], ears: [0, 0], pupil: 1, happy: 0 };
export const BASE = {
  steph: {
    x: 0, y: 0, hip: [0, -62], chest: [30, -204], head: [58, -334], tilt: 0, bow: 20, square: 0.25, puff: 1,
    near: { hand: [66, -158], bend: 0, curl: 0.75, fan: 0.05, foot: [8, -14], sole: 0, elbow: 1 },
    far: { hand: [96, -170], bend: 0, curl: 0.75, fan: 0.05, foot: [44, -13], sole: 0, elbow: 1 },
    tail: [192, 222, 245, 264, 282, 337, 447],
    face: { ...face, smile: 0.7, lids: [0.02, 0.1], brows: [0.3, 0.8], tilts: [-0.1, -0.2] },
  },
  carl: {
    x: 0, y: 0, hip: [0, -84], chest: [16, -218], head: [30, -350], tilt: 0, bow: 18, square: 0.35, puff: 1,
    near: { hand: [46, -168], bend: 58, curl: 0.5, fan: 0.06, foot: [14, -16], sole: 0, elbow: 1 },
    far: { hand: [108, -178], bend: 62, curl: 0.5, fan: 0.06, foot: [56, -15], sole: 0, elbow: 1 },
    tail: [195, 231, 250, 266, 287, 341, 449],
    face: { ...face, smile: 0.05, lids: [0.3, 0.33], under: [0.14, 0.14], brows: [0.15, 0.85], tilts: [0.1, -0.15] },
  },
};
export const steph = (p = {}) => merge(BASE.steph, p);
export const carl = (p = {}) => merge(BASE.carl, p);
// The pair at ease: a paw on his arm, a little air between their faces, and room for whoever just walked in.
export const TOGETHER = {
  steph: steph({ x: 342, chest: [78, -198], head: [68, -337], tilt: 3, near: { hand: [88, -144], bend: 45, curl: 0.5, fan: 0.06, elbow: 1 }, far: { hand: [223, -212], bend: 36, curl: 0.32, fan: 0.08, elbow: 1 },
    tail: [191, 224, 242, 267, 283, 336, 445], face: { yaw: 0.42, open: 0.42, smile: 0.95, gaze: [0.12, 0], brows: [0.6, 0.8] } }),
  carl: carl({ x: 666, tilt: 1, head: [24, -351], far: { hand: [94, -156] }, face: { yaw: 0.3, gaze: [0.9, 0.05], smile: 0.12 } }),
};

// Portraits have their own staging: heads close together and both tails lifted into a frame behind them.
export const PORTRAIT = {
  box: '152 172 590 590',
  steph: merge(TOGETHER.steph, { x: 300, chest: [74, -198], head: [84, -334], tilt: 5, far: { hand: [204,-203], bend: 62 }, tail: [201, 235, 248, 265, 282, 329, 439], puff: 1 }),
  carl: merge(TOGETHER.carl, { x: 604, tilt: 3, tail: [200, 239, 252, 269, 287, 333, 440] }),
};
export const ICON = {
  box: '228 235 438 438',
  steph: merge(PORTRAIT.steph, { x: 256, head: [104, -318], tilt: 8, tail: [201, 235, 247, 269, 287, 344, 435], face: { yaw: 0.5, open: 0.55, gaze: [0.3, 0] } }),
  carl: merge(PORTRAIT.carl, { x: 584, head: [40, -372], face: { yaw: 0.3 } }),
};
export const SOLO = {
  steph: merge(steph({ x: 500 }), { near: { hand: [70, -150] }, far: { hand: [98, -160] }, face: { yaw: 0.6, open: 0.4, smile: 0.9 } }),
  carl: merge(carl({ x: 520 }), { face: { gaze: [0.8, 0] } }),
};
