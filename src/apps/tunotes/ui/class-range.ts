import { button, el } from '../../../shared/ui/components.ts';
import { defaultPreset, instruments, findPresetSource, normalizePreset, type Preset } from '../domain/presets.ts';
import type { NotesStore } from '../persistence/store.ts';
import { captureRange, validateRange, type RangeSelection } from '../sharing.ts';
import { rangePicker } from './range-picker.ts';

const personalKey = 'tunotes:class-personal-range';
function savedInstrument() {
  const known = localStorage.getItem('tunotes:input-instrument') ?? '';
  return instruments.find((i) => i.id === (known === 'piano' ? 'keyboards' : known.replace(/-(3|4)$/, '')));
}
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
export function personalRangePicker(
  store: NotesStore,
  current: () => RangeSelection | undefined,
  choose: (range: RangeSelection) => void,
) {
  function use(preset: Preset, signature: boolean) {
    const range = captureRange(preset, false, signature);
    localStorage.setItem(personalKey, JSON.stringify(range));
    choose(range);
  }
  const picker = rangePicker(
    'class-',
    (id, _adaptive, signature) => {
      const preset = findPresetSource(id, store.data.customPresets, 'catalog');
      if (preset) use(normalizePreset(preset), signature);
    },
    {
      current: () => current()?.source ?? defaultPreset,
      apply: (s, signature) => use(normalizePreset(s), signature),
      saved: () => store.data.customPresets,
      showKeySignature: () => !!current()?.showKeySignature,
    },
    undefined,
    false,
  );
  picker.trigger.hidden = true;
  return {
    dialog: picker.dialog,
    trigger: picker.trigger,
    open: () => picker.openInstrument(current()?.source.instrument ?? savedInstrument()?.id),
  };
}

export function chooseClassRange(store: NotesStore, label: string, proceed: (range: RangeSelection) => void, direct = false) {
  const node = el('section', 'card class-range'),
    summary = el('p');
  let selected = personalRange(store);
  const instrument = savedInstrument();
  const refresh = () => {
    summary.textContent = selected
      ? [!selected.source.instrument && instrument?.name, selected.source.name].filter(Boolean).join(' · ')
      : 'Choose your instrument and note range.';
    start.disabled = !selected;
    change.textContent = selected ? 'Change' : 'Choose instrument';
  };
  const picker = personalRangePicker(
    store,
    () => selected,
    (range) => {
      selected = range;
      if (direct) proceed(range);
      else refresh();
    },
  );
  const change = button('Change', picker.open);
  const start = button(
    label,
    () => {
      if (selected) proceed(selected);
    },
    true,
  );
  node.append(el('h2', '', 'Your note range'), summary, change, start, picker.trigger, picker.dialog);
  refresh();
  if (!selected && instrument) change.textContent = 'Choose range';
  if (direct) queueMicrotask(picker.open);
  return node;
}
