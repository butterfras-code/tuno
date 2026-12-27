import { degreeOf } from '../domain/solfege.ts';
import type { FingeringConfiguration } from '../domain/fingering.ts';
import { chromatic, diatonic, letters, pitchAt, pitchLabel, type SpelledPitch } from '../domain/notation.ts';
import { normalizePreset, type Preset } from '../domain/presets.ts';
import { expansionPlan, outwardSteps } from './adaptive.ts';

/** Outward diatonic expansion steps for both catalog presets and custom ranges. */
export function yardExpansionPlan(preset: Preset, chart?: FingeringConfiguration, namesOnly = !chart,
  allowed: (pitch: SpelledPitch) => boolean = () => true): readonly (readonly SpelledPitch[])[] {
  if (preset.collection || preset.drill) return []; // The range is exactly the notes someone chose.
  const existing = new Set(preset.pool.map(pitchLabel));
  const chartFilter = (pitch: SpelledPitch) => !chart || Boolean(chart.pitches[chromatic(pitch)]?.length);
  const catalog = expansionPlan(preset);
  if (catalog.length) {
    return catalog
      .map(group => group.filter(p => !existing.has(pitchLabel(p)) && chartFilter(p)))
      .filter(group => group.length > 0);
  }
  const enabledClefs = preset.availableClefs?.length ? preset.availableClefs : [preset.clef];
  const minDi = Math.max(0, Math.min(...enabledClefs.map(clef => diatonic(pitchAt(-8, clef)))));
  const maxDi = Math.min(62, Math.max(...enabledClefs.map(clef => diatonic(pitchAt(16, clef)))));
  const toPitch = (value: number): SpelledPitch => ({
    letter: letters[value % 7]!,
    accidental: 0,
    octave: Math.floor(value / 7),
  });
  const baseRange: readonly [string, string] = [
    pitchLabel(toPitch(Math.min(minDi, ...preset.pool.map(diatonic)))),
    pitchLabel(toPitch(Math.max(maxDi, ...preset.pool.map(diatonic)))),
  ];
  let envelope: Preset;
  try {
    envelope = normalizePreset({
      ...preset,
      range: baseRange,
      ...(preset.editorVersion === 2
        ? {}
        : { exactRange: true, ledgerBelow: undefined, ledgerAbove: undefined }),
    }, { legacySpellings: !namesOnly });
  } catch {
    return [];
  }
  const candidates = envelope.pool.filter(pitch => allowed(pitch) && chartFilter(pitch));
  return outwardSteps(preset.pool, candidates);
}

/** Keep the starting range intact. Only add spellings the selected method can answer. */
export function movableYardPlan(preset: Preset) {
  return yardExpansionPlan(preset,undefined,false)
    .map(group => group.filter(p => degreeOf(p,preset.key))).filter(group => group.length);
}
