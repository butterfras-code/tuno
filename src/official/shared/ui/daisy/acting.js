// What Daisy does in practice, in the tuner and on the board, as a pose for any moment.
// The host in ../uno/index.js owns the states, ../storybook/napper.js owns the order and timing, and this is how she looks doing it.
// She is a tomboy with her own opinions: level eyes, a closed mouth, and very large ears that say most of it.
import { bump, CHEW, full, napper, span } from '../storybook/napper.js';
import { toss } from '../storybook/shared.js';
import { back } from './bed.js';
import { daisy, HEAD, headPlace } from './figure.js';

// `gaze`, `head` and `ears` are written for a dog facing left. The figure turns them round when she faces right.
const states = {
  rest: full({ gaze: [-4, 1] }),
  wag: full({ gaze: [-4, -1], head: [-4, -8, 3], ear: 5, brow: 3, mouth: 0.3, tongue: 0.25 }),
  // She offers a paw, and cocks her head as if it were your idea.
  beg: full({ beg: 1, gaze: [-5, -4], head: [2, -6, 8], ear: 7, brow: 5 }),
  happy: full({ gaze: [-1, 0], head: [-2, -8, 4], ear: -9, brow: 3, mouth: 0.72, tongue: 1 }),
};
// Slow, even breaths on the board. One ear stays on duty and turns toward a sound now and then.
const BREATH = 3700,
  EAR = 5 * BREATH;
const dozing = (t) => ({
  breath: Math.sin((t / BREATH) * 2 * Math.PI),
  ear: t < BREATH ? 0 : 10 * bump(t % EAR, 1800, 2020) + 7 * bump(t % EAR, 2090, 2300),
});

// ---- catching. `ms` counts from the moment the biscuit reaches her mouth. One snap, a few chews, and a grin.
function bite(ms) {
  const shut = span(ms, 0, 80),
    chew = span(ms, 320, 400) * (1 - span(ms, 700, 860)) * (0.5 - 0.5 * Math.cos(((ms - 160) / 180) * 2 * Math.PI)),
    done = span(ms, 640, CHEW);
  return full({
    beg: 1 - span(ms, 240, 740),
    gaze: [-5 + 4 * shut, -4 * (1 - shut)],
    head: [-6 * (1 - shut), -8 + 16 * bump(ms, 0, 230) + 4 * chew, 11 - 8 * shut - 2 * chew],
    ear: 7 - 22 * bump(ms, 0, 300) - 12 * done,
    brow: 4,
    mouth: 0.95 - 0.72 * shut - 0.19 * span(ms, 260, 340) + 0.16 * chew + 0.6 * done,
    tongue: 0.9 * done,
    treat: [0, 0, -6 * shut, ms >= CHEW ? 0 : 1 - span(ms, 240, 340)],
  });
}
// Her eyes and ears lock onto it, and she opens just before it lands.
const reaching = (flight) =>
  full({
    ...states.beg,
    mouth: 0.95 * span(flight, 0.35, 0.9),
    head: [2 - 8 * span(flight, 0.2, 0.9), -6 - 2 * span(flight, 0.2, 0.9), 8 + 3 * span(flight, 0.2, 0.9)],
    treat: [0, 0, 0, 1],
  });

const { asleep, state, shown, perform } = napper({
  states,
  bite,
  reaching,
  dozing,
  // Her flamingo is under her chin, a little ahead of her.
  look: { gaze: [-4, 7], head: [0, 14, -9] },
});
export { asleep, state, shown, perform };

// Where her lips are, so a treat from anywhere on the page can find them.
const matrices = (left) => {
  const headMatrix = (pose) => {
    const [x, y, turn] = headPlace(pose, left);
    return new DOMMatrix().translate(x, y).rotate(turn).scale(HEAD.scale).translate(-HEAD.middle[0], -HEAD.middle[1]);
  };
  const biteMatrix = (pose) => headMatrix(pose).translate(...HEAD.lips(headPlace(pose, left)[3])).scale(HEAD.treat);
  // With no starting point on the page, it is tossed in from in front of her.
  return { headMatrix, biteMatrix, ...toss(biteMatrix, 190, left ? [-420, 330] : [1410, -330]) };
};
const svg = (frame, art) =>
  `<svg xmlns="http://www.w3.org/2000/svg" data-drawing="daisy/companion" viewBox="${frame}" role="img"><title>Daisy</title>\n${art}</svg>`;
const strokes = (art) => `<g stroke-linejoin="round" stroke-linecap="round">${art}</g>`;

/** Her bed. The near half of its rim is drawn over her, so `picture` adds that at the same strength. */
export const cushion = (opacity = 1) => `<g id="daisy-bed" opacity="${opacity}">${back}</g>`;
export const bedOnly = true;
// Where a nod turns, at the base of her skull. Her head is mirrored when she faces left.
export const NECK = '370px 960px';
export const FRAME = { practice: '-190 -560 1640 1640', bed: '-190 -560 1640 1640' };
export const { headMatrix, biteMatrix, aim, origin } = matrices(false);
export const picture = (pose, frame, bed = '') =>
  svg(frame, bed + strokes(daisy(pose, { bed: bed && bed.match(/opacity="([^"]*)"/)[1], withToy: true })));

/** Where the page has no bed she sits facing left, toward the music. */
export const seated = {
  FRAME: { practice: '-370 20 1400 1400', bed: '-370 20 1400 1400' },
  NECK: '430px 960px',
  bedOnly,
  asleep,
  state,
  shown,
  perform,
  ...matrices(true),
  picture: (pose, frame) => svg(frame, strokes(daisy(pose, { left: true }))),
};
/** Daisy asleep on her bed, as one still picture. */
export const napping = () => picture(asleep, FRAME.bed, cushion());
