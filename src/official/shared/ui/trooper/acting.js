// What Trooper does in practice, in the tuner and on the board, as a pose for any moment.
// The host in ../uno/index.js owns the states and their timing. It asks this module the same questions it asks Uno's.
import { LIPS, headPlace, trooper } from './figure.js';
import { bed, napping } from './nap.js';
import { pet } from './pet.js';
import { chips, CONTACT, FULL, hop, ice, QUICK, quick, TOSS } from './treat.js';
import { ease } from './time.js';

const still = {
  down: 0,
  beg: 0,
  blink: 0,
  near: 0,
  far: 0,
  gaze: [0, 0],
  worry: 0,
  mouth: 0,
  teeth: 0,
  lick: 0,
  lickAt: 0.5,
  earN: 0,
  earF: 0,
  head: [0, 0],
  turn: 0,
  bend: 0,
  lean: 0,
  breath: 0,
  wag: 0,
  lift: 0,
  pawN: 0,
  pawF: 0,
};
const alone = { treat: [0, 0, 12, 0], chips: 0, missed: 0 };
const full = (pose) => ({ ...still, ...alone, ...pose });
const between = (a, b, t) => (Array.isArray(b) ? b.map((v, i) => a[i] + (v - a[i]) * t) : a + (b - a) * t);
function blend(a, b, t) {
  if (t >= 1) return b;
  const m = { ...b };
  for (const key in still) m[key] = between(a[key], b[key], t);
  return m;
}

const states = {
  // The music is on his left. He keeps an ear on it.
  rest: full({ gaze: [-7, 0], turn: 2, worry: 0.25, earN: 3, earF: 3 }),
  wag: full({ gaze: [-6, -2], turn: 7, head: [0, -4], mouth: 0.3, earN: -3, earF: -3 }),
  beg: full({ beg: 1, gaze: [-9, -7], turn: 4, head: [-6, -13], worry: 0.9, earN: 11, earF: 10 }),
  happy: full({
    gaze: [0, 0],
    turn: 4,
    head: [0, -8],
    near: 0.24,
    far: 0.24,
    mouth: 0.55,
    earN: -5,
    earF: -5,
  }),
};
export const asleep = full({ down: 1, near: 1, far: 1, head: [-8, 66], turn: -9, earN: -5, earF: -5 });
export const state = (value) => (value === 'sleep' ? asleep : (states[value] ?? states.rest));
// For one still picture: the cube is between his teeth.
export const shown = (value) => (value === 'catch' ? full(ice(CONTACT + 300)) : state(value));

const wagging = (time, size) =>
  size * ease(time / 150) * (1 - ease((time - 1070) / 380)) * Math.sin(time / 82);

// A cube he already has goes down in one gulp when something else needs him.
const gulp = (from, time) => {
  const left = from.treat[3] * (1 - ease(time / 130));
  return left > 0.02 && !from.flying ? { treat: [0, 0, from.treat[2], left] } : alone;
};
// He sinks, his eyes close, and he is curled up. Waking runs the other way.
const settle = (from, t) => ({ ...blend(from, asleep, ease(t / 0.7)), down: between(from.down, 1, ease(t)) });
const rise = (from, to, t) => ({
  ...blend({ ...asleep, down: 0 }, to, ease((t - 0.35) / 0.65)),
  down: from.down * (1 - ease(t / 0.8)),
});
const reach = (from, to, t, wake) => (wake ? rise(from, to, t) : blend(from, to, ease(t)));

// The quiet minute. While someone presses on him he leans into the hand instead.
const flat = ({ look, headAt, headTurn, bend, lean, breath, wag }) =>
  full({
    gaze: look.gaze,
    near: look.blink[0],
    far: look.blink[1],
    worry: look.worry,
    mouth: look.mouth,
    teeth: look.teeth,
    lick: look.lick,
    lickAt: look.lickAt,
    earN: look.earN,
    earF: look.earF,
    head: headAt,
    turn: headTurn,
    bend,
    lean,
    breath,
    wag,
  });
function idle(from, wake) {
  const dog = pet();
  let seen = 0,
    hand = null;
  return {
    end: Infinity,
    at(time) {
      // A page that was hidden picks up where it left off.
      const ms = Math.min(120, Math.max(0, time - seen)),
        n = Math.ceil(ms / 12);
      seen = Math.max(seen, time);
      for (let i = 0; i < n; i++) dog.step(ms / n, hand);
      return { pose: { ...reach(from, flat(dog.pose()), time / 900, wake), ...gulp(from, time) }, flight: -1 };
    },
    /** A point on the drawing while a hand is on him, otherwise null. */
    touch(point, first) {
      hand = point && [point.x, point.y];
      if (hand && first) dog.tap(hand);
      return Boolean(hand && dog.touching(hand));
    },
  };
}

