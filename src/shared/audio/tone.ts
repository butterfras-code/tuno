import type { ToneSound } from '../../music/tone-sounds.ts';

interface PeakingSpec {
  readonly freq: number;
  readonly gainDb: number;
  readonly Q: number;
}

interface LowpassSpec {
  readonly base: number;
  readonly slope: number;
  readonly min: number;
  readonly max: number;
  readonly Q: number;
}

interface WindPreset {
  readonly imag: readonly number[];
  readonly filters: readonly PeakingSpec[];
  readonly lowpasses: readonly LowpassSpec[];
  readonly bloom: { readonly sec: number; readonly startRatio: number };
}

// Round 2 blind-study winners (zero vibrato, rock-solid reference pitch).
const windPresets: Record<'rich' | 'sweet' | 'clear', WindPreset> = {
  // Lyrical Projecting Bassoon: focused 495 Hz woody bore, 850 Hz dip, clean 1210 Hz reed, dual-pole rolloff.
  rich: {
    imag: [0, 0.82, 0.96, 0.86, 0.72, 0.55, 0.40, 0.30, 0.22, 0.15, 0.10, 0.065, 0.038, 0.02, 0.01],
    filters: [
      { freq: 495, gainDb: 8.5, Q: 2.4 },
      { freq: 850, gainDb: -6.5, Q: 1.7 },
      { freq: 1210, gainDb: 4.5, Q: 2.4 },
    ],
    lowpasses: [
      { base: 1650, slope: 1.35, min: 1750, max: 2750, Q: 0.66 },
      { base: 2200, slope: 1.5, min: 2300, max: 3500, Q: 0.62 },
    ],
    bloom: { sec: 0.030, startRatio: 0.40 },
  },
  // Dark Orchestral Boehm Clarinet: closed-pipe odd-harmonic core with harmonic-tracked dual lowpass eliminating H7 ring.
  sweet: {
    imag: [0, 1.0, 0.025, 0.43, 0.02, 0.26, 0.010, 0.012, 0.004, 0.005],
    filters: [
      { freq: 460, gainDb: 3.2, Q: 1.1 },
      { freq: 920, gainDb: 1.5, Q: 1.2 },
    ],
    lowpasses: [
      { base: 0, slope: 5.5, min: 1180, max: 2200, Q: 0.62 },
      { base: 0, slope: 6.7, min: 1550, max: 2800, Q: 0.58 },
    ],
    bloom: { sec: 0.038, startRatio: 0.52 },
  },
  // Golden Trumpet–Oboe Center: warm brass body & bloom paired with a focused 1240 Hz singing reed core.
  clear: {
    imag: [0, 1.0, 0.78, 0.72, 0.58, 0.43, 0.30, 0.21, 0.14, 0.09, 0.055, 0.032, 0.018, 0.009],
    filters: [
      { freq: 1240, gainDb: 6.2, Q: 2.0 },
    ],
    lowpasses: [
      { base: 2250, slope: 1.5, min: 2500, max: 3800, Q: 0.66 },
      { base: 3000, slope: 1.6, min: 3300, max: 4600, Q: 0.60 },
    ],
    bloom: { sec: 0.030, startRatio: 0.30 },
  },
};

const TARGET_UNIT_KRMS = 0.52;
const MAX_UNIT_PEAK = 2.4;

const waveCache = new WeakMap<BaseAudioContext, Map<string, PeriodicWave>>();
const normPeakCache = new Map<string, number>();
const soundUpdaters = new WeakMap<OscillatorNode, (sound: ToneSound, timeConstant?: number) => void>();

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function lowpassCutoff(spec: LowpassSpec, hz: number) {
  return clamp(spec.base + hz * spec.slope, spec.min, spec.max);
}

