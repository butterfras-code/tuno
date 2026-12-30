import { sardine } from '../ollie/sardine.ts';
import { biscuits, whip } from '../ollie/beat.js';
// The Classic buddies in motion. Each figure beside this file has two halves: `channels(t)` is where every joint is at
// second t of that buddy's 14-second film, and `figure(channels)` draws it. This file chooses which part of the film a
// screen sees, blends out of whatever was happening before, and adds the treat, the music and the pointer.
import { bump, ease, span } from '../storybook/napper.js';
import { finish, toss } from '../storybook/shared.js';

// Where each act sits in the film, in seconds. All five share it.
const FILM = { ask: [1.2, 2], asking: [2, 4.2], thanks: [4.2, 5], down: [6.2, 8], asleep: [8, 11.5], up: [11.5, 13.2] };
const long = ([a, b]) => (b - a) * 1000;
const CHEW = 1000;
const NOTHING = [0, 0, 0, 0];

const BONE =
  '<path fill="#ec9945" stroke="#542519" stroke-width="3" d="M-33-7C-44-24-60-7-49 0C-60 13-42 23-33 7H33C44 24 60 8 49 0C60-12 42-23 33-7Z"/>' +
  '<path fill="none" stroke="#ffe29b" stroke-width="3" d="M-33-3H31M-46-8l3-1"/>';