// One performance. at(time) -> { pose, flight }. flight is 0..1 while his treat is in the air, otherwise -1.
export function perform({ value, from, duration, reward, contact, lead, quiet, long, carry }) {
  if (carry) {
    // He finishes the cube he just caught, and then smiles.
    const over = Math.max(0, carry.end - carry.offset),
      last = carry.at(carry.end).pose;
    return {
      end: over + 390,
      at(time) {
        if (time < over) return carry.at(time + carry.offset);
        return { pose: blend(last, state('happy'), ease((time - over) / 390)), flight: -1 };
      },
    };
  }
  const wake = from.down > 0.001;
  if (value === 'idle') return idle(from, wake);
  if (value === 'sleep')
    return {
      end: duration,
      at: (time) => ({ pose: { ...settle(from, time / duration), ...gulp(from, time) }, flight: -1 }),
    };
  if (value === 'catch') {
    const base = lead ? state('beg') : from;
    const film = (t) => {
      if (long) return full({ ...ice(t), missed: t });
      const { pose, next, mix } = quick(t);
      return next ? blend(full(pose), full(next), mix) : full(pose);
    };
    return {
      end: lead + contact + (long ? FULL : QUICK) - CONTACT,
      contact: lead + contact,
      at(time) {
        if (time < lead)
          return { pose: { ...reach(from, base, time / lead, wake), ...gulp(from, time) }, flight: -1 };
        const ms = time - lead,
          flight = Math.min(1, ms / contact),
          flying = flight < 1;
        const pose = film(flying ? TOSS + flight * (CONTACT - TOSS) : CONTACT + ms - contact);
        if (wake && !lead) return { pose: { ...rise(from, pose, ms / 420), flying }, flight };
        return { pose: { ...blend(base, pose, ease(ms / 190)), flying }, flight };
      },
    };
  }
  const keen = value === 'beg' && !quiet,
    size = { wag: 9, beg: 10, happy: 11 }[value] ?? 4;
  return {
    end: Math.max(duration, quiet ? 0 : 1450),
    at(time) {
      let to = state(value);
      if (!quiet) to = { ...to, wag: wagging(time, size), breath: 0.5 - 0.5 * Math.cos((time / 1450) * 2 * Math.PI) };
      if (keen) {
        const { air, lift, pawN, pawF, ears } = hop(time, [190, 730]);
        to = {
          ...to,
          lift,
          pawN,
          pawF,
          head: [to.head[0] + 5 * air, to.head[1] - 9 * ears],
          earN: to.earN + 13 * ears,
          earF: to.earF + 11 * ears,
        };
      }
      return { pose: { ...reach(from, to, time / duration, wake), ...gulp(from, time) }, flight: -1 };
    },
  };
}

// ---- where his lips are, so a treat from anywhere on the page can find them
const place = (p) =>
  headPlace({ headAt: p.head, headTurn: p.turn, bend: p.bend, lean: p.lean, breath: p.breath, beg: p.lift });
export function headMatrix(pose) {
  const { lean, stretch, x, y, turn } = place(pose);
  return new DOMMatrix()
    .translate(430, 940)
    .rotate(lean)
    .scale(1, stretch)
    .translate(-430, -940)
    .translate(x, y)
    .translate(60, 130)
    .rotate(turn)
    .translate(-60, -130);
}
export const biteMatrix = (pose) => headMatrix(pose).translate(...LIPS);
const ARC = 190;
// With no starting point on the page, it is tossed in from the left.
export function aim(pose, flight, source) {
  if (flight < 0 || flight >= 1) return pose;
  const left = 1 - flight,
    local = (source ?? new DOMPoint(-460, 420)).matrixTransform(biteMatrix(pose).inverse());
  const [, , turn, size] = pose.treat;
  return { ...pose, treat: [left * local.x, left * local.y - 4 * left * flight * ARC, turn, size] };
}
// The starting point that puts the cube exactly at `center` at this moment of the flight.
export function origin(pose, flight, center) {
  const matrix = biteMatrix(pose),
    local = center.matrixTransform(matrix.inverse()),
    left = 1 - flight;
  return new DOMPoint(local.x / left, (local.y + 4 * left * flight * ARC) / left).matrixTransform(matrix);
}

// ---- the drawing
export const NECK = '60px 130px';
export const FRAME = { practice: '-305 -215 1310 1310', bed: '-385 -210 1430 1430' };
const inside = (svg) => svg.slice(svg.indexOf('\n') + 1, -6);
const sitting = (p) => {
  const { x, y } = place(p);
  return inside(
    trooper({
      look: {
        gaze: p.gaze,
        blink: [Math.max(p.near, p.blink), Math.max(p.far, p.blink)],
        worry: p.worry,
        mouth: p.mouth,
        teeth: p.teeth,
        lick: p.lick,
        lickAt: p.lickAt,
        earN: p.earN,
        earF: p.earF,
      },
      headAt: p.head,
      headTurn: p.turn,
      bend: p.bend,
      lean: p.lean,
      breath: p.breath,
      wag: p.wag,
      beg: p.lift,
      tap: [
        { lift: p.pawF, up: 1 },
        { lift: p.pawN, up: 1 },
      ],
      treat: p.treat,
      crumbs: chips(p.chips, p.missed, [x + LIPS[0], y + LIPS[1]]),
    }),
  );
};
// Sitting and curled up are two drawings. One takes over from the other in a few frames, at the lowest point of the
// crouch, where they are the same height. Each keeps its place while it is out of sight, so only the visible one is redrawn.
let seated = sitting(state('rest')),
  curled = napping();
const layer = (body, seen, flatten) =>
  `<g display="${seen > 0 ? 'inline' : 'none'}" opacity="${seen.toFixed(3)}" transform="translate(0 1000) scale(1 ${flatten.toFixed(4)}) translate(0 -1000)">${body}</g>`;
export function picture(pose, frame, cushion = '') {
  const d = pose.down,
    up = 1 - ease((d - 0.53) / 0.08),
    lying = ease((d - 0.46) / 0.07);
  if (up > 0) seated = sitting(pose);
  if (lying > 0) curled = napping({ breath: pose.breath, nose: -16 * (1 - ease((d - 0.4) / 0.6)) });
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" data-drawing="trooper/companion" viewBox="${frame}" role="img"><title>Trooper</title>\n${cushion}` +
    layer(seated, up, 1 - 0.34 * ease(d / 0.56)) +
    layer(curled, lying, 1 + 0.14 * (1 - ease((d - 0.45) / 0.55))) +
    '</svg>'
  );
}
export { bed as cushion };
