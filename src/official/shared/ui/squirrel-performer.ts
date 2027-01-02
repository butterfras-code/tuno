// One practice buddy, two performers. The app's clocks supply every pose and pulse.
import { branch } from './squirrels/branch.ts';
import { anchors, durations, prize, sample, squirrels, type Point, type SquirrelAct, type SquirrelOptions } from './squirrels/index.js';
import type { Beat, Call, Companion, Pose } from './storybook/contract.ts';
import { finish, toss } from './storybook/shared.js';

type Family = NonNullable<SquirrelOptions['family']>;
type PairPose = Pose & SquirrelOptions & { act: SquirrelAct; time: number };
const frame = '0 0 1000 800';
// A stroke, a tool moving or edge-only pulses need no new rendering of the same still pair.
const stills = new Map<string, string>();

// actor() makes the uno- prefix private to each mounted drawing, even across simultaneous lanes.
export function pair(family: Family, scene: string, options: SquirrelOptions, props = '') {
  const key = options.still && !options.blink && !options.transition && options.act !== 'pitch' && options.act !== 'beat'
    ? scene + '/' + options.act + (options.huddle ? '/huddle' : '') : undefined;
  let svg = key && stills.get(key);
  if (!svg) {
    svg = squirrels({ family, who: 'pair', crop: 'full', prefix: 'uno-pair-', ...options })
      .replace(/data-drawing="([^"]+)"/, (_, drawing: string) => {
        // Keep the artist's cuts. A change of layers needs a fresh set of parts in actor().
        const base = `squirrels/${family}/pair/full` + (options.working ? '/' + options.working : '');
        const name = drawing.replace(base, scene);
        return `data-drawing="${name}" data-pair-act="${options.act}"`;
      });
    if (key) stills.set(key, svg);
  }
  return props ? svg.replace(/<\/svg>\s*$/, () => props + '</svg>') : svg;
}

// Insert behind the contact shadows, outside the cached figures so Tune can fade the oak.
function perch(svg: string, bough: string) {
  return svg.replace('>', () => '>' + bough);
}

export function squirrelPortrait(family: Family, framing: boolean | 'icon' = false, sleep = false) {
  const crop = framing === 'icon' ? 'icon' : framing ? 'portrait' : 'full';
  const image = squirrels({ family, who: 'pair', crop, act: sleep ? 'sleep' : framing ? 'idle' : 'front', still: true });
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(sleep ? perch(image, branch(family)) : image);
}

const acts = { sleep: 'sleep', idle: 'idle', rest: 'idle', wag: 'listen', beg: 'expectant', catch: 'highFive', happy: 'delight' } as const;
function state(value: Call['value']): PairPose {
  return { act: acts[value], time: 0, down: Number(value === 'sleep'), beg: Number(value === 'beg'), blink: 0, treat: [0, 0, 0, 0] };
}

// The score and preview arrive between the raised paws. The preview brings its own toy.
const highFiveContact = 560; // Middle of the artist's 500–620 ms contact hold.
function contactPoint(family: Family, still: boolean): Point {
  const { steph, carl } = anchors({ family, act: 'highFive', time: highFiveContact, still });
  const [x, y] = steph!.far, [u, v] = carl!.far;
  return [(x + u) / 2, (y + v) / 2];
}
function reward([cx, cy]: Point, [x = 0, y = 0, turn = 0, size = 0]: number[]) {
  return `<g class="treat" display="${size > 0 ? 'inline' : 'none'}" transform="translate(${cx + x} ${cy + y}) rotate(${turn}) scale(${size})"><g>${prize}</g></g>`;
}