/** @param {{channels:(t:number)=>object, figure:(c:object)=>string, headPlace:(c:object)=>number[], LIPS:number[], NECK:number[]}} art */
export function classic(id, art) {
  const name = id.toLowerCase();
  // The page reads `down`, `beg`, `blink` and `treat`. The joints in `at` belong to the figure, whatever it calls them.
  const film = (t, own) => ({ down: 0, beg: 0, blink: 0, treat: NOTHING, at: art.channels(t), ...own });
  /** The same pose with some of the figure's joints set, or changed from what they are. */
  const set = (pose, joints) => ({ ...pose, at: { ...pose.at, ...joints } });
  const asked = (t) => (t < 2 ? span(t, ...FILM.ask) : 1 - span(t, ...FILM.thanks));
  const lying = (t) => (t < 8 ? (t - 6.2) / 1.8 : t < 11.5 ? 1 : Math.max(0, 1 - (t - 11.5) / 1.7));
  const seat = film(0),
    begging = film(FILM.asking[0], { beg: 1 }),
    asleep = film(FILM.asleep[0], { down: 1, blink: 1 });
  const states = { rest: seat, wag: set(seat, { glad: 0.45 }), beg: begging, happy: set(seat, { glad: 1 }) };
  const tucked = (amount) => ({ beating: amount, sweep: -0.25 * amount });
  const state = (value) => (value === 'sleep' || value === 'idle' ? asleep : (states[value] ?? seat));

  function blend(a, b, t) {
    if (t <= 0) return a;
    if (t >= 1) return b;
    const mix = (x, y) => x + (y - x) * t,
      at = {};
    for (const key in b.at) at[key] = mix(a.at[key], b.at[key]);
    return { down: mix(a.down, b.down), beg: mix(a.beg, b.beg), blink: mix(a.blink, b.blink), treat: b.treat.map((v, i) => mix(a.treat[i], v)), at };
  }
  // Whatever he was doing gives way to the film.
  const join = (from, to, ms, over = 260) => blend({ ...from, treat: NOTHING }, to, ease(ms / over));

  // Watching a treat come, and then eating it.
  const reaching = (flight) => ({
    ...set(begging, {
      mouth: span(flight, 0.3, 0.88),
      lookX: -0.7,
      lookY: -0.5 * (1 - flight),
      lift: -3 * span(flight, 0.2, 0.9),
    }),
    treat: [0, 0, 0, 1],
  });
  function bite(ms) {
    const shut = span(ms, 0, 90),
      chew = span(ms, 340, 420) * (1 - span(ms, 760, 900)) * (0.5 - 0.5 * Math.cos(((ms - 170) / 190) * 2 * Math.PI));
    const back = 4.2 + Math.min(0.8, Math.max(0, ms - 200) / 1000);
    return {
      ...set(ms < 200 ? begging : film(back, { beg: asked(back) }), {
        mouth: 1 - shut + 0.16 * chew,
        lookX: -0.7 * (1 - shut),
        lift: -3 * (1 - shut) + 4 * bump(ms, 0, 240) + chew,
        glad: span(ms, 620, CHEW),
      }),
      treat: [0, 0, -8 * shut, 1 - span(ms, 250, 350)],
    };
  }
  const shown = (value) => (value === 'catch' ? { ...set(begging, { mouth: 0.25 }), treat: [0, 0, -8, 1] } : state(value));

  // Lies down from wherever he is. One breath later he is still, unless the page wants him to go on breathing.
  function lieDown(from, breathing) {
    const start = 6.2 + 1.8 * from.down,
      settled = (8 - start) * 1000;
    return {
      end: breathing ? Infinity : settled + long(FILM.asleep),
      at(time) {
        const after = Math.max(0, time - settled) / 1000,
          t = time < settled ? start + time / 1000 : 8 + (breathing ? after % 3.5 : Math.min(3.5, after));
        const pose = film(t, { down: lying(t) });
        return { pose: join(from, pose, time), flight: -1 };
      },
    };
  }
  // Gets up from wherever he is, into any seated pose.
  function getUp(from, to, time, length) {
    const start = 13.2 - 1.7 * from.down,
      t = start + (13.2 - start) * Math.min(1, time / length);
    const pose = film(t, { down: lying(t) });
    return blend(join(from, pose, time, 200), { ...to, down: 0 }, span(time, length * 0.62, length));
  }

  function perform({ value, from, duration, contact, lead, quiet, carry }) {
    if (carry) return finish(carry, (last, t) => blend(last, states.happy, ease(t)));
    if (value === 'sleep' || value === 'idle') return lieDown(from, value === 'idle');
    const waking = from.down > 0.001,
      up = long(FILM.up) * Math.max(0.3, from.down);
    if (value === 'catch') {
      // Tapped awake, he sits up before the treat is thrown. A treat from the page keeps the page's timing.
      const ready = lead && waking ? Math.max(lead, up * 0.8) : lead;
      return {
        end: ready + contact + CHEW,
        contact: ready + contact,
        at(time) {
          if (time < ready) {
            const t = 1.2 + 0.8 * (time / ready);
            const pose = waking ? getUp(from, begging, time, ready) : join(from, film(t, { beg: asked(t) }), time, ready * 0.6);
            return { pose, flight: -1 };
          }
          const ms = time - ready,
            flight = Math.min(1, ms / contact),
            pose = flight < 1 ? reaching(flight) : bite(ms - contact),
            base = lead ? begging : from;
          return { pose: { ...blend(base, pose, ease(ms / (waking && !lead ? 420 : 190))), treat: pose.treat }, flight };
        },
      };
    }
    if (value === 'beg' && !waking) {
      const from0 = from.beg > 0.9 ? long(FILM.ask) : 0;
      const end = long(FILM.ask) + long(FILM.asking) - from0;
      return {
        end,
        at(time) {
          const t = 1.2 + (Math.min(time, end) + from0) / 1000;
          return { pose: join(from, film(t, { beg: asked(t) }), time), flight: -1 };
        },
      };
    }
    const length = waking ? up : from.beg > 0.5 && value !== 'beg' ? long(FILM.thanks) : duration;
    return {
      end: Math.max(length, quiet ? 0 : 1450),
      at(time) {
        let to = state(value);
        const { glad } = to.at;
        const wag = quiet ? 0 : Math.sin(time / 62) * ease(time / 150) * (1 - ease((time - 1000) / 450));
        to = set(to, { wag });
        if (waking) return { pose: getUp(from, to, Math.min(time, length), length), flight: -1 };
        if (from.beg > 0.5 && value !== 'beg') {
          const t = 4.2 + Math.min(0.8, time / 1000);
          const pose = set(film(t, { beg: asked(t) }), { glad: glad * ease(time / length), wag });
          return { pose: join(from, pose, time), flight: -1 };
        }
        return { pose: blend({ ...from, treat: NOTHING }, to, ease(time / length)), flight: -1 };
      },
    };
  }

  // ---- the drawing
  const treat = id === 'Ollie' ? sardine : BONE;
  const slot = new RegExp(`(<g id="${name}-treat"[^>]*)>`);
  function draw(pose, { drawing, frame, cushion = '', extra = '' }) {
    const { blink, treat: held } = pose,
      c = { ...pose.at };
    c.lid = Math.min(1, c.lid + (pose.down > 0 ? 0 : blink));
    // At the upper-left dial stop, let the light lag just inside the pupil.
    // The gaze still reaches the pointer and the actual lid can still blink over it.
    const rim = Math.max(0, Math.min(1, (-c.lookX - c.lookY - 1.1) / 0.9));
    c.glint = rim * rim;
    c.treat = held[3] > 0 ? 1 : 0;
    const [x, y, turn, size] = held.map((v) => +v.toFixed(3));
    const markup = art
      .figure(c)
      .replace(slot, `$1><g class="treat" display="${size > 0 ? 'inline' : 'none'}" transform="translate(${x} ${y}) rotate(${turn}) scale(${Math.max(0.01, size * 0.6).toFixed(3)})"><g>${treat}</g></g>`);
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" data-drawing="${name}/${drawing}" viewBox="${frame}" role="img" fill="none" stroke-linecap="round" stroke-linejoin="round">` +
      `<title>${id}</title>${cushion}${markup}${extra}</svg>`
    );
  }
  const headMatrix = (pose) => new DOMMatrix(art.headPlace(pose.at));
  const biteMatrix = (pose) => headMatrix(pose).translate(...art.LIPS);
  const companion = {
    FRAME: { practice: '0 0 320 320', bed: '-30 -38 380 380' },
    NECK: art.NECK.map((v) => v + 'px').join(' '),
    asleep,
    state,
    shown,
    perform,
    headMatrix,
    biteMatrix,
    ...toss(biteMatrix, 44, [-30, 70]),
    listen: (pose, { cents, glad, amount }) => {
      const awake = (1 - Math.min(1, pose.down * 4)) * amount;
      const { at } = pose;
      // Up close only his head and chest show. A tail tip on its own beside them would look like a mistake.
      return set(pose, { ...tucked(awake), tilt: at.tilt + 0.34 * cents * awake, lookX: at.lookX + (cents / 70) * awake, glad: Math.max(at.glad, glad * awake) });
    },
    picture: (pose, frame, cushion = '') => draw(pose, { drawing: 'classic', frame, cushion }),
  };

  // UnoMet. The sound owns the time: the tail reaches a side, or the floor, exactly on the beat.
  function beat({ playing = false, still = false, index = 0, fraction = 0, mode = 'edges', accent = 0, tap = 0, look = 0, dial = 0, blink = 0 } = {}) {
    const f = ((fraction % 1) + 1) % 1,
      wagging = playing && mode !== 'edges',
      nod = playing && !still ? Math.exp(-f * 5) * Math.sin(Math.min(1, f * 3) * Math.PI) : 0;
    const kneading = id === 'Ollie' && wagging && mode === 'sides' && !still;
    const paws = kneading ? biscuits(index, f) : null;
    const flick = id === 'Ollie' && !still && wagging && mode === 'bounce' ? whip(f) : null;
    const bump = id === 'Ollie' && wagging && !still ? accent : 0;
    // The tail is the beat. Sides arrives at a side on each one. Bounce stays on the right and comes down on the floor.
    const sweep = !wagging ? 0 : mode === 'sides' ? Math.cos(Math.PI * ((((index % 2) + 2) % 2) + f)) : 1,
      raise = wagging && mode === 'bounce' ? ((1 - Math.cos(2 * Math.PI * f)) / 2) ** 0.8 : 0,
      beating = wagging ? 1 : 0;
    return draw(
      set({ ...seat, blink }, {
        sweep: paws ? 0 : sweep,
        raise: flick?.lift ?? raise,
        beating: paws ? 0 : beating,
        lagTip: flick?.lag ?? 0,
        left: paws?.left ?? 0,
        right: paws?.right ?? 0,
        bump,
        lift: 2 * nod + 7 * tap + accent + 11 * bump,
        tilt: -2 * look - 5 * bump,
        lookX: -look,
        lookY: (dial / 60) * look,
        glad: kneading ? 1 : 0.5 * accent + 0.35 * tap,
      }),
      { drawing: 'classic-beat', frame: '-35 -26 368 368' },
    );
  }

  // Yard Guard. The game says what happened: a bark, a bonk, patience running low, stars, or good news.
  function guard({ bark = -1, bonk = -1, tired = 0, dizzy = 0, joy = 0, clock = 0, still = false } = {}) {
    const k = bark < 0 || bark > 420 ? 0 : bark < 70 ? ease(bark / 70) : 1 - ease((bark - 120) / 300),
      hit = bonk < 0 ? 0 : Math.exp(-bonk / 150) * ease(bonk / 40),
      w = still ? 0.6 : Math.sin(clock * 0.006),
      up = (1 - tired) * (1 - dizzy) * (1 - joy);
    // Running out of patience, he asks for help the way he asks for a treat.
    const loop = still ? 2 : 2 + ((clock / 1000) % 2.2);
    const base = blend(seat, film(loop, { beg: 1 }), ease(tired) * (1 - dizzy) * (1 - joy));
    const [a, b, c, d, e, f] = art.headPlace(base.at),
      [x, y] = art.LIPS;
    return draw(
      set(base, {
        mouth: k,
        glad: joy,
        wag: still ? 0 : joy * Math.sin(clock / 82) + 0.12 * up * Math.sin(clock / 190),
        tilt: -6 * up * k + dizzy * 11 * w,
        lift: -5 * k + 8 * hit + 4 * dizzy,
        lookX: -0.6 * up + dizzy * 0.8 * Math.cos(clock * 0.009),
        lookY: -0.7 * up + dizzy * 0.8 * Math.sin(clock * 0.009),
        lid: Math.max(0.4 * dizzy, Math.min(1, hit * 1.4)),
      }),
      { drawing: 'classic-guard', frame: '0 0 320 320', extra: `<g id="${name}-bite-point" transform="translate(${(a * x + c * y + e).toFixed(1)} ${(b * x + d * y + f).toFixed(1)})"/>` },
    );
  }
  const still = (pose, frame) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(companion.picture(pose, frame));
  return { companion, beat, guard, portrait: (crop) => still(crop ? set(seat, tucked(1)) : seat, crop ?? companion.FRAME.practice), nap: () => still(asleep, companion.FRAME.practice) };
}
