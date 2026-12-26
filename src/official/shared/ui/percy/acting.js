// What Percy does in practice, in the tuner and on the board, as a pose for any moment.
// The host in ../uno/index.js owns the states and their timing. It asks this module the same questions it asks Uno's.
import { finish, toss } from '../storybook/shared.js';
import { bed, headPlace, LIPS, paint, percy } from './figure.js';

const clamp = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x);
const ease = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
const span = (t, a, b) => ease((t - a) / (b - a));
const bump = (t, a, b) => (t <= a || t >= b ? 0 : Math.sin((Math.PI * (t - a)) / (b - a)));

// `down` runs evenly from sitting to lying, and `nap` from head up to asleep on his pig. The figure eases them itself.
const still = {
  beg: 0,
  blink: 0,
  gaze: [0, 0],
  brow: 0,
  ear: 0,
  mouth: 0,
  tongue: 0,
  head: [0, 0, 0],
  breath: 0,
  wag: 0,
  swing: 0,
  squash: 0,
};
const full = (pose) => ({ down: 0, nap: 0, ...still, treat: [0, 0, 0, 0], ...pose });
const between = (a, b, t) => (Array.isArray(b) ? b.map((v, i) => a[i] + (v - a[i]) * t) : a + (b - a) * t);
// His face, paw and tail. His body goes up and down on its own timing.
function blend(a, b, t) {
  if (t >= 1) return b;
  const m = { ...b };
  for (const key in still) m[key] = between(a[key], b[key], t);
  return m;
}

const states = {
  // The music is on his left.
  rest: full({ gaze: [-5, 1] }),
  wag: full({ gaze: [-5, -2], head: [0, -6, 4], brow: 3, mouth: 0.22, tongue: 0.3 }),
  // He offers a paw.
  beg: full({ beg: 1, gaze: [-5, -5], head: [-4, -10, 7], brow: 6, ear: 2 }),
  happy: full({ gaze: [0, 0], head: [0, -8, 5], brow: 4, mouth: 0.62, tongue: 1 }),
};
export const asleep = full({ down: 1, nap: 1, blink: 1 });
export const state = (value) => (value === 'sleep' || value === 'idle' ? asleep : (states[value] ?? states.rest));
// For one still picture: the biscuit is between his teeth.
export const shown = (value) => (value === 'catch' ? bite(200) : state(value));

// A biscuit he already has goes down in one gulp when something else needs him.
const gulp = (from, time) => {
  const left = from.treat[3] * (1 - ease(time / 130));
  return { treat: left > 0.02 && !from.flying ? [0, 0, from.treat[2], left] : [0, 0, 0, 0] };
};
// The tag lags behind his chest, then settles.
const ring = (t, at, size) => (t < at ? 0 : size * Math.exp(-(t - at) * 0.0026) * Math.sin((t - at) * 0.009));

// ---- lying down for a nap. He looks at his pig, walks his paws out, lies down, and lowers his head onto it.
const DOWN = 2500,
  LOOK = 500,
  NOD_OFF = 3200;
function settle(from) {
  const walk = DOWN * (1 - from.down),
    // His paw is back on the floor and his eyes are on the pig before he starts.
    first = LOOK * Math.min(1, 1 - from.down + from.beg),
    lying = first + walk,
    rest = lying + 550 * (1 - from.nap);
  return {
    end: Math.max(400, rest + NOD_OFF * (1 - from.nap)),
    at(t) {
      const down = from.down + (1 - from.down) * clamp((t - first) / (walk || 1)),
        nap = from.nap + (1 - from.nap) * ease((t - rest) / 1300),
        s = t - rest,
        look = (1 - from.nap) * ease(t / 400) * (1 - span(s, -100, 600)),
        blink = from.nap < 1 ? Math.max(0.35 * span(s, -400, 200), span(s, 500, 1500), bump(s, -450, -230)) : 1;
      const to = full({
        down,
        nap,
        blink,
        gaze: [-5 * look, 6 * look],
        head: [0, 6 * look + 6 * bump(s, 950, 1450) * (1 - from.nap), -11 * look * (1 - down)],
        // One long sigh as he settles.
        breath: 1.3 * bump(s, 1150, NOD_OFF) * (1 - from.nap),
        squash: (0.9 * bump(s, 1000, 1500) + 0.35 * span(s, 1100, 1600)) * (1 - from.nap) + from.squash * from.nap,
        swing: (ring(t, first + walk * 0.76, -12) + ring(s, 900, 8)) * (1 - from.nap),
      });
      return { ...blend(from, to, ease(t / 380)), down, nap, ...gulp(from, t) };
    },
  };
}
// Slow, even breaths on the board, with an ear that hears something now and then.
const BREATH = 3300,
  EAR = 5 * BREATH;