// Save the actual joint targets once, even when interrupted in the middle of another transition.
// Catch may have a short musical deadline. Finish the approach well before contact.
function startFrom(from: Pose, visible: Pose) {
  const first = sample(visible as PairPose);
  return (next: PairPose, ms: number, span = 260): Pose => {
    if (ms <= 0) return from;
    if (ms >= span) return next;
    const progress = ms / span;
    const pose: PairPose = {
      ...next, down: from.down + (next.down - from.down) * progress,
      beg: from.beg + (next.beg - from.beg) * progress,
      transition: { from: first, progress },
    };
    return pose;
  };
}

const smile = 720; // Both bounces of delight, through the landing.
const listen: NonNullable<Companion['listen']> = (pose, { hearing, cents, amount }) => {
  const current = pose as PairPose;
  if (current.act === 'expectant') return { ...current, huddle: true };
  if (!amount || (current.act !== 'idle' && current.act !== 'listen')) return pose;
  // The tuner's stabilized wag, beg and catch cues own recognition, anticipation and the high five.
  const act = current.act === 'listen' ? 'agree' : hearing ? 'pitch' : 'listen';
  const transition = amount < 1 ? { from: sample(current), progress: amount } : current.transition;
  return { ...current, act, huddle: true, transition, cents: Math.min(50, Math.max(-50, cents)) };
};

const perform: Companion['perform'] = ({ value, from, duration, lead, contact, reward, carry, long, tuner, lean }) => {
  const next = state(value);
  const start = carry ? carry.at(carry.end).pose : from;
  const enter = startFrom(start, tuner && lean ? listen(start, lean) : start);
  if (carry) return finish(carry, (_, t) => enter({ ...next, time: t * smile }, t * smile), smile);
  if (value === 'catch') {
    // Practice and the tuner own their contact deadlines. The standard toast plays at the authored speed.
    const toast = !reward && !long && !tuner;
    const hit = toast ? highFiveContact : lead + contact;
    const end = hit + durations.highFive - highFiveContact;
    return {
      contact: hit, end,
      at(ms) {
        const flight = Math.min(1, ms / hit);
        const time = ms < hit ? flight * highFiveContact : highFiveContact + ms - hit;
        const size = toast || (reward && !reward.marker) ? 0 : Math.max(0, 1 - Math.max(0, ms - hit) / 140);
        const pose = {
          ...enter({ ...next, time }, ms, Math.min(210, hit / 2)),
          treat: [0, 0, (1 - flight) * -35, size], flying: flight < 1,
        };
        return { pose, flight };
      },
    };
  }
  const idle = value === 'idle';
  const end = idle ? Infinity : value === 'sleep' ? durations.rest : value === 'happy' ? smile
    : tuner && value === 'rest' ? durations.listen : tuner && value === 'wag' ? durations.agree : duration;
  return {
    end,
    at(ms) {
      if (!ms) return { pose: from, flight: -1 };
      // Only the board lives a whole quiet minute. A short, repeatable diversion once per minute.
      if (idle) {
        const visit = ms % 60000 - 42000;
        const rest = { ...next, time: ms % durations.idle };
        if (visit >= 0 && visit < durations.mischief) {
          const progress = Math.min(visit, durations.mischief - visit) / 300;
          const pose = { ...next, act: 'mischief', time: visit,
            transition: progress < 1 ? { from: sample(rest), progress } : undefined };
          return { pose, flight: -1 };
        }
        return { pose: enter(rest, ms), flight: -1 };
      }
      const time = Math.min(ms, end);
      const pose: PairPose = value === 'rest' && !tuner ? next
        : value !== 'sleep' ? { ...next, time }
        : from.down >= .99 ? { ...next, time: time / end * durations.sleep }
        : ms < end ? { ...next, act: 'rest', down: ms / end, time }
        : next;
      return { pose: enter(pose, ms), flight: -1 };
    },
  };
};

