import type { ClickSound } from '../../music/click-sounds.ts';

export type ClickRole = 'accent' | 'beat' | 'part';
export type StruckSound = Exclude<ClickSound, 'beep'>;

/** The original 0.78 / 0.675 / 0.4 balance, normalized to a full-scale accent. */
export const CLICK_PEAKS: Readonly<Record<ClickRole, number>> = { accent: 1, beat: 0.675 / 0.78, part: 0.4 / 0.78 };

type Tone = Readonly<{ hz: number; level: number; decay: number; drop?: number }>;
type Knock = Readonly<{ hz: number; q: number; level: number; decay: number }>;
type Recipe = Readonly<{
  /** Accents and subdivisions move the whole color a little, never by a tuned interval. */
  scale: Readonly<Record<ClickRole, number>>;
  tones: readonly Tone[]; knocks: readonly Knock[];
  /** Seconds: the whole sound, and its full level before each part decays. */
  length: number; hold: number;
  /** Soft limiting. It makes a very short sound louder at the same peak. */
  drive: number;
}>;

// Mostly filtered noise, so a metronome never suggests a note to play against.
// Tones, where used, clash and die within the sound. Decays are in seconds to -60 dB.
const scale = { accent: 1.18, beat: 1, part: 1.35 };
const recipes: Readonly<Record<StruckSound, Recipe>> = {
  // A crisp, very short click.
  click: { scale, tones: [], knocks: [{ hz: 7000, q: 0.9, level: 1, decay: 0.014 }], length: 0.022, hold: 0.006, drive: 3 },
  // A dry woodblock.
  wood: {
    scale, tones: [{ hz: 880, level: 0.5, decay: 0.034 }, { hz: 1370, level: 0.45, decay: 0.028 }],
    knocks: [{ hz: 1100, q: 3, level: 1, decay: 0.038 }], length: 0.054, hold: 0.009, drive: 1.8,
  },
  // A snare tap: bright rattle over a little body.
  drum: {
    scale: { accent: 1.08, beat: 1, part: 1.2 }, tones: [{ hz: 190, level: 0.7, decay: 0.04, drop: 0.8 }],
    knocks: [{ hz: 5200, q: 0.5, level: 0.9, decay: 0.052 }, { hz: 260, q: 1.2, level: 0.5, decay: 0.036 }],
    length: 0.06, hold: 0.012, drive: 2.5,
  },
};

/** Band-passed noise at a steady level. A fixed seed gives every beat the same sound. */
function noise({ hz, q }: Knock, rate: number, count: number, seed: number) {
  const out = new Float32Array(count), angle = 2 * Math.PI * Math.min(hz, rate * 0.4) / rate;
  const alpha = Math.sin(angle) / (2 * q), a0 = 1 + alpha;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0, energy = 0;
  // Let the filter settle first, so the attack is at full level.
  for (let i = -400; i < count; i++) {
    seed = seed * 16807 % 2147483647;
    const x = seed / 1073741824 - 1;
    const y = (alpha * (x - x2) + 2 * Math.cos(angle) * y1 - (1 - alpha) * y2) / a0;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    if (i >= 0) { out[i] = y; energy += y * y; }
  }
  const rms = Math.sqrt(energy / count);
  return out.map(value => value / rms);
}

/** One struck sound, from its attack to silence. */
export function struckSamples(sound: StruckSound, role: ClickRole, rate: number) {
  const { scale, tones, knocks, length, hold, drive } = recipes[sound];
  const count = Math.ceil(rate * length), data = new Float32Array(count);
  const fade = (time: number, decay: number) => Math.exp(-6.9 * Math.max(0, time - hold) / decay);
  for (const { hz, level, decay, drop = 0 } of tones) {
    let phase = 0;
    for (let i = 0; i < count; i++) {
      const time = i / rate;
      phase += 2 * Math.PI * hz * scale[role] * (1 + drop * Math.exp(-time / 0.006)) / rate;
      data[i]! += level * Math.sin(phase) * fade(time, decay);
    }
  }
  knocks.forEach((knock, index) => {
    noise({ ...knock, hz: knock.hz * scale[role] }, rate, count, 7 + index * 1013)
      .forEach((value, i) => { data[i]! += 0.6 * knock.level * value * fade(i / rate, knock.decay); });
  });
  const loudest = () => data.reduce((peak, value) => Math.max(peak, Math.abs(value)), 0);
  const top = loudest();
  for (let i = 0; i < count; i++) {
    const time = i / rate;
    data[i] = Math.tanh(drive * data[i]! / top) * Math.min(1, time / 0.0004) * Math.min(1, (length - time) / 0.004);
  }
  // Just under full scale, so a full-volume accent never clips.
  const gain = 0.995 * CLICK_PEAKS[role] / loudest();
  return data.map(value => value * gain);
}

const buffers = new WeakMap<BaseAudioContext, Map<string, AudioBuffer>>();
/** Each context makes a sound once, then replays it. */
export function struckBuffer(context: BaseAudioContext, sound: StruckSound, role: ClickRole) {
  let made = buffers.get(context);
  if (!made) buffers.set(context, made = new Map());
  const key = `${sound} ${role}`;
  let buffer = made.get(key);
  if (!buffer) {
    const data = struckSamples(sound, role, context.sampleRate);
    buffer = context.createBuffer(1, data.length, context.sampleRate);
    buffer.copyToChannel(data, 0);
    made.set(key, buffer);
  }
  return buffer;
}
