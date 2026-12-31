import type { ClickSound } from '../../music/click-sounds.ts';

export type ClickRole = 'accent' | 'beat' | 'part';
export type StruckSound = Exclude<ClickSound, 'beep'>;

/** The original 0.78 / 0.675 / 0.4 balance, normalized to a full-scale accent. */
export const CLICK_PEAKS: Readonly<Record<ClickRole, number>> = { accent: 1, beat: 0.675 / 0.78, part: 0.4 / 0.78 };

type Tone = Readonly<{ hz: number; level: number; decay: number; drop?: number }>;
type Knock = Readonly<{ hz: number; q: number; level: number; decay: number }>;
type Recipe = Readonly<{
  tones?: readonly Tone[]; knocks: readonly Knock[];
  /** Seconds: the whole sound, and its full level before each part decays. */
  length: number; hold: number;
  /** Soft limiting. It makes a very short sound louder at the same peak. */
  drive: number;
}>;

// Mostly filtered noise, so a metronome never suggests a note to play against.
// Tones, where used, clash and die within the sound. Decays are in seconds to -60 dB.
// Each role is its own stroke, so the bar is clear without a tuned interval:
// an accent is longer and fuller than a beat, a subdivision shorter and thinner.
const recipes: Readonly<Record<StruckSound, Readonly<Record<ClickRole, Recipe>>>> = {
  // A crisp, very short click. The accent adds a hard edge under it, and
  // the subdivision is a small tick.
  click: {
    accent: { knocks: [{ hz: 7000, q: 0.8, level: 0.9, decay: 0.026 }, { hz: 3300, q: 1.6, level: 0.9, decay: 0.03 }], length: 0.044, hold: 0.016, drive: 4 },
    beat: { knocks: [{ hz: 7000, q: 0.9, level: 1, decay: 0.016 }], length: 0.028, hold: 0.011, drive: 4 },
    part: { knocks: [{ hz: 4300, q: 2, level: 1, decay: 0.009 }], length: 0.016, hold: 0.003, drive: 2.5 },
  },
  // Dry woodblocks: a small hard one for the accent, a middle one, and a light stick.
  wood: {
    accent: {
      tones: [{ hz: 1480, level: 0.5, decay: 0.036 }, { hz: 2290, level: 0.5, decay: 0.03 }],
      knocks: [{ hz: 1850, q: 2.2, level: 1, decay: 0.04 }, { hz: 3800, q: 0.9, level: 0.5, decay: 0.014 }], length: 0.06, hold: 0.018, drive: 4,
    },
    beat: {
      tones: [{ hz: 880, level: 0.5, decay: 0.034 }, { hz: 1370, level: 0.45, decay: 0.028 }],
      knocks: [{ hz: 1100, q: 2.4, level: 1, decay: 0.038 }, { hz: 2700, q: 0.9, level: 0.45, decay: 0.012 }], length: 0.056, hold: 0.014, drive: 4,
    },
    part: { knocks: [{ hz: 2900, q: 2.2, level: 1, decay: 0.014 }], length: 0.022, hold: 0.004, drive: 2.5 },
  },
  // A snare: a rimshot, a tap, and a closed hi-hat between them.
  drum: {
    accent: {
      tones: [{ hz: 230, level: 0.8, decay: 0.045, drop: 1 }, { hz: 1130, level: 0.4, decay: 0.03 }, { hz: 1710, level: 0.35, decay: 0.024 }],
      knocks: [{ hz: 4200, q: 0.5, level: 1, decay: 0.06 }, { hz: 1400, q: 1.2, level: 0.8, decay: 0.026 }], length: 0.06, hold: 0.02, drive: 4,
    },
    beat: {
      tones: [{ hz: 190, level: 0.7, decay: 0.04, drop: 0.8 }],
      knocks: [{ hz: 5200, q: 0.5, level: 0.9, decay: 0.052 }, { hz: 260, q: 1.2, level: 0.5, decay: 0.036 }], length: 0.06, hold: 0.012, drive: 3.5,
    },
    part: { knocks: [{ hz: 8000, q: 1, level: 1, decay: 0.034 }], length: 0.034, hold: 0.008, drive: 3 },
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
  const { tones = [], knocks, length, hold, drive } = recipes[sound][role];
  const count = Math.ceil(rate * length), data = new Float32Array(count);
  const fade = (time: number, decay: number) => Math.exp(-6.9 * Math.max(0, time - hold) / decay);
  for (const { hz, level, decay, drop = 0 } of tones) {
    let phase = 0;
    for (let i = 0; i < count; i++) {
      const time = i / rate;
      phase += 2 * Math.PI * hz * (1 + drop * Math.exp(-time / 0.006)) / rate;
      data[i]! += level * Math.sin(phase) * fade(time, decay);
    }
  }
  knocks.forEach((knock, index) => {
    noise(knock, rate, count, 7 + index * 1013)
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
