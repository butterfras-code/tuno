import { whistle as trail } from '../../../watch/journeys/trail.ts';
import type { Speaker } from './scene.ts';
import { whistled, type Syllable, type Vowel } from './speech.ts';

/** Steph is a small soprano saxophone and Carl is a muted trombone, and both nearly talk: a mouth shapes the tone with the
 * vowels of each word, while the bubble has the words. The browser makes the sound. Nothing is recorded. speech.ts decides
 * what they do, and this file only plays it. */
interface Voice {
  /** The middle of the voice, in hertz. */
  middle: number;
  /** A small mouth moves the vowels up. */
  mouth: number;
  /** How hollow the reed or the lips sound. */
  hollow: number;
  /** The tone under the vowels opens with every syllable: closed, open and how sharp the edge is, in hertz and Q. */
  closed: number; open: number; edge: number;
  /** The puff of air a word begins with. */
  puff: number; air: number;
  /** Measured, so that both sound equally loud and stay under a note in the apps. */
  level: number;
}
const cast: Record<Speaker, Voice> = {
  steph: { middle: 505, mouth: 1.38, hollow: .35, closed: 900, open: 2400, edge: 1.2, puff: 2600, air: .107, level: .0248 },
  carl: { middle: 176, mouth: 1.05, hollow: .15, closed: 350, open: 1250, edge: 3.5, puff: 1500, air: .053, level: .0585 },
};
/** The two loudest bands of each vowel, in hertz. */
const vowels: Record<Vowel, readonly [number, number]> = { a: [800, 1250], e: [560, 1850], i: [380, 2150], o: [540, 900], u: [370, 850], y: [400, 2050] };
/** How much of the tone goes through the mouth. Justin chose this by ear. */
const TALKING = .9;
/** Rounds the edges off, a little more on one side, like a tube that is blown hard. */
const warm = Float32Array.from({ length: 257 }, (_, i) => Math.tanh(1.8 * (i / 128 - 1) + .25) - Math.tanh(.25));
/** A sound that ends sooner than this clicks. */
const FADE = .012;

/** Plays the line on this audio clock, where the turn begins at `start` and everything in it goes `rate` times as fast.
 * The pitch stays the same. Returns how to stop it at once. */