function companion(family: Family): Companion {
  const scene = family === 'classic' ? 'squirrels/classic' : 'squirrels/companion';
  // Measure only the two contact poses, lazily. Never query geometry on a frame of flight.
  let moving: Point, held: Point;
  const goal = (pose: Pose) => (pose as PairPose).still
    ? held ??= contactPoint(family, true)
    : moving ??= contactPoint(family, false);
  const biteMatrix = (pose: Pose) => new DOMMatrix().translate(...goal(pose));
  return {
    frameGap: 32,
    FRAME: { practice: frame, bed: frame }, NECK: '50% 50%', cushion: (opacity) => branch(family, opacity),
    asleep: state('sleep'), state, perform,
    shown(value) {
      return { ...state(value), still: true };
    },
    // The point between their paws belongs to the stage, outside either head.
    headMatrix: () => new DOMMatrix(),
    biteMatrix, ...toss(biteMatrix, 170, [-80, 200]),
    listen,
    picture(pose, _frame, cushion) {
      const { act, time, still, huddle, cents = 0, blink, transition } = pose as PairPose;
      const svg = pair(family, cushion ? scene + '/oak' : scene, { act, time, still, huddle, cents, blink, transition }, reward(pose.treat[3] ? goal(pose) : [0, 0], pose.treat));
      return cushion ? perch(svg, cushion) : svg;
    },
  };
}

// Reduced motion defaults to edges. A student can still explicitly select a beat visualization.
export function pulseOptions({ playing, mode = 'bounce', fraction = 0, accent = 0, index = 0, barEdge,
  tap = 0, look = 0, dial = 0, blink = 0, still = false }: NonNullable<Parameters<Beat>[0]> = {}): SquirrelOptions {
  const face = still ? {} : { ...blink && { blink }, ...look && dial && { dial } };
  if (playing && mode !== 'edges')
    return { act: 'beat', index, fraction, accent, mode, still, ...barEdge && { barEdge }, tap: still ? 0 : tap, look: still ? 0 : look, ...face };
  // tap and look are the host's eased gestures. Keep them on the same feet as the resting pose.
  if (!still && (tap || look || blink)) return { act: 'front', tap, look, ...face };
  return { act: 'front', still: true };
}

function beat(family: Family): Beat {
  const scene = family === 'classic' ? 'squirrels/classic-beat' : 'squirrels/beat';
  const oak = branch(family);
  const draw: Beat = (pulse) => {
    const options = pulseOptions(pulse);
    // The branch gives under an accent. Feet and oak share one group, so neither can slip.
    const accent = options.act === 'beat' && !options.still ? options.accent ?? 0 : 0;
    const dip = (20 * accent ** 2 * (3 - 2 * accent)).toFixed(1);
    return perch(pair(family, scene, { ...options, metronome: true }, '</g>'), `<g data-part="bough" transform="translate(0 ${dip})">${oak}`);
  };
  return Object.assign(draw, { frameGap: 32 });
}

export const storyPair = { companion: companion('storybook'), beat: beat('storybook') };
export const classicPair = {
  companion: companion('classic'), beat: beat('classic'),
  portrait: (crop?: string) => squirrelPortrait('classic', !!crop),
  nap: () => squirrelPortrait('classic', false, true),
};

// The Workshop can seek the same performance as the toast, including the opening nod.
const opening = 950;
export const superDuration = opening + durations.chestBump;
export function superPose(time: number, still = false): SquirrelOptions {
  if (still) return { act: 'chestBump', still };
  const jump = time - opening;
  if (jump >= 0) return { act: 'chestBump', time: jump };
  return {
    act: 'agree', time, jumpLayers: true,
    transition: jump > -260 ? { from: sample({ act: 'chestBump', time: 0 }), progress: -jump / 260 } : undefined,
  };
}

export function chestBump(family: Family) {
  const scene = family === 'classic' ? 'classic/squirrels/chestBump' : 'squirrels/chestBump';
  return {
    LENGTH: superDuration,
    frameGap: 32,
    HELD: 0, // The artist supplies a separate still.
    draw(time: number, _half?: number, still = false) {
      return pair(family, scene, superPose(time, still));
    },
  };
}
