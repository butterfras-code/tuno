// What Uno does in practice, in the tuner and on the board, as a pose for any moment.
// The host owns the six states and their timing. These functions only answer "where is he now?"
import { catchPose, expression } from '../motion.js';
import { caught, CATCH, CONTACT } from './catch.js';
import { headPlace, uno } from './figure.js';
import { minute } from './minute.js';
import { quick, QUICK } from './quick.js';

const clamp = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x);
const ease = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
const still = {
  down: 0,
  beg: 0,
  chin: 0,
  hold: 0,
  lean: 0,
  breath: 0,
  head: 0,
  headX: 0,
  headY: 0,
  mouth: 0,
  blink: 0,
  earL: 0,
  earR: 0,
  browL: 0,
  browR: 0,
  tag: 0,
  tail: 3,
  turn: 0,
  press: [0, 0],
  gaze: [0, 0],
  liftL: [0, 0],
  liftR: [0, 0],
};
const alone = { treat: [0, 0, 0, 0], crumbs: [0, 0, 0, 0], eaten: 0 };
const full = (pose) => ({ ...still, ...alone, ...pose });
const between = (a, b, t) => (Array.isArray(b) ? b.map((v, i) => a[i] + (v - a[i]) * t) : a + (b - a) * t);
export function blend(a, b, t) {
  if (t >= 1) return b;
  const m = { ...b };
  for (const key in still) m[key] = between(a[key], b[key], t);
  return m;
}

// The app's motion channels, read as this drawing's pose.
const fromApp = (m) => {
  const joy = Math.max(m.smile, m.jaw);
  return full({
    turn: 1 - m.smile,
    beg: m.beg,
    head: m.angle * 0.75,
    headY: 10 * (1 - joy) - 14 * m.up,
    gaze: [-7 * (1 - m.smile), m.gy * 2 - 2],
    earR: -2.6 * m.earL,
    earL: -1.2 * m.earR,
    browL: 4 * m.interest + 3 * m.joy,
    browR: 7 * m.interest + 3 * m.joy,
    blink: m.blink < 0.15 ? 0 : m.blink,
    mouth: joy,
    tail: 8 - 30 * m.wag,
    tag: m.tag,
  });
};
export const asleep = full({ ...minute(42), breath: 0, earR: 4 });
export const state = (value, t = 1) =>
  value === 'sleep' || value === 'idle' ? asleep : fromApp(expression(value, t));

// Lying down he lowers his body first, then his chin, then his eyes close.
export function settle(from, t) {
  const m = blend(from, asleep, ease(t)),
    shuffle = Math.sin(Math.PI * clamp(t / 0.6)) * (1 - from.down);
  m.beg = from.beg * (1 - ease(t / 0.4));
  m.down = between(from.down, 1, ease(t / 0.74));
  m.chin = between(from.chin, asleep.chin, ease((t - 0.44) / 0.56));
  m.blink = between(from.blink, 1, ease((t - 0.5) / 0.35));
  m.headY += 14 * shuffle;
  m.liftL = [-10 * shuffle, -30 * shuffle];
  return m;
}
// Getting up runs the other way: eyes, chin, then his weight comes back onto his forelegs.
export function rise(from, to, t) {
  const m = blend(from, to, ease(t)),
    push = Math.sin(Math.PI * clamp((t - 0.35) / 0.6)) * from.down;
  m.blink = between(from.blink, to.blink, ease(t / 0.32));
  m.chin = between(from.chin, to.chin, ease(t / 0.5));
  m.down = between(from.down, to.down, ease((t - 0.26) / 0.74));
  m.beg = between(from.beg, to.beg, ease((t - 0.7) / 0.3));
  m.headY += 12 * push;
  m.liftL = [-10 * push, -30 * push];
  return m;
}
const WAG = 1070;
export const wagging = (time) =>
  ease(time / 150) * (0.47 - 0.43 * Math.cos(time * 0.014)) * (1 - ease((time - WAG) / 380));

// A biscuit he already has goes down in one quick gulp when something else needs him.
const gulp = (from, time) => {
  const left = from.treat[3] * (1 - ease(time / 130));
  return left > 0.02 && !from.flying ? { treat: [0, 0, from.treat[2], left], eaten: from.eaten } : alone;
};