export function play(audio: BaseAudioContext, out: AudioNode, who: Speaker, line: readonly Syllable[], start: number, { rate = 1, whistle = false } = {}) {
  const { middle, mouth, hollow, closed, open, edge, puff, air, level } = cast[who], sources: AudioScheduledSourceNode[] = [], all = audio.createGain();
  const gain = (value: number, ...to: AudioNode[]) => { const node = audio.createGain(); node.gain.value = value; for (const next of to) node.connect(next); return node; };
  const filter = (type: BiquadFilterType, frequency: number, Q: number, to: AudioNode) => { const node = audio.createBiquadFilter(); node.type = type; node.frequency.value = frequency; node.Q.value = Q; node.connect(to); return node; };
  /** Up to its loudness, and back to nothing at the end. */
  const swell = ({ gain }: GainNode, from: number, length: number, peak: number, rise: number, fall: number) => {
    gain.setValueAtTime(0, from);
    gain.linearRampToValueAtTime(peak, from + rise);
    gain.setValueAtTime(peak, Math.max(from + rise, from + length - fall));
    gain.linearRampToValueAtTime(0, from + length);
  };
  const run = (source: AudioScheduledSourceNode, from: number, to: number) => { source.start(from); source.stop(to); sources.push(source); };
  const when = (ms: number) => start + ms / 1000 / rate, begin = Math.max(audio.currentTime, when(line[0]!.at) - .05), end = when(line.at(-1)!.at + line.at(-1)!.length) + .15;
  all.connect(out);

  if (whistle) {
    const { at, length } = line[0]!, long = length / 1000 / rate, tone = audio.createOscillator(), volume = gain(0, all);
    tone.frequency.setValueAtTime(trail.hz * .65, when(at));
    tone.frequency.exponentialRampToValueAtTime(trail.hz * .93, when(at) + long * .48);
    tone.frequency.exponentialRampToValueAtTime(trail.hz, when(at) + long * .72);
    swell(volume, when(at), long, trail.peak, .03, .08);
    tone.connect(volume);
    run(tone, begin, end);
  } else {
    const hertz = (semitones: number) => middle * 2 ** (semitones / 12);
    const volume = gain(0, all), under = filter('lowpass', closed, edge, gain(1 - .75 * TALKING, volume)), through = gain(.5 + 2.4 * TALKING, volume);
    const bands = [0, 1].map(() => filter('bandpass', 350, 2.5 + 3.5 * TALKING, through));
    const tube = audio.createWaveShaper(), blown = gain(.55, tube);
    tube.curve = warm;
    for (const next of [under, ...bands]) tube.connect(next);
    const reeds = (['sawtooth', 'square'] as const).map(type => {
      const reed = audio.createOscillator();
      reed.type = type;
      reed.frequency.setValueAtTime(hertz(line[0]!.from), begin);
      reed.connect(type === 'square' ? gain(hollow, blown) : blown);
      run(reed, begin, end);
      return reed;
    });
    const breath = audio.createBuffer(1, Math.ceil(audio.sampleRate / 2), audio.sampleRate), samples = breath.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    volume.gain.setValueAtTime(0, begin);
    let done = begin;
    for (const { at, length, from, top, to, vowel, loud, begins, then } of line) {
      // Never a hair before the one it follows, or the browser would swap the end of that one with the beginning of this one.
      const t = Math.max(done, when(at)), long = length / 1000 / rate;
      done = t + long;
      for (const { frequency } of reeds) {
        frequency.exponentialRampToValueAtTime(hertz(from), t);
        frequency.exponentialRampToValueAtTime(hertz(top), t + long * .42);
        frequency.exponentialRampToValueAtTime(hertz(to), done);
      }
      bands.forEach(({ frequency }, i) => frequency.setTargetAtTime(vowels[vowel][i]! * mouth, t, .022));
      under.frequency.setTargetAtTime(closed, Math.max(begin, t - .005), .008);
      under.frequency.setTargetAtTime(open * (loud > 1.2 ? 1.45 : 1), t + .012, long * .22);
      // A hand comes back over the bell of the trombone.
      if (who === 'carl') under.frequency.setTargetAtTime(420, t + long * .6, long * .16);
      volume.gain.setTargetAtTime(level * loud, t, .012);
      volume.gain.setTargetAtTime(level * loud * { more: .3, word: .04, pause: .01, end: .3 }[then], t + long * .8, .016);
      if (begins) {
        const wind = audio.createBufferSource(), soft = gain(0, all);
        wind.buffer = breath;
        swell(soft, t, .05, level * air, .006, .035);
        wind.connect(filter('bandpass', puff, .8, soft));
        wind.start(t, Math.random() * .4);
        wind.stop(t + .06);
        sources.push(wind);
      }
    }
    volume.gain.setTargetAtTime(0, done, .015);
  }
  sources[0]!.onended = () => { all.disconnect(); };
  return () => {
    all.gain.setTargetAtTime(0, audio.currentTime, FADE);
    for (const source of sources) source.stop(audio.currentTime + FADE * 6);
  };
}

/** Speakers for the booth, once a viewer has asked for sound. A line is given to the browser all at once, so a busy computer
 * does not make them stutter while the next demonstration loads. */
export function voices() {
  /** Further than this from the picture, in milliseconds, and it starts again from there. */
  const APART = 150;
  let audio: AudioContext | undefined, now: { line: object; rate: number; start: number; stop?: () => void } | undefined;
  /** At once, in the middle of a word if need be. */
  const hush = () => { now?.stop?.(); now = undefined; };
  return {
    hush,
    sound(on: boolean) {
      if (on) { audio ??= new AudioContext(); void audio.resume().catch(() => {}); }
      else if (audio) {
        const last = audio;
        hush();
        setTimeout(() => void last.close().catch(() => {}), FADE * 8000);
        audio = undefined;
      }
    },
    /** On every frame: `time` counts milliseconds from the beginning of the turn. After a pause, a jump or a new speed they go
     * on with the next syllable. */
    say(who: Speaker, says: string, line: readonly Syllable[], time: number, rate: number) {
      if (audio?.state !== 'running') return;
      const start = audio.currentTime - time / 1000 / rate;
      if (now?.line === line && now.rate === rate && Math.abs(start - now.start) * 1000 * rate < APART) return;
      hush();
      // The very first frame may come a little late.
      const left = line.filter(({ at }, i) => at >= time || !i && time - at < APART);
      now = { line, rate, start, ...left.length ? { stop: play(audio, audio.destination, who, left, start, { rate, whistle: whistled(says) }) } : {} };
    },
  };
}
