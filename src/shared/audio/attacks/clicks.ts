import { similarityThreshold } from './signal.ts';
import type { Observed } from './signal.ts';

/** An onset with the 22 ms of samples around it. Samples stay in memory and never join the evidence. */
export interface Heard { event: Observed; samples: Float32Array; rate: number }
/** A sound that repeats with the clicks: the click itself, or an echo of it. */
interface Learned { delay: number; samples: Float32Array; alike: number }

// Bluetooth can hold a click back. Nothing later than this is taken for its sound.
const longestDelay = .45;
// Clicks and microphone share one clock, so a click always comes back at the same moment. No player does.
const sameMoment = .0006;

/** How alike two sounds are over everything both windows hold, and how far into `a` the start of `b` falls. */
function compare(a: Float32Array, b: Float32Array, rate: number) {
  // Onsets are found in blocks of 2 ms, so the same sound can sit a block earlier or later.
  const reach = Math.round(.0025 * rate), step = Math.max(1, Math.floor(rate / 12000));
  let score = 0, at = 0;
  for (let lag = -reach; lag <= reach; lag++) {
    let cross = 0, left = 0, right = 0;
    for (let i = Math.max(0, lag), end = Math.min(a.length, b.length + lag); i < end; i += step) {
      const x = a[i]!, y = b[i - lag]!;
      cross += x * y; left += x * x; right += y * y;
    }
    const match = cross / Math.sqrt(left * right + 1e-20);
    if (match > score) { score = match; at = lag; }
  }
  return { score, shift: at / rate };
}

/**
 * Tells tUno's own clicks from claps when the microphone hears the speaker.
 * Every click is the same sound. What comes back with the same wave at exactly the same moment after
 * several clicks is the click, or its echo, as this speaker, room and microphone carry it. The count-in
 * teaches it before the first clap is due. A clap on top of a click changes the wave, so it still counts.
 */
export function createClickFilter(clicks: readonly { time: number; countIn: boolean }[], intervalMs: number) {
  const past: { samples: Float32Array; delay: number; click: { time: number; countIn: boolean } }[] = [];
  const learned: Learned[] = [];

  function learn(heard: Heard) {
    const click = [...clicks].reverse().find(c => c.time <= heard.event.time);
    if (!click || heard.event.time - click.time > longestDelay) return;
    const { samples, rate, event } = heard;
    let twins = 0, alike = 1, first: typeof past[number] | undefined;
    for (const earlier of past) {
      if (earlier.click === click || Math.abs(event.time - click.time - earlier.delay) > .006) continue;
      const match = compare(samples, earlier.samples, rate);
      if (match.score < .75 || Math.abs(event.time + match.shift - click.time - earlier.delay) > sameMoment) continue;
      twins++; alike = Math.min(alike, match.score); first ??= earlier;
    }
    // Knocks on a desk can share a wave, and now and then a moment. Later in the music, ask for more proof.
    const enough = click.countIn || (event.correlation ?? 0) >= similarityThreshold ? 1 : 3;
    if (first && twins >= enough && !learned.some(l => Math.abs(l.delay - first.delay) <= sameMoment))
      learned.push({ delay: first.delay, samples: first.samples, alike });
    past.push({ samples, click, delay: event.time - click.time });
  }
  function isClick(heard: Heard) {
    const { event, samples, rate } = heard;
    return learned.some(l => {
      if (!clicks.some(c => Math.abs(event.time - c.time - l.delay) < .006)) return false;
      const match = compare(samples, l.samples, rate);
      return match.score >= Math.max(.7, Math.min(.96, l.alike - .03))
        && clicks.some(c => Math.abs(event.time + match.shift - c.time - l.delay) < .002);
    });
  }
  /** Marks clicks. The minimum gap is measured from the last clap, never from a click. */
  function judge() {
    let lastClap = -Infinity;
    return (heard: Heard): Observed => {
      const { suppressed: _, ...event } = heard.event;
      if (isClick(heard)) return { ...event, click: true };
      const suppressed = (event.time - lastClap) * 1000 < intervalMs;
      if (!suppressed) lastClap = event.time;
      return { ...event, suppressed };
    };
  }
  const all: Heard[] = [];
  const live = judge();
  return {
    /** What to show while the student plays. */
    hear(heard: Heard) { all.push(heard); learn(heard); return live(heard); },
    /** The whole take again, with everything learned by its end. */
    review: () => all.map(judge()),
  };
}
