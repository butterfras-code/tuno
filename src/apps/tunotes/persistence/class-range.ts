import { defaultPreset, findPresetSource, normalizePreset, presets, type Preset } from '../domain/presets.ts';
import { captureRange, validateRange, type RangeSelection } from '../sharing.ts';
import type { NotesStore } from './store.ts';

// Keep the existing classroom snapshot readable by previously installed clients.
export const personalKey = 'tunotes:class-personal-range';
const recentKey = 'tunotes:instrument-ranges:v1';
const yardKey = 'tunotes:yard-guard-settings';

export function recentRanges(): Preset[] {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(recentKey) ?? '[]');
    if (!Array.isArray(ids)) return [];
    return presets.filter(p => p.instrument && ids.includes(p.id))
      .sort((a,b) => ids.indexOf(a.id) - ids.indexOf(b.id));
  } catch { return []; }
}

export function rememberRange(preset: Preset, signature: boolean) {
  try {
    const range = captureRange(preset, false, signature);
    const recent = recentRanges().filter(p => p.instrument !== preset.instrument);
    if (preset.instrument) recent.unshift(preset);
    localStorage.setItem(personalKey, JSON.stringify(range));
    localStorage.setItem(recentKey, JSON.stringify(recent.map(p => p.id)));
  } catch { /* Storage and ranges compatible with only one game stay optional. */ }
}

export function lastChoice(): RangeSelection | undefined {
  try {
    const saved = localStorage.getItem(personalKey);
    if (saved) return validateRange(JSON.parse(saved));
  } catch { /* Fall through to a local selection. */ }
}

export function personalRange(store: NotesStore): RangeSelection | undefined {
  const last = lastChoice();
  if (last) return last;
  let yard: { presetId?: string; customSource?: Preset } = {};
  try { yard = JSON.parse(localStorage.getItem(yardKey) ?? '{}') ?? {}; }
  catch { /* Invalid legacy settings. */ }
  for (const id of [store.data.configuration.presetId, store.profile()?.defaultPresetId, yard.presetId]) {
    if (!id || (id === defaultPreset.id && id !== yard.presetId && id !== store.profile()?.defaultPresetId)) continue;
    const preset = findPresetSource(id, store.data.customPresets, 'catalog') ??
      (id === yard.presetId ? yard.customSource : undefined);
    if (preset) try {
      return captureRange(normalizePreset(preset), false, !!store.data.configuration.showKeySignature);
    } catch { /* Skip a stale range. */ }
  }
}

// Preserve named custom presets and their progress keys when restoring a portable snapshot.
export function restoredPreset(store: NotesStore, range: RangeSelection) {
  if (range.source.id === 'custom-shared') {
    for (const source of store.data.customPresets) {
      try {
        const preset = normalizePreset(source);
        if (JSON.stringify(captureRange(preset, false, false).source) === JSON.stringify(range.source)) return preset;
      } catch { /* Legacy spelling. */ }
    }
    return normalizePreset({...range.source, id: 'custom-current'});
  }
  return normalizePreset(range.source);
}

export function clearNoteChoices() {
  for (const key of [personalKey, recentKey, 'tunotes:input-method', 'tunotes:input-instrument', 'tunotes:do-system', 'tunotes:mic-transposition'])
    localStorage.removeItem(key);
  const yard = localStorage.getItem(yardKey);
  if (yard) {
    let settings;
    try { settings = JSON.parse(yard); } catch { /* Discard malformed setup. */ }
    if (settings && typeof settings === 'object') {
      delete settings.presetId;
      delete settings.customSource;
      localStorage.setItem(yardKey, JSON.stringify(settings));
    } else localStorage.removeItem(yardKey);
  }
}

export async function forgetNotes(store: NotesStore) {
  clearNoteChoices();
  store.update(data => {
    data.configuration.presetId = defaultPreset.id;
    data.configuration.showKeySignature = false;
    data.configuration.remember = false;
    data.configuration.profileId = null;
  });
  await store.flush();
}
