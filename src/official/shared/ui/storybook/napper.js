// A companion with a bed and a favorite toy: lying down, falling asleep, getting up, greeting and catching a treat.
// It owns the order and the timing. Each buddy brings their own faces, their own bite and their own joints, and draws them alone.
// Percy and Daisy use it. `down` runs evenly from sitting to lying, and `nap` from head up to asleep on the toy.
import { finish } from './shared.js';

export const clamp = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x);
export const ease = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
export const span = (t, a, b) => ease((t - a) / (b - a));
export const bump = (t, a, b) => (t <= a || t >= b ? 0 : Math.sin((Math.PI * (t - a)) / (b - a)));

// Every part of a pose a buddy may move, at rest.
const plain = {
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
  // Daisy only, so far. Each ear alone, ears laid back, a yawn, which way the head points, a lean, and a toy pushed along.
  ears: [0, 0],
  fold: 0,
  yawn: 0,
  turn: 0,
  lean: 0,
  toy: [0, 0, 0],
};
export const full = (pose) => ({ down: 0, nap: 0, ...plain, treat: [0, 0, 0, 0], ...pose });
const between = (a, b, t) => (Array.isArray(b) ? b.map((v, i) => a[i] + (v - a[i]) * t) : a + (b - a) * t);
// Face, paw and tail. The body goes up and down on its own timing.
function blend(a, b, t) {
  if (t >= 1) return b;
  const m = { ...b };
  for (const key in plain) m[key] = between(a[key], b[key], t);
  return m;
}

// A biscuit already caught goes down in one gulp when something else comes up.
const gulp = (from, time) => {
  const left = from.treat[3] * (1 - ease(time / 130));
  return { treat: left > 0.02 && !from.flying ? [0, 0, from.treat[2], left] : [0, 0, 0, 0] };
};
// The tag lags behind the chest, then settles.
const ring = (t, at, size) => (t < at ? 0 : size * Math.exp(-(t - at) * 0.0026) * Math.sin((t - at) * 0.009));

// Getting up runs the other way and quicker: eyes, head, then the chest comes up over the paws.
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

const thump = (time) => 1.1 * ease(time / 150) * (1 - ease((time - 1070) / 380)) * (0.5 - 0.5 * Math.cos(time / 88));

// How long the bite and the chewing take, from the moment the treat arrives.
export const CHEW = 1000;
const DOWN = 2500,
  LOOK = 500,
  NOD_OFF = 3200;

/**
 * `states` are the faces for rest, wag, beg and happy. `bite(ms)` is the catch, counted from the moment the treat arrives, and
 * `reaching(flight)` the wait for it. `look` is a glance at the toy before lying down: gaze and head at full strength.
 * While the page is watched, `live(asleep)` is a quiet minute that can feel a hand. Without one, `dozing(t)` is the sleep that goes on.
 */
export function napper({ states, bite, reaching, look: toy, dozing, live }) {
  const asleep = full({ down: 1, nap: 1, blink: 1 });
  const state = (value) => (value === 'sleep' || value === 'idle' ? asleep : (states[value] ?? states.rest));
  // For one still picture: the treat is between the teeth.
  const shown = (value) => (value === 'catch' ? bite(200) : state(value));

  // A look at the toy, paws out, down, one long sigh, and the head lowers onto it.
  function settle(from) {
    const walk = DOWN * (1 - from.down),
      // The paw is back on the floor and the eyes are on the toy first.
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
          gaze: [toy.gaze[0] * look, toy.gaze[1] * look],
          head: [0, toy.head[1] * look + 6 * bump(s, 950, 1450) * (1 - from.nap), toy.head[2] * look * (1 - down)],
          // The sigh.
          breath: 1.3 * bump(s, 1150, NOD_OFF) * (1 - from.nap),
          squash: (0.9 * bump(s, 1000, 1500) + 0.35 * span(s, 1100, 1600)) * (1 - from.nap) + from.squash * from.nap,
          swing: (ring(t, first + walk * 0.76, -12) + ring(s, 900, 8)) * (1 - from.nap),
        });
        return { ...blend(from, to, ease(t / 380)), down, nap, ...gulp(from, t) };
      },
    };
  }
  // The quiet minute. It has its own clock, so a page that was hidden picks up where it left off.
  function living(from) {
    const napping = from.nap > 0.5,
      dog = live(napping),
      wake = !napping && from.down > 0.001;
    let seen = 0,
      hand = null;
    return {
      end: Infinity,
      at(time) {
        const ms = Math.min(120, Math.max(0, time - seen)),
          steps = Math.ceil(ms / 16);
        seen = Math.max(seen, time);
        for (let i = 0; i < steps; i++) dog.step(ms / steps, hand);
        const to = dog.pose(),
          k = ease(time / 900);
        const pose = wake
          ? rise(from, to, time, UP * Math.max(0.35, from.down))
          : { ...blend(from, to, k), down: between(from.down, to.down, k), nap: between(from.nap, to.nap, k) };
        return { pose: { ...pose, ...gulp(from, time) }, flight: -1 };
      },
      touch(point) {
        hand = point && [point.x, point.y];
        return dog.feels(hand);
      },
    };
  }
  // One performance. at(time) -> { pose, flight }. flight is 0..1 while the treat is in the air, otherwise -1.
  function perform({ value, from, duration, contact, lead, quiet, carry }) {
    if (carry) return finish(carry, (last, t) => blend(last, states.happy, ease(t)));
    const wake = from.down > 0.001 || from.nap > 0.001,
      // A short way up takes less time.
      up = UP * Math.max(0.35, from.down);
    if (value === 'idle' && live) return living(from);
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
      // Tapped awake, they sit up before the biscuit is thrown. A treat from the page keeps the page's timing.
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

  return { asleep, state, shown, perform };
}
