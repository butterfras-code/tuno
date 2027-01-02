import { similarityThreshold } from './signal.ts';
import type { Observed } from './signal.ts';

/** An onset with the 22 ms of samples around it. Samples stay in memory and never join the evidence. */
export interface Heard { event: Observed; samples: Float32Array; rate: number }
/** A sound that repeats with the clicks: the click itself, or an echo of it. */
interface Learned { delay: number; samples: Float32Array; alike: number; level: number; likeClick: boolean }

// Bluetooth can hold a click back. Nothing later than this is taken for its sound.
const longestDelay = .45;
// Onsets are found in blocks of 2 ms, and devices add a little. No player repeats a moment this well.
const sameMoment = .005;

const peak = (samples: Float32Array) => samples.reduce((most, x) => Math.max(most, Math.abs(x)), 0);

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

/** The sound in `a` without `b`, against what already rang in the 5 ms before the onset. */
function newSound(a: Float32Array, b: Float32Array, rate: number, shift: number) {
  const lag = Math.round(shift * rate), onset = Math.round(.005 * rate), end = Math.min(a.length, b.length + lag);
  let cross = 0, right = 0, ringing = 0, left = 0;
  for (let i = onset; i < end; i++) { const y = b[i - lag]!; cross += a[i]! * y; right += y * y; }
  const level = Math.max(0, cross / (right + 1e-20));
  for (let i = 0; i < onset; i++) ringing += a[i]! ** 2;
  for (let i = onset; i < end; i++) left += (a[i]! - level * b[i - lag]!) ** 2;
  return Math.sqrt(left / (end - onset) / (ringing / onset + 1e-20));
}

const middle = (values: number[]) => [...values].sort((a, b) => a - b)[values.length >> 1]!;

/**
 * Tells tUno's own clicks from claps when the microphone hears the speaker.
 * Clicks and microphone share one clock, so a click is always heard the same moment after it is played. A
 * sound that keeps coming at one such moment, and is like the click or like itself each time, is the click or
 * its echo. The count-in teaches it before the first clap is due. No two clicks are heard quite alike on a
 * real device, so the usual difference between them decides how different a clap on top of a click must be.
 */
export function createClickFilter(clicks: readonly { time: number; countIn: boolean }[], intervalMs: number) {
  const all: Heard[] = [];
  let learned: Learned[] = [];

  function learn(now: number) {
    // Clicks that had time to be heard.
    const played = clicks.filter(c => c.time <= now);
    const sounds = all.flatMap((heard, index) => played.flatMap((c, click) => {
      const delay = heard.event.time - c.time;
      return delay >= 0 && delay < longestDelay ? [{ heard, index, click, delay }] : [];
    }));
    const groups = sounds.map(({ delay }) => {
      const near = sounds.filter(s => Math.abs(s.delay - delay) <= sameMoment);
      return near.filter((s, i) => near.findIndex(n => n.click === s.click) === i);
    }).filter(group => group.length >= 2).sort((a, b) => b.length - a.length);
    learned = [];
    for (const group of groups) {
      const delay = middle(group.map(s => s.delay));
      if (learned.some(l => Math.abs(l.delay - delay) <= 2 * sameMoment)) continue;
      const sample = group.slice(0, 6), rate = group[0]!.heard.rate;
      // How alike each one is to the others. The most typical one stands for the click.
      const alike = sample.map(a => middle(sample.filter(b => b !== a).map(b => compare(a.heard.samples, b.heard.samples, rate).score)));
      const best = Math.max(...alike);
      const likeClick = middle(group.map(s => s.heard.event.correlation ?? 0)) >= similarityThreshold;
      // Claps are hardly ever like the click, so a few repeats are enough. Anything else must keep coming.
      if (group.length < played.length * (likeClick ? .25 : .6) || !likeClick && best < .75) continue;
      learned.push({ delay, samples: sample[alike.indexOf(best)]!.heard.samples, alike: middle(alike), likeClick,
        level: middle(group.map(s => peak(s.heard.samples))) });
    }
  }
  function check({ event, samples, rate }: Heard) {
    let clickMatch = 0;
    const level = peak(samples);
    const click = learned.some(l => {
      if (!clicks.some(c => Math.abs(event.time - c.time - l.delay) <= 1.5 * sameMoment)) return false;
      const match = compare(samples, l.samples, rate);
      clickMatch = Math.max(clickMatch, match.score);
      if (level > 2.5 * l.level) return false;
      // Where clicks are heard very differently each time, being like the original has to do.
      if (l.alike < .85 && (event.correlation ?? 0) >= similarityThreshold) return true;
      // The last clap can still ring and blur the click. With the click taken away, only that ring is left.
      return match.score >= Math.min(.93, l.alike - .15) || match.score >= .35 && newSound(samples, l.samples, rate, match.shift) < 1.5;
    });
    return { click, clickMatch, level };
  }
  /** Marks clicks. The minimum gap is measured from the last clap, never from a click. */
  function judge() {
    let lastClap = { time: -Infinity, level: 0 }, lastClick = { time: -Infinity, level: 0 };
    return (heard: Heard): Observed => {
      const { suppressed: _, ...rest } = heard.event;
      const { click, ...found } = check(heard), event = { ...rest, ...found };
      if (click) { lastClick = { time: event.time, level: found.level }; return { ...event, click }; }
      // Too soft and too soon after a click to be anything but its echo.
      if ((event.time - lastClick.time) * 1000 < intervalMs && found.level < .7 * lastClick.level) return { ...event, click: true };
      const since = (event.time - lastClap.time) * 1000;
      if (since < 1.6 * intervalMs && found.level < .35 * lastClap.level) return { ...event, suppressed: true, ring: true };
      const suppressed = since < intervalMs;
      if (!suppressed) lastClap = { time: event.time, level: found.level };
      return { ...event, suppressed };
    };
  }
  const live = judge();
  return {
    /** Seconds from playing a click to hearing it, once known. A clap that lands with the heard click is as late. */
    delay() { const heard = learned.filter(l => l.likeClick).map(l => l.delay); return heard.length ? Math.min(...heard) : undefined; },
    /** What to show while the student plays. */
    hear(heard: Heard) { all.push(heard); learn(heard.event.time); return live(heard); },
    /** The whole take again, with everything learned by its end. */
    review() { learn(Infinity); return all.map(judge()); },
  };
}
