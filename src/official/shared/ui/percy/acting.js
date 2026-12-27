// What Percy does in practice, in the tuner and on the board, as a pose for any moment.
// The host in ../uno/index.js owns the states, ../storybook/napper.js owns the order and timing, and this is how he looks doing it.
import { bump, CHEW, full, napper, span } from '../storybook/napper.js';
import { toss } from '../storybook/shared.js';
import { bed, headPlace, LIPS, paint, percy } from './figure.js';

const states = {
  // The music is on his left.
  rest: full({ gaze: [-5, 1] }),
  wag: full({ gaze: [-5, -2], head: [0, -6, 4], brow: 3, mouth: 0.22, tongue: 0.3 }),
  // He offers a paw.
  beg: full({ beg: 1, gaze: [-5, -5], head: [-4, -10, 7], brow: 6, ear: 2 }),
  happy: full({ gaze: [0, 0], head: [0, -8, 5], brow: 4, mouth: 0.62, tongue: 1 }),
};
// Slow, even breaths on the board, with an ear that hears something now and then.
const BREATH = 3300,
  EAR = 5 * BREATH;
const dozing = (t) => ({
  breath: (1 - Math.cos((t / BREATH) * 2 * Math.PI)) / 2,
  ear: t < BREATH ? 0 : 9 * bump(t % EAR, 1800, 1980) + 6 * bump(t % EAR, 2050, 2230),
});

// ---- catching. `ms` counts from the moment the biscuit reaches his mouth.
function bite(ms) {
  const shut = span(ms, 0, 90),
    chew = span(ms, 340, 420) * (1 - span(ms, 700, 860)) * (0.5 - 0.5 * Math.cos(((ms - 170) / 190) * 2 * Math.PI)),
    done = span(ms, 620, CHEW);
  return full({
    beg: 1 - span(ms, 260, 760),
    gaze: [-5 * (1 - shut), -4 * (1 - shut)],
    head: [-4 * (1 - shut), -10 + 14 * bump(ms, 0, 240) + 3 * chew, 7 - 3 * shut - 2 * chew],
    brow: 4,
    mouth: 1 - 0.8 * shut + 0.12 * bump(ms, 150, 270) - 0.2 * span(ms, 270, 360) + 0.1 * chew + 0.4 * done,
    tongue: 0.7 * done,
    treat: [0, 0, -8 * shut, ms >= CHEW ? 0 : 1 - span(ms, 250, 350)],
  });
}
// He watches it come and opens wide just before it lands.
const reaching = (flight) =>
  full({
    ...states.beg,
    mouth: span(flight, 0.3, 0.88),
    head: [-4, -10 - 4 * span(flight, 0.2, 0.9), 7 + 3 * span(flight, 0.2, 0.9)],
    treat: [0, 0, 0, 1],
  });

// He looks at his pig before he lies down with it.
export const { asleep, state, shown, perform } = napper({
  states,
  bite,
  reaching,
  dozing,
  look: { gaze: [-5, 6], head: [0, 6, -11] },
});

// ---- where his lips are, so a treat from anywhere on the page can find them
export function headMatrix(pose) {
  const [x, y, turn, size] = headPlace(pose);
  return new DOMMatrix().translate(x, y).rotate(turn).scale(size);
}
export const biteMatrix = (pose) => headMatrix(pose).translate(...LIPS);
// With no starting point on the page, it is tossed in from the left.
export const { aim, origin } = toss(biteMatrix, 190, [120, -560]);

// ---- the drawing
export const NECK = '60px 120px';
export const FRAME = { practice: '215 -1185 1300 1300', bed: '-105 -1290 1530 1530' };
export const cushion = bed;
export const bedOnly = true;
export function picture(pose, frame, cushion = '') {
  // His pig is beside him in the wide view, where he can lie down.
  const toy = frame === FRAME.bed ? 1 : 0;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" data-drawing="percy/companion" viewBox="${frame}" role="img"><title>Percy</title>\n` +
    `<defs>${paint}</defs>${cushion}<g stroke-linejoin="round" stroke-linecap="round">${percy(pose, toy)}</g></svg>`
  );
}
/** Percy asleep on his bed, as one still picture. */
export const napping = () => picture(asleep, FRAME.bed, bed());