function biquadMag(
  type: 'peaking' | 'lowpass' | 'highpass' | 'highshelf',
  freq: number,
  Q: number,
  gainDb: number,
  sampleRate: number,
  evalFreq: number,
) {
  const w0 = (2 * Math.PI * clamp(freq, 10, sampleRate * 0.49)) / sampleRate;
  const cosw = Math.cos(w0);
  const sinw = Math.sin(w0);
  const A = Math.pow(10, gainDb / 40);
  let b0: number, b1: number, b2: number, a0: number, a1: number, a2: number;
  if (type === 'peaking') {
    const alpha = sinw / (2 * Math.max(Q, 0.05));
    b0 = 1 + alpha * A;
    b1 = -2 * cosw;
    b2 = 1 - alpha * A;
    a0 = 1 + alpha / A;
    a1 = -2 * cosw;
    a2 = 1 - alpha / A;
  } else if (type === 'lowpass') {
    const alpha = sinw / (2 * Math.max(Q, 0.05));
    b0 = (1 - cosw) / 2;
    b1 = 1 - cosw;
    b2 = (1 - cosw) / 2;
    a0 = 1 + alpha;
    a1 = -2 * cosw;
    a2 = 1 - alpha;
  } else if (type === 'highpass') {
    const alpha = sinw / (2 * Math.max(Q, 0.05));
    b0 = (1 + cosw) / 2;
    b1 = -(1 + cosw);
    b2 = (1 + cosw) / 2;
    a0 = 1 + alpha;
    a1 = -2 * cosw;
    a2 = 1 - alpha;
  } else {
    // Matches Web Audio BiquadFilterNode highshelf (slope S = 1).
    const alphaShelf = (sinw / 2) * Math.SQRT2;
    const twoSqrtAAlpha = 2 * Math.sqrt(A) * alphaShelf;
    b0 = A * ((A + 1) + (A - 1) * cosw + twoSqrtAAlpha);
    b1 = -2 * A * ((A - 1) + (A + 1) * cosw);
    b2 = A * ((A + 1) + (A - 1) * cosw - twoSqrtAAlpha);
    a0 = (A + 1) - (A - 1) * cosw + twoSqrtAAlpha;
    a1 = 2 * ((A - 1) - (A + 1) * cosw);
    a2 = (A + 1) - (A - 1) * cosw - twoSqrtAAlpha;
  }
  const w = (2 * Math.PI * evalFreq) / sampleRate;
  const cw = Math.cos(w), sw = Math.sin(w);
  const c2w = Math.cos(2 * w), s2w = Math.sin(2 * w);
  const nr = (b0 + b1 * cw + b2 * c2w) / a0;
  const ni = -(b1 * sw + b2 * s2w) / a0;
  const dr = (a0 + a1 * cw + a2 * c2w) / a0;
  const di = -(a1 * sw + a2 * s2w) / a0;
  return Math.hypot(nr, ni) / Math.max(Math.hypot(dr, di), 1e-12);
}

// ITU-R BS.1770 K-weighting curve for perceptual loudness parity across wind presets.
function kWeightMag(freq: number, sampleRate: number) {
  return biquadMag('highshelf', 1681, 0.7071, 4.0, sampleRate, freq)
    * biquadMag('highpass', 38, 0.50, 0, sampleRate, freq);
}

function periodicWaveNormPeak(sound: 'rich' | 'sweet' | 'clear') {
  let peak = normPeakCache.get(sound);
  if (peak !== undefined) return peak;
  const imag = windPresets[sound].imag;
  const N = 512;
  let max = 0;
  for (let n = 0; n < N; n++) {
    const phase = (2 * Math.PI * n) / N;
    let sum = 0;
    for (let k = 1; k < imag.length; k++) {
      const amp = imag[k];
      if (amp) sum += amp * Math.sin(k * phase);
    }
    const abs = Math.abs(sum);
    if (abs > max) max = abs;
  }
  peak = max > 1e-6 ? max : 1;
  normPeakCache.set(sound, peak);
  return peak;
}

