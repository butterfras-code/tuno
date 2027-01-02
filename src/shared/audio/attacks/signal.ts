export interface Detection { sensitivity: number; intervalMs: number }
export interface Observed {
  time: number; release?: number; pitchHz?: number; confidence?: number;
  correlation?: number; brightness?: number; suppressed?: boolean;
  /** tUno's own click, heard through the speaker. */
  click?: boolean;
  /** The soft ring of the clap before it. */
  ring?: boolean;
  /** Peak from 0 to 1, and how closely it matched the nearest learned click. For the downloaded evidence. */
  level?: number; clickMatch?: number;
}

// The same 12 ms sweep is the audible pulse and the matched-filter template.
export function chirp(rate: number) {
  return Float32Array.from({ length: Math.round(rate * .012) }, (_, i) => {
    const t = i / rate;
    return .22 * Math.sin(2 * Math.PI * (850 * t + 90000 * t * t))
      * Math.min(1, i / (.001 * rate)) * Math.exp(-150 * t);
  });
}

export const similarityThreshold = .55;

// Match polarity-independent phase shifts near the envelope edge. Decimate
// the inner product only, keeping sample-resolution lag search.
function similarity(data: Float32Array, template: Float32Array, rate: number) {
  const step = Math.max(1, Math.floor(rate / 12000));
  let best = 0;
  for (let lag = 0; lag <= data.length - template.length; lag++) {
    let cross = 0, signal = 0, reference = 0;
    for (let i = 0; i < template.length; i += step) {
      const x = data[lag + i]!, y = template[i]!;
      cross += x * y; signal += x * x; reference += y * y;
    }
    best = Math.max(best, Math.abs(cross) / Math.sqrt(signal * reference + 1e-20));
  }
  return best;
}

export class Detector {
  private rate: number;
  private settings: Detection;
  private template: Float32Array;
  private window: Float32Array;
  private position = 0;
  private block: number;
  private energy = 0;
  private difference = 0;
  private previous = 0;
  private envelope = 0;
  private last = -Infinity;
  private pending?: Observed;
  private remaining = 0;
  floor = .001;
  peak = 0;

  constructor(rate: number, settings: Detection) {
    this.rate = rate;
    this.settings = settings;
    this.block = Math.round(rate * .002);
    this.template = chirp(rate);
    this.window = new Float32Array(this.block * 11);
  }

  // Only a rolling 22 ms of samples lives inside the detector.
  push(samples: Float32Array, frame: number, emit: (event: Observed, samples: Float32Array) => void) {
    for (let i = 0; i < samples.length; i++) {
      const x = samples[i]!;
      this.window[this.position++] = x;
      this.energy += x * x;
      this.difference += (x - this.previous) ** 2;
      this.previous = x;
      if (this.position % this.block) continue;
      const level = Math.sqrt(this.energy / this.block);
      const brightness = Math.sqrt(this.difference / (this.energy + 1e-15));
      this.energy = this.difference = 0;
      this.peak = Math.max(level, this.peak);
      if (this.position < this.window.length) continue;

      if (this.pending && --this.remaining === 0) {
        this.pending.correlation = similarity(this.window, this.template, this.rate);
        emit(this.pending, this.window.slice());
        this.pending = undefined;
      }
      const threshold = Math.max(.002, this.floor * (8 - .06 * this.settings.sensitivity));
      // First-difference energy gives broadband edges a modest advantage over hum.
      const strength = level * (1 + Math.min(.4, brightness * .3));
      if (!this.pending && strength > threshold && level > this.envelope * 1.7) {
        const time = (frame + i + 1 - this.block) / this.rate;
        const suppressed = (time - this.last) * 1000 < this.settings.intervalMs;
        if (!suppressed) this.last = time;
        this.pending = { time, confidence: Math.min(1, strength / threshold / 3), brightness, suppressed };
        this.remaining = 7;
      }
      this.envelope = Math.max(level, this.envelope * .92);
      this.floor += (level - this.floor) * (level > this.floor * 2 ? .002 : .025);
      this.window.copyWithin(0, this.block);
      this.position -= this.block;
    }
  }
}
