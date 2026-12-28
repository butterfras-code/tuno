import type { CountingPlan } from '../../music/counting/plan.ts';
import type { RhythmMeasure } from '../../music/measure.ts';

import type { CountToken as CountSymbol } from '../../music/counting/vocabulary.ts';
import type { CountingSystem } from './input.ts';

/** Palette vocabulary follows the active exercise, independently of grading. */
export function paletteSymbols(beats: number, compound: boolean, system: CountingSystem, vocabulary: { sixteenths: boolean; triplets: boolean }): readonly CountSymbol[] {
  const numbers = Array.from({ length: beats }, (_, index) => String(index + 1) as CountSymbol);
  if (compound) return numbers;
  return [...numbers,
    ...(system === 'syllables' ? vocabulary.sixteenths ? ['ti', 'te', 'ta'] as const : ['te'] as const : vocabulary.sixteenths ? ['e', '&', 'a'] as const : ['&'] as const),
    ...(vocabulary.triplets ? ['la', 'li'] as const : []),
  ];
}

export function measurePalette(source: RhythmMeasure, plan: CountingPlan) {
  return paletteSymbols(source.meter[0], source.meter[1] === 8, plan.preferences.vocabulary, {
    sixteenths: plan.symbols.some(s => s.source.type === '16th' || s.source.type === 'eighth' && s.source.dots > 0),
    triplets: plan.symbols.some(s => s.source.timeModification !== undefined),
  });
}