function loudnessTrim(sound: ToneSound, hz: number, sampleRate: number) {
  if (sound === 'sine' || sound === 'triangle') return 1.0;
  const preset = windPresets[sound];
  const norm = periodicWaveNormPeak(sound);
  const nyquist = sampleRate * 0.5;
  const lpFreqs = preset.lowpasses.map(lp => lowpassCutoff(lp, hz));

  let kPower = 0;
  let peakEst = 0;
  for (let k = 1; k < preset.imag.length; k++) {
    const f = k * hz;
    if (f >= nyquist) break;
    let mag = (preset.imag[k] ?? 0) / norm;
    if (!mag) continue;
    for (const flt of preset.filters) {
      mag *= biquadMag('peaking', flt.freq, flt.Q, flt.gainDb, sampleRate, f);
    }
    for (let j = 0; j < preset.lowpasses.length; j++) {
      mag *= biquadMag('lowpass', lpFreqs[j]!, preset.lowpasses[j]!.Q, 0, sampleRate, f);
    }
    const km = mag * kWeightMag(f, sampleRate);
    kPower += km * km;
    peakEst += mag;
  }
  const kRms = Math.sqrt(0.5 * kPower);
  let trim = TARGET_UNIT_KRMS / Math.max(kRms, 1e-4);
  if (peakEst * trim > MAX_UNIT_PEAK) trim = MAX_UNIT_PEAK / peakEst;
  return trim;
}

function getPeriodicWave(context: BaseAudioContext, sound: 'rich' | 'sweet' | 'clear') {
  let map = waveCache.get(context);
  if (!map) {
    map = new Map();
    waveCache.set(context, map);
  }
  let wave = map.get(sound);
  if (!wave) {
    const imag = windPresets[sound].imag;
    wave = context.createPeriodicWave(new Float32Array(imag.length), Float32Array.from(imag));
    map.set(sound, wave);
  }
  return wave;
}

function defaultBloomEnabled() {
  return typeof OfflineAudioContext === 'undefined';
}

export interface ToneOptions {
  readonly startTime?: number;
  readonly bloom?: boolean;
}

export interface ToneSource {
  readonly oscillator: OscillatorNode;
  setSound(sound: ToneSound, timeConstant?: number): void;
  setFrequency(frequency: number, at?: number, timeConstant?: number): void;
  dispose(): void;
}

export interface ReferenceTone extends ToneSource {
  readonly gain: GainNode;
}

/** Fallback wave-only setter; oscillators created via createToneSource/createReferenceTone get full formant switching. */
export function setToneSound(context: BaseAudioContext, oscillator: OscillatorNode, sound: ToneSound, timeConstant = 0) {
  const update = soundUpdaters.get(oscillator);
  if (update) {
    update(sound, timeConstant);
    return;
  }
  if (sound === 'sine' || sound === 'triangle') {
    oscillator.type = sound;
  } else {
    oscillator.setPeriodicWave(getPeriodicWave(context, sound));
  }
}

