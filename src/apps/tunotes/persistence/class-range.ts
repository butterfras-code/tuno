import { canonical } from '../../../shared/canonical.ts';
import { defaultPreset, findPresetSource, normalizePreset, presets, isWorking, workingRange, type Preset, type PresetSource } from '../domain/presets.ts';
import { isVersion2, openSaved, storedForm } from '../domain/saved-range.ts';
import { pitchLabel } from '../domain/notation.ts';
import { bool, record } from '../../../shared/sharing/activity-link.ts';
import { sending } from '../../../shared/sharing/sending.ts';
import { captureRange, commonRange, completeRange, portableSource, validateRange, type RangeSelection } from '../sharing.ts';
import type { NotesStore } from './store.ts';
import { unreadPreset } from './unread.ts';

// Keep the existing classroom snapshot readable by previously installed clients.
export const personalKey = 'tunotes:class-personal-range';
// Local identity stays out of the portable range, classroom messages and shared links.
const localIdKey = 'tunotes:class-personal-preset-id';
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

// Profiles own a separate default. Confirming a temporary game range must
// never replace it. Only the factory range needs extra evidence of intent.
const confirmedDefaults = 'tunotes:confirmed-profile-defaults';
function confirmedProfiles(): string[] {
  try {
    const ids = JSON.parse(localStorage.getItem(confirmedDefaults) ?? '[]');
    return Array.isArray(ids) ? ids.filter(id => typeof id === 'string') : [];
  } catch { return []; }
}
export function confirmProfileDefault(store: NotesStore, id: string) {
  const profile = store.profile();
  if (!profile || profile.defaultPresetId !== id || id !== defaultPreset.id) return;
  const ids = new Set(confirmedProfiles());
  ids.add(profile.id);
  try { localStorage.setItem(confirmedDefaults, JSON.stringify(store.data.profiles.filter(p => ids.has(p.id)).map(p => p.id))); }
  catch { /* Session only. */ }
}
export function confirmedProfileDefault(store: NotesStore) {
  const profile = store.profile();
  return !!profile && confirmedProfiles().includes(profile.id);
}

export function rememberRange(store: NotesStore, preset: Preset, signature: boolean) {
  if (store.profile()) return confirmProfileDefault(store, preset.id);
  try {
    const range = isVersion2(preset) ? store.tugRanges ? writtenSelection(preset, signature) : undefined : ordinarySelection(preset, signature);
    if (!range) return;
    // The shortcuts hold built-in ranges only. One from Chromatic Tug leaves its instrument's shortcut in place.
    const kept = store.tugRanges && !!preset.collection;
    const recent = recentRanges().filter(p => kept || p.instrument !== preset.instrument);
    if (preset.instrument && !kept) recent.unshift(preset);
    localStorage.removeItem(localIdKey);
    localStorage.setItem(personalKey, JSON.stringify(range));
    if (range.source.id === 'custom-shared') localStorage.setItem(localIdKey, preset.id);
    localStorage.setItem(recentKey, JSON.stringify(recent.map(p => p.id)));
  } catch { /* Storage and ranges compatible with only one game stay optional. */ }
}

/** Written as older pages read it, and completed when read back. */
function ordinarySelection(preset: Preset, signature: boolean) {
  const selected = captureRange(preset, false, signature);
  return commonRange(selected) ?? selected;
}
/** The same for a version 2 range. Only `savedSelection` opens it, on this device. */
function writtenSelection(preset: Preset, showKeySignature: boolean): RangeSelection {
  return {source:ownSource(openSaved({...ownSource(preset),id:'custom-shared'})),pool:preset.pool.map(pitchLabel),expansionPools:[],adaptive:false,showKeySignature};
}

interface PersonalChoice {
  range: RangeSelection;
  localId?: string;
  explicit: boolean;
}

