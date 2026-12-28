/** Adapted from pitch-tracker 75214e7 src/domain/pitch.ts; see docs/dependencies.md. */
export type PitchEvidence = Readonly<{ frequency: number | null; rms: number; quality: number }>;

let lpScratch = new Float32Array(0);
let diffScratch = new Float32Array(0);
let prefixScratch = new Float64Array(0);
let fftARe = new Float64Array(0);
let fftAIm = new Float64Array(0);
let fftBRe = new Float64Array(0);
let fftBIm = new Float64Array(0);
const fftTables = new Map<number, { rev: Uint32Array; cos: Float64Array; sin: Float64Array }>();

function getFftTable(size: number) {
  let table = fftTables.get(size);
  if (table) return table;
  const bits = Math.log2(size) | 0;
  const rev = new Uint32Array(size);
  for (let i = 0; i < size; i++) {
    let x = i, r = 0;
    for (let b = 0; b < bits; b++) {
      r = (r << 1) | (x & 1);
      x >>>= 1;
    }
    rev[i] = r;
  }
  const half = size >>> 1;
  const cos = new Float64Array(half);
  const sin = new Float64Array(half);
  for (let k = 0; k < half; k++) {
    const angle = (-2 * Math.PI * k) / size;
    cos[k] = Math.cos(angle);
    sin[k] = Math.sin(angle);
  }
  table = { rev, cos, sin };
  fftTables.set(size, table);
  return table;
}

function fftInPlace(re: Float64Array, im: Float64Array, size: number, table: { rev: Uint32Array; cos: Float64Array; sin: Float64Array }) {
  const { rev, cos, sin } = table;
  for (let i = 0; i < size; i++) {
    const j = rev[i]!;
    if (j > i) {
      const tr = re[i]!; re[i] = re[j]!; re[j] = tr;
      const ti = im[i]!; im[i] = im[j]!; im[j] = ti;
    }
  }
  for (let len = 2; len <= size; len <<= 1) {
    const half = len >>> 1;
    const step = size / len;
    for (let i = 0; i < size; i += len) {
      for (let k = 0; k < half; k++) {
        const ti = k * step;
        const wr = cos[ti]!, wi = sin[ti]!;
        const idx1 = i + k, idx2 = idx1 + half;
        const tr = wr * re[idx2]! - wi * im[idx2]!;
        const tt = wr * im[idx2]! + wi * re[idx2]!;
        re[idx2] = re[idx1]! - tr;
        im[idx2] = im[idx1]! - tt;
        re[idx1] = re[idx1]! + tr;
        im[idx1] = im[idx1]! + tt;
      }
    }
  }
}