/** Formant-filtered voice without calling oscillator.start(), for scheduled playback such as Rhythm Craft. */
export function createToneSource(
  context: BaseAudioContext,
  frequency: number,
  sound: ToneSound = 'sine',
  destination: AudioNode = context.destination,
  options: ToneOptions = {},
): ToneSource {
  const startTime = options.startTime ?? context.currentTime;
  const allowBloom = options.bloom ?? (defaultBloomEnabled() || !(context instanceof OfflineAudioContext));
  const oscillator = context.createOscillator();
  const trimGain = context.createGain();
  // Set now, not scheduled, so the pitch is right from the first sample and can be read at once.
  oscillator.frequency.value = frequency;
  trimGain.connect(destination);

  let currentSound: ToneSound | undefined;
  let currentFrequency = frequency;
  let filterNodes: BiquadFilterNode[] = [];
  let lowpassEntries: { node: BiquadFilterNode; spec: LowpassSpec }[] = [];

  function disconnectChain() {
    try { oscillator.disconnect(); } catch { /* Already disconnected. */ }
    for (const node of filterNodes) {
      try { node.disconnect(); } catch { /* Already disconnected. */ }
    }
    filterNodes = [];
    lowpassEntries = [];
  }

  function applyTrim(targetSound: ToneSound, hz: number, at: number, timeConstant: number) {
    const trim = loudnessTrim(targetSound, hz, context.sampleRate);
    trimGain.gain.cancelScheduledValues(at);
    if (timeConstant > 0) trimGain.gain.setTargetAtTime(trim, at, timeConstant);
    else trimGain.gain.setValueAtTime(trim, at);
  }

  function buildChain(targetSound: ToneSound, at: number, withBloom: boolean, timeConstant: number) {
    disconnectChain();
    if (targetSound === 'sine' || targetSound === 'triangle') {
      oscillator.type = targetSound;
      oscillator.connect(trimGain);
    } else {
      const preset = windPresets[targetSound];
      oscillator.setPeriodicWave(getPeriodicWave(context, targetSound));
      let head: AudioNode = oscillator;

      for (const spec of preset.filters) {
        const node = context.createBiquadFilter();
        node.type = 'peaking';
        node.frequency.setValueAtTime(spec.freq, at);
        node.Q.setValueAtTime(spec.Q, at);
        node.gain.setValueAtTime(spec.gainDb, at);
        head.connect(node);
        head = node;
        filterNodes.push(node);
      }

      for (let i = 0; i < preset.lowpasses.length; i++) {
        const spec = preset.lowpasses[i]!;
        const node = context.createBiquadFilter();
        node.type = 'lowpass';
        // Web Audio BiquadFilterNode lowpass.Q is specified in dB, not linear Q.
        node.Q.setValueAtTime(20 * Math.log10(Math.max(spec.Q, 0.05)), at);
        const cutoff = lowpassCutoff(spec, currentFrequency);
        if (i === 0 && withBloom) {
          const startFreq = clamp(cutoff * preset.bloom.startRatio, 80, context.sampleRate * 0.48);
          node.frequency.setValueAtTime(startFreq, at);
          node.frequency.exponentialRampToValueAtTime(cutoff, at + preset.bloom.sec);
        } else {
          node.frequency.setValueAtTime(cutoff, at);
        }
        head.connect(node);
        head = node;
        filterNodes.push(node);
        lowpassEntries.push({ node, spec });
      }

      head.connect(trimGain);
    }
    currentSound = targetSound;
    applyTrim(targetSound, currentFrequency, at, timeConstant);
  }

  buildChain(sound, startTime, allowBloom, 0);

  function setSound(nextSound: ToneSound, timeConstant = 0) {
    if (nextSound === currentSound) return;
    buildChain(nextSound, context.currentTime, false, timeConstant);
  }

  function setFrequency(newHz: number, at = context.currentTime, timeConstant = 0.01) {
    if (Math.abs(newHz - currentFrequency) < 1e-6) return;
    currentFrequency = newHz;
    if (timeConstant > 0) oscillator.frequency.setTargetAtTime(newHz, at, timeConstant);
    else oscillator.frequency.setValueAtTime(newHz, at);

    for (const { node, spec } of lowpassEntries) {
      const cutoff = lowpassCutoff(spec, newHz);
      node.frequency.cancelScheduledValues(at);
      if (timeConstant > 0) node.frequency.setTargetAtTime(cutoff, at, timeConstant);
      else node.frequency.setValueAtTime(cutoff, at);
    }
    applyTrim(currentSound!, newHz, at, timeConstant);
  }

  function dispose() {
    disconnectChain();
    try { trimGain.disconnect(); } catch { /* Already disconnected. */ }
    soundUpdaters.delete(oscillator);
  }

  soundUpdaters.set(oscillator, setSound);
  return { oscillator, setSound, setFrequency, dispose };
}

/** Shared by the live controller, Uno Says, Round Outro, and offline audio-render regression checks. */
export function createReferenceTone(
  context: BaseAudioContext,
  frequency: number,
  sound: ToneSound = 'sine',
  destination: AudioNode = context.destination,
  options: ToneOptions = {},
): ReferenceTone {
  const startTime = options.startTime ?? context.currentTime;
  const gain = context.createGain();
  gain.gain.value = 0;
  gain.connect(destination);
  const source = createToneSource(context, frequency, sound, gain, { ...options, startTime });
  source.oscillator.start(startTime);
  return {
    oscillator: source.oscillator,
    gain,
    setSound: source.setSound,
    setFrequency: source.setFrequency,
    dispose() {
      source.dispose();
      try { gain.disconnect(); } catch { /* Already disconnected. */ }
    },
  };
}