/** A stored version 2 choice stays on this device: `validateRange` refuses it. */
function savedSelection(raw: unknown): RangeSelection {
  const source = (raw as RangeSelection | null)?.source;
  if (!isVersion2(source)) return completeRange(validateRange(raw));
  const value = record(raw,['source','pool','expansionPools','adaptive','showKeySignature']), preset = openSaved(source!);
  const pool = preset.pool.map(pitchLabel);
  if (JSON.stringify(value.pool) !== JSON.stringify(pool) || JSON.stringify(value.expansionPools) !== '[]') throw new Error('This range definition is no longer supported with the same notes.');
  return {source:ownSource(preset),pool,expansionPools:[],adaptive:bool(value.adaptive),showKeySignature:bool(value.showKeySignature)};
}
function ownSource({pool, version, ...source}: Preset): PresetSource { return source; }
/** For setup screens on this device. A range that goes to a class comes from `personalRange`. */
export function personalChoice(store: NotesStore): PersonalChoice | undefined {
  const profile = store.profile();
  if (!profile) {
    try {
      const saved = localStorage.getItem(personalKey);
      if (saved) return {
        range: savedSelection(JSON.parse(saved)),
        localId: localStorage.getItem(localIdKey) ?? undefined,
        explicit: true,
      };
    } catch { /* Fall through to a local selection. */ }
  }
  let yard: { presetId?: string; customSource?: Preset } = {};
  if (!profile) {
    try { yard = JSON.parse(localStorage.getItem(yardKey) ?? '{}') ?? {}; }
    catch { /* Invalid legacy settings. */ }
  }
  const ids = profile ? [profile.defaultPresetId] : [store.data.configuration.presetId, yard.presetId];
  for (const id of ids) {
    if (!id || (!profile && id === defaultPreset.id && id !== yard.presetId)) continue;
    if (unreadPreset(store.data, id)) return undefined; // The setup screen explains this choice. Do not pass it over for another.
    const preset = findPresetSource(id, store.data.customPresets, 'catalog') ??
      (id === yard.presetId ? yard.customSource : undefined);
    if (isVersion2(preset)) return undefined; // The same: the setup screen opens it, or says why not.
    if (preset) try {
      const range = captureRange(normalizePreset(preset), false, !!store.data.configuration.showKeySignature);
      return {range, localId:id, explicit:false};
    } catch { /* Skip a stale range. */ }
  }
}

/** Whether a class activity cannot use this range. Only Practice and Challenge are `written`: games never offered keys
 * past seven signs, 𝄪 or 𝄫. */
export const staysHere = (source: PresetSource, written: boolean) =>
  isVersion2(source) ? !written || !sending.doubles : !!source.collection && !sending.noteChoices;

/** The student's own notes for a class activity. Nothing when it cannot use them: the student chooses others. */
export function personalRange(store: NotesStore, written: boolean): RangeSelection | undefined {
  const range = personalChoice(store)?.range ?? writtenDefault(store);
  return range && !staysHere(range.source, written) ? range : undefined;
}
/** A version 2 default, which `personalChoice` leaves to the setup screen. */
function writtenDefault(store: NotesStore) {
  const source = findPresetSource(store.profile()?.defaultPresetId ?? store.data.configuration.presetId, store.data.customPresets, 'catalog');
  return isVersion2(source) ? writtenSelection(openSaved(source!), !!store.data.configuration.showKeySignature) : undefined;
}

export function restoredPreset(store: NotesStore, {range, localId}: PersonalChoice) {
  if (range.source.id !== 'custom-shared') return openSaved(range.source);
  // Never redirect progress to a different preset if the original was edited or removed.
  const stored = (source: PresetSource) => JSON.stringify(canonical(source.collection ? storedForm(source) : source));
  const definition = stored(range.source);
  let match: Preset | undefined;
  for (const source of store.data.customPresets) {
    if (localId !== undefined && source.id !== localId) continue;
    try {
      const preset = openSaved(source);
      const portable = isVersion2(source) ? ownSource(openSaved({...source, id: 'custom-shared'})) : portableSource(preset);
      if (stored(portable) !== definition) continue;
      if (match) { match = undefined; break; } // A legacy snapshot must have exactly one match.
      match = preset;
    } catch { /* Legacy spelling. */ }
  }
  // A range from Chromatic Tug returns to its own place, not over the student's Custom range.
  return match ?? openSaved({...range.source, id: store.tugRanges && (localId !== undefined && isWorking(localId) || range.source.collection) ? workingRange : 'custom-current'});
}

export function clearNoteChoices() {
  for (const key of [confirmedDefaults, personalKey, localIdKey, recentKey, 'tunotes:input-method', 'tunotes:input-instrument', 'tunotes:do-system', 'tunotes:mic-transposition'])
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
