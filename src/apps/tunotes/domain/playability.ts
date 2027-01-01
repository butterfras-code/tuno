import { handCode, OPEN_FINGERING } from '../../../shared/input/fingering-code.ts';
import type { FingeringConfiguration } from './fingering.ts';
import { chromatic, type SpelledPitch } from './notation.ts';
import { writtenToConcert, type Preset } from './presets.ts';

/** Sounding pitches the microphone names reliably. Both ends stay a semitone inside the detector's 55–1766 Hz,
 * so a note played a little flat or sharp is still heard. */
const heard = { low: 34, high: 92 };
export function microphoneMisses(preset: Preset, concertToWritten: number): 'low' | 'high' | undefined {
  const sounding = preset.pool.map(pitch => writtenToConcert(pitch, concertToWritten));
  return sounding.some(note => note < heard.low) ? 'low' : sounding.some(note => note > heard.high) ? 'high' : undefined;
}
export const microphoneHears = (preset: Preset, concertToWritten: number) => !microphoneMisses(preset, concertToWritten);

/** Direct controls can be pressed again. A hand or sustained sound must change. */
export interface TargetInput {
  chart?: FingeringConfiguration;
  /** Concert to written, in semitones. Zero is a live concert-pitch mic. */
  micOffset?: number;
}

// Charts are immutable. Wind charts can have optional string context in the legacy format.
const hands = new WeakMap<FingeringConfiguration, Map<number, readonly string[]>>();
function shapes(chart: FingeringConfiguration, pitch: SpelledPitch) {
  let cache = hands.get(chart);
  if (!cache) hands.set(chart, cache = new Map());
  const key = chromatic(pitch);
  let codes = cache.get(key);
  if (!codes) cache.set(key, codes = (chart.pitches[key] ?? []).map(handCode));
  return codes;
}

export function distinctHands(chart: FingeringConfiguration, a: SpelledPitch, b: SpelledPitch) {
  const before = shapes(chart, a), after = shapes(chart, b);
  return !!before.length && !!after.length && before.every(code => !after.includes(code));
}

/** The previous target survives gaps and refills. Only an independent start has no predecessor.
 * An opening needs a successor. After that, symmetry guarantees a way back without retry loops. */
export function targetChoices(pool: readonly SpelledPitch[], { chart, micOffset }: TargetInput, previous?: SpelledPitch, previousOffset = micOffset) {
  if (chart?.placements) return pool.filter(note => chart.pitches[chromatic(note)]?.length);
  if (chart) {
    // A range edit can remove the predecessor. In that case it cannot serve as the way back.
    const canReturn = previous && pool.includes(previous);
    return pool.filter(note => (previous ? distinctHands(chart, previous, note) : !shapes(chart, note).includes(OPEN_FINGERING))
      && (canReturn || pool.some(other => distinctHands(chart, note, other))));
  }
  if (micOffset !== undefined) {
    const sound = (note: SpelledPitch) => writtenToConcert(note, micOffset);
    pool = pool.filter(note => sound(note) >= heard.low && sound(note) <= heard.high);
    if (!pool.length || !pool.some(note => sound(note) !== sound(pool[0]!))) return [];
    return previous ? pool.filter(note => sound(note) !== writtenToConcert(previous, previousOffset!)) : pool;
  }
  return pool;
}

export function sequenceProblem(pool: readonly SpelledPitch[], input: TargetInput, previous?: SpelledPitch) {
  if (!pool.length) return 'Choose notes to play.';
  if (input.chart && pool.some(note => !shapes(input.chart!, note).length)) return 'Choose notes covered by this instrument.';
  if (targetChoices(pool, input).length) {
    if (previous && !targetChoices(pool, input, previous).length) return 'Choose notes that can follow the last note, or start a new round.';
    return '';
  }
  if (input.chart?.instrument === 'trombone') return 'Choose two different notes with no slide position in common.';
  return input.chart ? 'Choose two notes with no fingering in common, including one that requires a finger or valve.'
    : 'Choose at least two different pitches for microphone play.';
}
