import { button, el } from '../../../shared/ui/components.ts';
import { defaultPreset, catalogInstrumentId, instruments, findPresetSource, type Preset } from '../domain/presets.ts';
import { names as brandNames } from '../../../shared/brand/names.ts';
import type { NotesStore } from '../persistence/store.ts';
import { unreadMessages } from '../persistence/unread.ts';
import { captureRange, type RangeSelection } from '../sharing.ts';
import { rangePicker } from './range-picker.ts';

import { openSaved } from '../domain/saved-range.ts';
import { personalChoice, personalRange, rememberRange, restoredPreset, staysHere } from '../persistence/class-range.ts';
export { personalRange };

function savedInstrument() {
  try {
    const known = localStorage.getItem('tunotes:input-instrument') ?? '';
    const id = known === 'piano' ? 'keyboards' : catalogInstrumentId(known.replace(/-(3|4)$/, ''));
    return instruments.find(i => i.id === id);
  } catch { return undefined; }
}
export function personalRangePicker(
  store: NotesStore,
  current: () => RangeSelection | undefined,
  choose: (range: RangeSelection) => void,
  written = false,
) {
  function use(preset: Preset, signature: boolean) {
    const range = captureRange(preset, false, signature);
    rememberRange(store, preset, signature);
    choose(range);
  }
  const picker = rangePicker(
    'class-',
    (id, _adaptive, signature) => {
      const preset = findPresetSource(id, store.data.customPresets, 'catalog');
      if (preset) use(openSaved(preset), signature);
    },
    {
      current: () => current()?.source ?? defaultPreset,
      apply: (s, signature) => use(openSaved(s), signature),
      saved: () => store.myRanges(),
      refuses: source => staysHere(source, written),
      unread: () => unreadMessages(store.data, brandNames.tunotes),
      showKeySignature: () => !!current()?.showKeySignature,
    },
    undefined,
    false,
    { recent: true },
  );
  picker.trigger.hidden = true;
  return {
    dialog: picker.dialog,
    trigger: picker.trigger,
    open: () => picker.openInstrument(current()?.source.instrument ?? savedInstrument()?.id),
  };
}

/** The student's own choice when this activity cannot use it. */
function waiting(store: NotesStore, written: boolean) {
  const profile = store.profile(), id = profile?.defaultPresetId ?? store.data.configuration.presetId;
  const choice = personalChoice(store);
  // With Chromatic Tug open, a saved range goes by the name that its owner gave it.
  const source = (choice && store.tugRanges ? restoredPreset(store, choice) : choice?.range.source) ?? findPresetSource(id, store.data.customPresets, 'catalog');
  return source && staysHere(source, written) ? source.name : undefined;
}
export function chooseClassRange(store: NotesStore, label: string, proceed: (range: RangeSelection) => void, direct = false, written = false) {
  const node = el('section', 'card class-range'),
    summary = el('p');
  let selected = personalRange(store, written);
  const instrument = savedInstrument();
  const kept = selected ? undefined : waiting(store, written);
  const refresh = () => {
    summary.textContent = selected
      ? [!selected.source.instrument && instrument?.name, selected.source.name].filter(Boolean).join(' · ')
      : (kept ? `“${kept}” can’t be used in a class yet. ` : '') + 'Choose your instrument and note range.';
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
    written,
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
