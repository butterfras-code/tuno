// Steph and Carl on the branch in Yard Guard. They are about 25 CSS pixels tall on a phone, so the heads are larger than life,
// the paint is flat and the outline is heavy. Skulls, ears, coats and builds are their own.
import { PAINT } from './design.js';
import { head } from './head.js';
import { parts } from './body.js';
import { blend, f1 } from './ink.js';
import { carl, steph } from './poses.js';

/** How large a figure is in the yard, and where its feet are from the point the game moves: back a little, so the face clears what it holds. */
const SIZE = 0.135,
  BACK = -9,
  BRANCH = 28;
/** The part of the yard a figure can cover, facing right: x, y, width, height. */
export const PERCH = [-67, -50, 116, 84];
const HEAD = { steph: 1.3, carl: 1.34 };
const OUTLINE = 9;
const at = (x, y) => [(x - BACK) / SIZE, (y - BRANCH) / SIZE];

// Steph is all the way over the edge, ears up. Carl sits back on his haunches and lets it fall.
const hold = {
  steph: steph({
    hip: [-40, -66], chest: [52, -166], head: [104, -262], tilt: 10, bow: 26, square: 0.2,
    near: { hand: at(14, 6), bend: 30, curl: 0.5, foot: [-22, -14] },
    far: { hand: at(20, 7), bend: 30, curl: 0.5, foot: [30, -13] },
    tail: [186, 214, 244, 266, 284, 332, 440],
    face: { yaw: 0.9, open: 0.35, smile: 0.95, gaze: [0.35, 0.5], lids: [0, 0], brows: [0.5, 0.7] },
  }),
  carl: carl({
    hip: [-34, -86], chest: [16, -196], head: [48, -290], tilt: 4, square: 0.3,
    near: { hand: at(13, 3), bend: 50, curl: 0.5, foot: [-14, -16] },
    far: { hand: at(20, 4), bend: 50, curl: 0.5, foot: [40, -15] },
    tail: [188, 222, 248, 268, 290, 342, 448],
    face: { yaw: 0.8, smile: 0.1, gaze: [0.3, 0.55], lids: [0.36, 0.4], brows: [0, 0.7] },
  }),
};
const change = (who, more) => (who === 'steph' ? steph : carl)({ ...hold[who], ...more, near: { ...hold[who].near, ...more.near }, far: { ...hold[who].far, ...more.far }, face: { ...hold[who].face, ...more.face } });
const shove = {
  steph: change('steph', { chest: [72, -150], head: [134, -240], tilt: 18, near: { hand: at(24, 12), bend: 10 }, far: { hand: at(29, 11), bend: 10 }, face: { open: 0.9 } }),
  carl: change('carl', { chest: [40, -182], head: [80, -272], tilt: 12, near: { hand: at(23, 10), bend: 10 }, far: { hand: at(28, 9), bend: 10 } }),
};
const braced = {
  steph: change('steph', { hip: [-62, -62], chest: [28, -160], head: [66, -262], tilt: -4, near: { hand: at(19, 7), bend: 10 }, far: { hand: at(26, 5), bend: 10 }, face: { open: 0.1, lids: [0.2, 0.2], brows: [-0.6, -0.4] } }),
  carl: change('carl', { hip: [-56, -82], chest: [-6, -190], head: [16, -290], tilt: -6, near: { hand: at(17, 7), bend: 10 }, far: { hand: at(24, 5), bend: 10 }, face: { lids: [0.5, 0.5] } }),
};
const heave = {
  steph: change('steph', { chest: [84, -160], head: [146, -250], tilt: 16, near: { hand: at(29, 10), bend: 10 }, far: { hand: at(34, 8), bend: 10 }, face: { open: 0.9 } }),
  carl: change('carl', { chest: [52, -186], head: [94, -276], tilt: 10, near: { hand: at(27, 9), bend: 10 }, far: { hand: at(32, 7), bend: 10 }, face: { open: 0.4 } }),
};

/** One of them, in the yard's own units. `reach` runs from 0, holding on, to 1, letting go. `heavy` is a whole limb. */
export function perch(who, reach = 0, heavy = false) {
  const pose = blend((heavy ? braced : hold)[who], (heavy ? heave : shove)[who], reach);
  const look = { C: PAINT[who], id: 'perch-' + who + '-', light: 1, flat: true, W: OUTLINE, lines: '', headphones: false, phones: ['', ''] };
  const body = parts(who, pose, look);
  // The brush keeps its paint. Carl's pale rim is what lifts him off the leaves.
  const { tail } = parts(who, pose, { ...look, flat: false });
  return (
    `<g transform="translate(${BACK} ${BRANCH}) scale(${SIZE})">` +
    tail + body.leg('far') + body.arm('far') + body.trunk + body.leg('near') + body.arm('near') +
    `<g transform="translate(${f1(pose.head[0])} ${f1(pose.head[1])}) rotate(${f1(pose.tilt)}) scale(${HEAD[who]})">${head(who, pose.face, look)}</g>` +
    '</g>'
  );
}
/** The same as a picture of its own, the size of PERCH. */
export function perched(who, reach, heavy) {
  const [x, y, w, h] = PERCH;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}">${perch(who, reach, heavy)}</svg>`;
}