const dozing = (t) => ({
  breath: (1 - Math.cos((t / BREATH) * 2 * Math.PI)) / 2,
  ear: t < BREATH ? 0 : 9 * bump(t % EAR, 1800, 1980) + 6 * bump(t % EAR, 2050, 2230),
});

// Getting up runs the other way and quicker: eyes, head, then his chest comes up over his paws.
const UP = 1500;
function rise(from, to, t, length) {
  const lift = from.nap > 0 ? 0.36 : 0;
  return {
    ...blend(from, to, span(t, length * (lift - 0.06), length)),
    blink: between(from.blink, to.blink, ease(t / (length * 0.28))),
    nap: from.nap * (1 - ease(t / (length * 0.45))),
    down: from.down * (1 - clamp((t - length * lift) / (length * (1 - lift)))),
  };
}

// ---- catching. `ms` counts from the moment the biscuit reaches his mouth.
const CHEW = 1000;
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

const thump = (time) => 1.1 * ease(time / 150) * (1 - ease((time - 1070) / 380)) * (0.5 - 0.5 * Math.cos(time / 88));

// One performance. at(time) -> { pose, flight }. flight is 0..1 while his treat is in the air, otherwise -1.
export function perform({ value, from, duration, contact, lead, quiet, carry }) {
  if (carry) return finish(carry, (last, t) => blend(last, states.happy, ease(t)));
  const wake = from.down > 0.001 || from.nap > 0.001,
    // A short way up takes less time.
    up = UP * Math.max(0.35, from.down);
  if (value === 'sleep' || value === 'idle') {
    const nap = settle(from);
    if (value === 'sleep') return { end: nap.end, at: (time) => ({ pose: nap.at(Math.min(time, nap.end)), flight: -1 }) };
    return {
      end: Infinity,
      at(time) {
        const pose = nap.at(Math.min(time, nap.end));
        return { pose: time > nap.end ? { ...pose, ...dozing(time - nap.end) } : pose, flight: -1 };
      },
    };
  }
  if (value === 'catch') {
    // Tapped awake, he sits up before the biscuit is thrown. A treat from the page keeps the page's timing.
    const ready = lead && wake ? Math.max(lead, up * 0.8) : lead,
      base = lead ? states.beg : from;
    return {
      end: ready + contact + CHEW,
      contact: ready + contact,
      at(time) {
        if (time < ready) {
          const pose = wake ? rise(from, base, time, ready) : blend(from, base, ease(time / ready));
          return { pose: { ...pose, ...gulp(from, time) }, flight: -1 };
        }
        const ms = time - ready,
          flight = Math.min(1, ms / contact),
          flying = flight < 1,
          pose = flying ? reaching(flight) : bite(ms - contact);
        if (wake && !lead) return { pose: { ...rise(from, pose, ms, 420), treat: pose.treat, flying }, flight };
        return { pose: { ...blend(base, pose, ease(ms / 190)), flying }, flight };
      },
    };
  }
  const length = wake ? Math.max(duration, up) : duration;
  return {
    end: Math.max(length, quiet ? 0 : 1450),
    at(time) {
      let to = state(value);
      if (!quiet) to = { ...to, wag: thump(time), breath: 0.35 * (0.5 - 0.5 * Math.cos((time / 1450) * 2 * Math.PI)) };
      const pose = wake ? rise(from, to, time, length) : blend(from, to, ease(time / length));
      return { pose: { ...pose, ...gulp(from, time) }, flight: -1 };
    },
  };
}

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