export function detectPitch(
  buf: Float32Array,
  sr: number,
  gate: number,
  minFreq = 55,
): PitchEvidence {
  if (buf.length < 32 || !Number.isFinite(sr) || sr < 4000) return { frequency: null, rms: 0, quality: 0 };
  let rms = 0;
  for (let i = 0; i < buf.length; i++) rms += buf[i]! * buf[i]!;
  rms = Math.sqrt(rms / buf.length);
  if (!Number.isFinite(rms) || rms < gate) return { frequency: null, rms, quality: 0 };
  // A target-independent low-pass reduces broadband energy before YIN. Keep
  // the original RMS gate: filtering must not turn up quiet sounds. Discard
  // filter startup so it cannot look like a low-frequency note.
  const filtered = lowPass(buf, sr);
  const samples = filtered.subarray(Math.floor(sr * 0.003));
  const lowHz = Number.isFinite(minFreq) ? Math.max(55, Math.min(880, minFreq)) : 55;
  const min = Math.max(1, Math.floor(sr / 1760) - 1),
    max = Math.min(Math.ceil(sr / lowHz) + 2, Math.floor(samples.length / 2) - 1),
    count = samples.length - max - 1;
  if (diffScratch.length < max + 1) diffScratch = new Float32Array(max + 1);
  const diff = diffScratch;
  let total = 0;
  if (count <= 256 || max <= 32) {
    for (let t = 1; t <= max; t++) {
      let sum = 0;
      for (let j = 0; j < count; j++) {
        const delta = samples[j]! - samples[j + t]!;
        sum += delta * delta;
      }
      total += sum;
      diff[t] = total ? (sum * t) / total : 1;
    }
  } else {
    const n = samples.length;
    if (prefixScratch.length < n + 1) prefixScratch = new Float64Array(n + 1);
    const prefix = prefixScratch;
    prefix[0] = 0;
    for (let i = 0; i < n; i++) {
      const s = samples[i]!;
      prefix[i + 1] = prefix[i]! + s * s;
    }
    let size = 1;
    const needed = count + max + 1;
    while (size < needed) size <<= 1;
    if (fftARe.length < size) {
      fftARe = new Float64Array(size);
      fftAIm = new Float64Array(size);
      fftBRe = new Float64Array(size);
      fftBIm = new Float64Array(size);
    }
    fftARe.fill(0, 0, size);
    fftAIm.fill(0, 0, size);
    fftBRe.fill(0, 0, size);
    fftBIm.fill(0, 0, size);
    for (let i = 0; i < count; i++) fftARe[i] = samples[i]!;
    for (let i = 0; i < n; i++) fftBRe[i] = samples[i]!;
    const table = getFftTable(size);
    fftInPlace(fftARe, fftAIm, size, table);
    fftInPlace(fftBRe, fftBIm, size, table);
    // C[k] = conj(A[k]) * B[k], then IFFT via conj -> FFT -> /size yields cross-correlation at lag t.
    for (let k = 0; k < size; k++) {
      const ar = fftARe[k]!, ai = fftAIm[k]!;
      const br = fftBRe[k]!, bi = fftBIm[k]!;
      fftARe[k] = ar * br + ai * bi;
      fftAIm[k] = -(ar * bi - ai * br);
    }
    fftInPlace(fftARe, fftAIm, size, table);
    const inv = 1 / size;
    const e0 = prefix[count]!;
    for (let t = 1; t <= max; t++) {
      const acf = fftARe[t]! * inv;
      const sum = Math.max(0, e0 + (prefix[t + count]! - prefix[t]!) - 2 * acf);
      total += sum;
      diff[t] = total ? (sum * t) / total : 1;
    }
  }
  // A loud overtone can already satisfy the absolute YIN threshold. Compare
  // all period candidates before choosing the shortest comparably good one;
  // the true fundamental explains the weaker harmonics as well.
  // Compare interpolated valley depths, not just integer-lag samples. At
  // short periods a fractional fundamental can otherwise lose to its octave.
  const depth = (t: number) => {
    const left = diff[t - 1]!, mid = diff[t]!, right = diff[t + 1]!;
    const den = left - 2 * mid + right;
    return den > 0 ? mid - (left - right) ** 2 / (8 * den) : mid;
  };
  const valley = (t: number) => diff[t]! < diff[t - 1]! && diff[t]! <= diff[t + 1]!;
  let best = 1;
  for (let t = min + 1; t < max; t++) if (valley(t)) best = Math.min(best, depth(t));
  const threshold = Math.min(0.18, best + 0.02);
  let tau = -1;
  for (let t = min + 1; t < max; t++) {
    if (valley(t) && depth(t) < threshold) {
      tau = t;
      break;
    }
  }
  if (tau < 0) return { frequency: null, rms, quality: 0 };
  // A dominant third harmonic sounds an octave plus a fifth above the
  // played pitch. Prefer the three-cycle period only when it explains
  // substantially more of the waveform. The absolute margin keeps tiny
  // interpolation differences on a pure tone from inventing a lower note.
  const harmonicDepth = depth(tau);
  for (let t = Math.max(min + 1, 3 * tau - 2); t <= Math.min(max - 1, 3 * tau + 2); t++) {
    if (valley(t) && harmonicDepth - depth(t) > Math.max(0.001, harmonicDepth * 0.6)
      && hasFundamental(samples, t)) {
      tau = t;
      break;
    }
  }
  const left = diff[tau - 1]!,
    mid = diff[tau]!,
    right = diff[tau + 1]!,
    den = left - 2 * mid + right,
    offset = den ? (left - right) / (2 * den) : 0,
    f = sr / (tau + offset);
  return { frequency: Number.isFinite(f) && f >= lowHz - 0.01 && f <= 1766 ? f : null, rms, quality: 1 - mid };
}

// Confirm energy at the proposed fundamental over whole cycles. This guards
// against a deeper interpolated valley at a multiple of a high note's period.
function hasFundamental(samples: Float32Array, period: number) {
  const length = Math.floor(samples.length / period) * period;
  let sin = 0, cos = 0, power = 0;
  for (let i = 0; i < period; i++) {
    let sum = 0;
    for (let j = i; j < length; j += period) {
      const sample = samples[j]!;
      sum += sample;
      power += sample * sample;
    }
    const angle = 2 * Math.PI * i / period;
    sin += sum * Math.sin(angle);
    cos += sum * Math.cos(angle);
  }
  return 2 * (sin * sin + cos * cos) > 0.001 * length * power;
}

/** Two-pole Butterworth, 2 kHz cutoff; no target note or retained device state. */
function lowPass(buf: Float32Array, sr: number): Float32Array {
  const w = (2 * Math.PI * Math.min(2000, sr * 0.4)) / sr,
    cos = Math.cos(w),
    alpha = Math.sin(w) / Math.SQRT2,
    a0 = 1 + alpha,
    b0 = (1 - cos) / (2 * a0),
    b1 = 2 * b0,
    a1 = (-2 * cos) / a0,
    a2 = (1 - alpha) / a0;
  if (lpScratch.length < buf.length) lpScratch = new Float32Array(buf.length);
  const out = lpScratch.subarray(0, buf.length);
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0;
  for (let i = 0; i < buf.length; i++) {
    const x = buf[i]!,
      y = b0 * x + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2;
    out[i] = y;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
  }
  return out;
}