// One performance. `at(time)` is pure, so a theme change or an interruption can ask again.
//   at -> { pose, flight }   flight is 0..1 while a biscuit is in the air, otherwise -1.
export function perform({ value, from, duration, reward, contact, lead, raised, quiet, long, carry }) {
  if (carry) {
    // He keeps the biscuit he just caught, finishes it, and then smiles.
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
  if (value === 'idle') {
    // Start the minute where he already is, so nothing jumps.
    const start = from.down > 0.5 ? 40 : 0;
    return {
      end: Infinity,
      at(time) {
        const pose = full(minute(start + time / 1000));
        return { pose: { ...blend(from, pose, ease(time / 900)), ...gulp(from, time) }, flight: -1 };
      },
    };
  }
  if (value === 'sleep')
    return {
      end: duration,
      at: (time) => ({ pose: { ...settle(from, time / duration), ...gulp(from, time) }, flight: -1 }),
    };
  if (value === 'catch') {
    const base = lead ? state('beg') : from;
    const story = long ? caught : quick;
    return {
      end: lead + contact + (long ? CATCH : QUICK) - CONTACT,
      contact: lead + contact,
      at(time) {
        if (time < lead) {
          const pose = wake ? rise(from, base, time / lead) : blend(from, base, ease(time / lead));
          return { pose: { ...pose, ...gulp(from, time) }, flight: -1 };
        }
        const ms = time - lead,
          flight = Math.min(1, ms / contact);
        const pose = full(story(ms < contact ? flight * CONTACT : CONTACT + ms - contact, raised, catchPose));
        if (wake && !lead) {
          const up = rise(from, pose, ms / 420);
          return { pose: { ...up, flying: flight < 1 }, flight };
        }
        return { pose: { ...blend(base, pose, ease(ms / 190)), flying: flight < 1 }, flight };
      },
    };
  }
  return {
    end: Math.max(duration, quiet ? 0 : 1450),
    at(time) {
      const t = time / duration,
        to = state(value, clamp(t));
      if (!quiet) to.tail -= 30 * wagging(time);
      const pose = wake ? rise(from, to, t) : blend(from, to, ease(t));
      return { pose: { ...pose, ...gulp(from, time) }, flight: -1 };
    },
  };
}

// Listening in the Tuner he faces us and tips his head the way the pitch leans.
// `cents` leans from -50 to 50, `glad` is 1 when it is in tune and `amount` is how much of this he shows.
// Lying down or sitting pretty comes first, and a biscuit in his mouth keeps his mouth.
export function listen(pose, { cents, glad, amount }) {
  const t = amount * (1 - pose.down) * (1 - pose.beg);
  if (t <= 0.001) return pose;
  const b = Math.max(-50, Math.min(50, cents)),
    chewing = pose.treat[3] > 0 || pose.flying,
    mixed = (open, tuned) => between(open, tuned, glad);
  const facing = {
    ...pose,
    turn: 0,
    gaze: mixed([(b / 50) * 4, -4], [0, -3]),
    head: 9 + b * 0.58,
    headX: b * 0.5,
    headY: 0,
    earL: mixed(b * 0.22, 9),
    earR: mixed(b * 0.22, -9),
    browL: mixed(5 + b * 0.05, 11),
    browR: mixed(5 - b * 0.05, 11),
    mouth: chewing ? pose.mouth : mixed(0.36, 1),
    tag: -b * 0.2,
  };
  return blend(pose, facing, t);
}

// For one still picture: sitting tall with the biscuit he just caught.
export const shown = (value) =>
  value === 'catch' ? full(quick(CONTACT + 1650, 1, catchPose)) : state(value);

// The path from the drawing's own space to his teeth.
export function biteMatrix(pose) {
  const { x, y, angle, size, bite, lean, shift } = headPlace(pose);
  return new DOMMatrix()
    .translate(shift, 0)
    .translate(306, 900)
    .rotate(lean)
    .translate(-306, -900)
    .translate(x, y)
    .rotate(angle)
    .scale(size)
    .translate(...bite);
}
export function headMatrix(pose) {
  const [x, y] = headPlace(pose).bite;
  return biteMatrix(pose).translate(-x, -y);
}
// Send a biscuit from a point on the page into his mouth. Both ends may move while it flies.
const ARC = 250;
export function aim(pose, flight, source) {
  if (!source || flight < 0 || flight >= 1) return pose;
  const left = 1 - flight,
    local = source.matrixTransform(biteMatrix(pose).inverse());
  const [, , spin, size] = pose.treat;
  return {
    ...pose,
    treat: [left * local.x, left * local.y - 4 * left * flight * ARC, spin, size],
  };
}
// The starting point that puts the biscuit exactly at `center` at this moment of the flight.
export function origin(pose, flight, center) {
  const matrix = biteMatrix(pose),
    local = center.matrixTransform(matrix.inverse()),
    left = 1 - flight;
  return new DOMPoint(local.x / left, (local.y + 4 * left * flight * ARC) / left).matrixTransform(matrix);
}

export const FRAME = { practice: '-305 -215 1310 1310', bed: '-385 -220 1430 1430' };
export function picture(pose, frame, cushion = '') {
  return uno({ ...pose, bed: cushion }, '', frame, 'uno/companion');
}
