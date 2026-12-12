import { defaultPreset, findPresetSource, normalizePreset, type Preset } from '../domain/presets.ts';
import { captureRange, validateRange, type RangeSelection } from '../sharing.ts';
import type { NotesStore } from './store.ts';

export const personalKey = 'tunotes:class-personal-range';
export function personalRange(store: NotesStore): RangeSelection | undefined {
  try {
    const saved = localStorage.getItem(personalKey);
    if (saved) return validateRange(JSON.parse(saved));
  } catch {
    /* Fall through to the current solo selection. */
  }
  let yard: { presetId?: string; customSource?: Preset } = {};
  try {
    yard = JSON.parse(localStorage.getItem('tunotes:yard-guard-settings') ?? '{}') ?? {};
  } catch {
    /* Ignore invalid saved settings. */
  }
  for (const id of [store.data.configuration.presetId, store.profile()?.defaultPresetId, yard.presetId]) {
    const preset =
      findPresetSource(id, store.data.customPresets, 'catalog') ??
      (id === yard.presetId ? yard.customSource : undefined);
    const chosen = id !== defaultPreset.id || id === yard.presetId || id === store.profile()?.defaultPresetId;
    if (preset && chosen) {
      try {
        return captureRange(normalizePreset(preset), false, !!store.data.configuration.showKeySignature);
      } catch {
        /* A stale saved range can be replaced in the picker. */
      }
    }
  }
}
