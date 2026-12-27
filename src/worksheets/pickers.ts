import { defaultPreset, findPresetSource, normalizePreset, type Preset, type PresetSource } from '../apps/tunotes/domain/presets.ts';
import { rangePicker } from '../apps/tunotes/ui/range-picker.ts';
import { connectNotesStore } from '../apps/tunotes/persistence/session.ts';
import { createSettingsPage } from '../apps/rhythm-walk/shared/settings.ts';
import { exerciseDialog } from '../apps/rhythm-walk/shared/exercise-dialog.ts';
import { applyTeachingPreset, generationLevels, teachingPresetLabel } from '../apps/rhythm-walk/shared/teaching-presets.ts';
import { defaultGeneration, selectedSixteenthPatterns, type GenerationSettings } from '../apps/rhythm-walk/shared/generation.ts';
import { defaultCountingPreferences, type CountingPreferences } from '../music/counting/preferences.ts';

export async function noteChooser(change: (preset: Preset, signature: boolean) => boolean) {
  let storage: Storage | undefined;
  try { storage = window.localStorage; } catch { /* Presets stay in memory. */ }
  const { store } = await connectNotesStore(storage, navigator.locks);
  window.addEventListener('pagehide', () => void store.flush());
  let current: PresetSource = defaultPreset;
  let signature = true;
  const apply = (source: PresetSource, show: boolean, save = false) => {
    const preset = normalizePreset(source, { legacySpellings: true });
    if (save) store.update(data => data.customPresets.push(source));
    if (!change(preset, show)) return;
    current = source;
    signature = show;
  };
  const picker = rangePicker('worksheet-', (id, _adaptive, show) => {
    const source = findPresetSource(id, store.data.customPresets, 'catalog');
    if (source) apply(source, show);
  }, {
    current: () => current, apply, saved: () => store.myRanges(), showKeySignature: () => signature,
  }, undefined, false);
  picker.trigger.textContent = 'Choose notes';
  document.querySelector('.notes-home')!.append(picker.dialog);
  document.getElementById('notes')!.prepend(picker.trigger);
}

export function initialRhythms() {
  const result = applyTeachingPreset(defaultGeneration(), generationLevels[1]!);
  if (!result.supported) throw Error(result.reasons.join(' '));
  return { ...result.settings, sixteenthPatterns: selectedSixteenthPatterns(result.settings) };
}

export function rhythmChooser(initial: GenerationSettings, change: (generation: GenerationSettings, prefs: CountingPreferences) => void) {
  let generation = initial;
  const settings = createSettingsPage({
    initialGeneration: generation, initialCounting: defaultCountingPreferences,
    startLabel: 'Use on worksheet',
    back: () => setCountingStep(false),
    generation: value => { generation = value; },
    start: value => {
      settings.finishPresetSelection(true);
      settings.sync(value);
      customDialog.close();
      setCountingStep(false);
      change(generation, value);
    },
    // Worksheets do not change the student's practice defaults.
    isLinked: () => false, saveCountingDefaults() {}, counting() {}, dismiss() {},
  });
  const { customDialog, setCountingStep } = exerciseDialog(settings);
  document.getElementById('editor')!.append(customDialog);
  document.getElementById('rhythm')!.prepend(settings.presetTrigger);
}

export function rhythmSummary(generation: GenerationSettings) {
  const preset = generation.teachingPreset;
  return [preset && !preset.customized ? teachingPresetLabel(preset) : 'Custom',
    generation.meters?.join(', '), generation.measures + (generation.measures === 1 ? ' measure' : ' measures')].join(' · ');
}
