import { button, el, field, numberInput, select } from '../../../shared/ui/components.ts';
import { playablePreset, defaultPreset, instruments, instrumentPresets, normalizePreset } from '../domain/presets.ts';
import { MAX_PLAYERS } from '../engine/multiplayer.ts';
import { relayRoster, speedPresets, type RelayRules } from '../engine/hot-dog.ts';
import type { NotesStore } from '../persistence/store.ts';
import type { noteEntry } from './note-entry.ts';
import { multiplayerPresetSetup } from './multiplayer-preset-setup.ts';
import { memoryPool } from './memory-pool.ts';
import { renderRangeEndpoints } from './setup.ts';
import { rosterIcon } from './roster-icon.ts';

export function hotDogSetup(store: NotesStore, entry: ReturnType<typeof noteEntry>, start: () => void) {
  const node = el('section', 'relay-setup memory-setup');
  const modes = [
    {value:'Quick Play', label:'Same notes for all'},
    {value:'Custom Play', label:'Notes per player'},
  ] as const;
  let mode: typeof modes[number]['value'] = 'Quick Play';
  const tabs = el('div','relay-modes');
  tabs.setAttribute('role','group'); tabs.setAttribute('aria-label','Player note settings');
  const modeButtons = modes.map(({value,label}) => button(label,() => { mode = value; edit(0); }));
  tabs.append(...modeButtons);
  const count = select(Array.from({length: MAX_PLAYERS - 1}, (_, i) => ({value: i+2, label: String(i+2)})), () => edit(0));
  const seatSelect = select([], () => edit(Number(seatSelect.value)));
  seatSelect.setAttribute('aria-label','Choose player');
  const name = el('input', 'control'); name.maxLength = 40;
  const nameField = field('Player name', name);
  const instrument = select([{value:'', label:'Concert pitch'}, ...instruments.map(i => ({value:i.id, label:i.name}))]);
  const method = select([]);
  const speedOptions = Object.entries(speedPresets).map(([value, preset]) => ({
    value, label: preset.increase ? preset.increase + ' BPM · ' + value : 'Stay steady',
  }));
  const speed = select([...speedOptions, {value:'Custom', label:'Custom'}], updateSpeed);
  speed.value = 'Classic';
  const custom = el('div','relay-fields');
  const fields = {
    start: numberInput(20, 300, speedPresets.Classic.start), beats: numberInput(1, 32, 4),
    minimum: numberInput(1, 256, 8), increase: numberInput(0, 100, 5), maximum: numberInput(20, 1000, 180),
  };
  fields.maximum.required = false; fields.maximum.value = ''; fields.maximum.placeholder = 'No limit';
  custom.append(field('Beats per turn', fields.beats),
    field('Minimum turns', fields.minimum), field('BPM increase', fields.increase), field('Maximum BPM (optional)', fields.maximum));
  const go = button('Start relay', start, true);
  const roster = el('div','multiplayer-roster relay-roster');
  const active = el('div','multiplayer-slot selected');
  const editButton = button('',openEditor);
  editButton.append(rosterIcon('edit')); editButton.classList.add('multiplayer-edit');
  editButton.setAttribute('aria-haspopup','dialog');
  const remove = button('',removeSeat);
  remove.append(rosterIcon('remove')); remove.classList.add('multiplayer-delete');
  const add = button('+',addSeat); add.classList.add('multiplayer-add'); add.setAttribute('aria-label','Add player');
  active.append(seatSelect,editButton,remove); roster.append(active,add);
  const shared = button('Edit settings',openEditor);
  shared.setAttribute('aria-label','Edit shared settings');
  shared.setAttribute('aria-haspopup','dialog');
  const namesDialog = el('dialog','multiplayer-player-popover relay-editor');
  const namesTitle = el('h3','','Player names');
  namesTitle.id = 'relay-names-title';
  namesDialog.setAttribute('aria-labelledby',namesTitle.id);
  const nameInputs = el('div');
  namesDialog.append(namesTitle,nameInputs,button('Done',() => namesDialog.close(),true));
  const editNames = button('Names',() => {
    nameInputs.replaceChildren(...slots.slice(1,Number(count.value)+1).map((seat,i) => {
      const input = el('input','control');
      input.maxLength = 40;
      input.value = seat.name;
      input.placeholder = 'Player ' + (i+1);
      input.oninput = () => { seat.name = input.value; };
      return field(input.placeholder,input);
    }));
    namesDialog.showModal();
    nameInputs.querySelector('input')?.select();
  });
  editNames.setAttribute('aria-label','Edit player names');
  editNames.setAttribute('aria-haspopup','dialog');
  const quickRow = el('div','relay-quick'); quickRow.append(field('Players',count),editNames,shared);
  const editor = el('dialog','multiplayer-player-popover relay-editor');
  const editorTitle = el('h3'); editorTitle.id = 'relay-editor-title';
  editor.setAttribute('aria-labelledby',editorTitle.id);
  const poolHost = el('div');
  editor.append(editorTitle,nameField,field('Instrument',instrument),field('Input method',method),
    poolHost,button('Done',() => editor.close(),true));
  const slots = Array.from({length: MAX_PLAYERS + 1}, (_, i) => ({
    id: String(i), instrument:'', preset: defaultPreset, input: 'names', name: 'Player ' + Math.max(1,i),
    pool: memoryPool(sync, 'tuno:relay-pool:' + i + ':'),
  }));
  const storageKey = 'tuno:hot-dog-setup';
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
    if (saved) {
      mode = saved.mode === 'Custom Play' ? 'Custom Play' : 'Quick Play';
      for (const [key,control] of Object.entries({count,speed})) {
        const next = saved[key];
        if ([...control.options].some(o => o.value === next)) control.value = next;
      }
      for (const key of Object.keys(fields) as (keyof typeof fields)[]) fields[key].value = saved.fields[key];
      slots.forEach((seat, i) => {
        const value = saved.slots[i];
        if (value && typeof value.name === 'string' && typeof value.input === 'string') {
          seat.preset = normalizePreset(value.preset, { legacySpellings: true });
          seat.instrument = instruments.find(i => i.id === value.instrument)?.id ?? seat.preset.instrument ?? '';
          seat.input = value.input; seat.name = value.name;
        }
      });
    }
  } catch { /* A fresh setup also works with unavailable storage. */ }
  let index = 0;
  const slot = () => slots[index]!;
  const quick = () => mode === 'Quick Play';
  const picker = multiplayerPresetSetup(store,'relay-',() => quick() ? [] : slots.slice(1,Number(count.value)+1),() => slot().id,false,true);
  picker.rangeTrigger.textContent = 'Choose notes';
  const copied = el('span','muted'); copied.setAttribute('role','status');
  const copy = button('Copy to all',() => {
    for (const seat of slots.slice(1,Number(count.value)+1)) {
      if (seat !== slot()) copySettings(slot(),seat);
    }
    copied.textContent = 'Settings copied to all players.';
  });
  copy.title = 'Copy this instrument, input method and note pool to every player';
  const actions = el('div','relay-toolbar'); actions.append(picker.rangeTrigger,copy,go);
  const rangePreview = el('div','preset-preview range-grid relay-range');
  const selection = el('p','relay-selection muted');
  const pace = el('div','relay-pace');
  pace.setAttribute('role','group'); pace.setAttribute('aria-label','How fast does Uno speed up?');
  pace.append(field('Start at (BPM)',fields.start),field('Speed up by',speed),custom);
  const instructions = el('p', 'arcade-instructions',
    'Read your note before the beats run out to pass Uno. A wrong note or a timeout knocks you out. The last player left wins!');
  node.append(instructions, tabs,quickRow,roster,actions,rangePreview,selection,copied,pace,picker.node,editor,namesDialog);

  function openEditor() {
    editorTitle.textContent = quick() ? 'Shared settings' : 'Edit ' + (slot().name || 'Player ' + index);
    editor.showModal();
    if (!quick()) { name.focus(); name.select(); }
  }
  function copySettings(source: typeof slots[number], target: typeof slots[number]) {
    source.pool.load(source.preset);
    target.instrument = source.instrument;
    target.input = source.input;
    target.preset = source.preset;
    target.pool.load(target.preset);
    target.pool.selectNotes(source.pool.selected()?.pool ?? []);
  }
  function addSeat() {
    const next = Number(count.value)+1;
    if (next > MAX_PLAYERS) return;
    const seat = slots[next]!;
    seat.name = 'Player ' + next;
    seat.preset = defaultPreset; seat.input = 'names'; seat.instrument = '';
    seat.pool.load(defaultPreset); seat.pool.selectNotes(defaultPreset.pool);
    count.value = String(next); edit(next-1); openEditor();
  }
  function removeSeat() {
    const size = Number(count.value);
    if (size <= 2) return;
    for (let i=index;i<size;i++) {
      copySettings(slots[i+1]!,slots[i]!);
      slots[i]!.name = slots[i+1]!.name;
    }
    count.value = String(size-1);
    edit(Math.min(index,size-1)-1); seatSelect.focus();
  }
  function sync() {
    const preset = picker.selected();
    go.disabled = !preset;
    rangePreview.replaceChildren();
    rangePreview.hidden = true;
    if (!preset) { selection.textContent = ''; return; }
    if (slot().preset !== preset && preset.instrument) slot().instrument = preset.instrument;
    instrument.value = slot().instrument;
    slot().preset = preset;
    slot().pool.load(preset);
    const range = slot().pool.selected();
    copy.disabled = !range;
    entry.syncPreset(range ?? preset);
    const options = entry.getInputState().instruments.filter(i => !i.disabled);
    method.replaceChildren(new Option('Note names','names'), new Option('Microphone','mic'),
      ...options.map(i => new Option(i.label, i.value)));
    method.value = slot().input;
    if (!method.value) method.value = slot().input = 'names';
    slot().pool.showInput(slot().input);
    const playable = playablePreset(range, slot().input);
    go.disabled = !playable;
    if (playable) {
      renderRangeEndpoints(rangePreview,playable,store.data.configuration.showKeySignature);
      rangePreview.hidden = false;
    }
    const size = playable?.pool.length ?? 0;
    const subset = size === preset.pool.length ? '' : size + (size === 1 ? ' note' : ' notes');
    selection.textContent = [preset.name,subset,method.selectedOptions[0]?.text].filter(Boolean).join(' · ');
    copied.textContent = '';
  }
  function edit(seat: number) {
    node.dataset.quick = String(quick());
    index = quick() ? 0 : seat + 1;
    seatSelect.replaceChildren(...slots.slice(1, Number(count.value)+1).map((p,i) => new Option(p.name || 'Player '+(i+1),String(i))));
    seatSelect.value = String(seat); name.value = slot().name;
    modeButtons.forEach((tab,i) => tab.setAttribute('aria-pressed',String(mode === modes[i]!.value)));
    quickRow.hidden = !quick(); roster.hidden = copy.hidden = nameField.hidden = quick();
    editButton.setAttribute('aria-label','Edit Player ' + index);
    remove.setAttribute('aria-label','Remove Player ' + index);
    remove.disabled = Number(count.value) <= 2;
    add.disabled = Number(count.value) >= MAX_PLAYERS;
    poolHost.replaceChildren(slot().pool.node);
    picker.rangeContext(quick() ? 'Hot Dog' : slot().name || 'Player ' + index);
    picker.loadRange(slot().preset);
  }
  instrument.onchange = () => {
    slot().instrument = instrument.value;
    picker.loadRange(instrumentPresets.find(p => p.instrument === instrument.value) ?? defaultPreset);
  };
  name.oninput = () => {
    slot().name = name.value;
    seatSelect.selectedOptions[0]!.text = name.value.trim() || 'Player ' + index;
  };
  name.onchange = () => picker.rangeContext(name.value.trim() || 'Player ' + index);
  method.onchange = () => { slot().input = method.value; sync(); };
  function updateSpeed() {
    const preset = speedPresets[speed.value as keyof typeof speedPresets];
    custom.hidden = !!preset;
    if (preset) {
      speed.title = preset.increase ? '+' + preset.increase + ' BPM after at least ' + preset.minimum + ' turns' : 'Same speed all game';
    } else speed.removeAttribute('title');
  }
  picker.onChange(sync); edit(0); updateSpeed();
  return {node, go, configuration() {
    const preset = speedPresets[speed.value as keyof typeof speedPresets];
    for (const input of preset ? [fields.start] : Object.values(fields)) {
      if (!input.reportValidity()) throw Error('Check the highlighted tempo setting.');
    }
    const start = fields.start.valueAsNumber;
    const rules: RelayRules = preset ? {...preset, start} : {
      start, beats:fields.beats.valueAsNumber, minimum:fields.minimum.valueAsNumber,
      increase:fields.increase.valueAsNumber, maximum:fields.maximum.value ? fields.maximum.valueAsNumber : undefined,
    };
    const seats = (quick() ? [slots[0]!] : slots.slice(1, Number(count.value)+1)).map((s,i) => {
      s.pool.load(s.preset);
      const preset = playablePreset(s.pool.selected(), s.input);
      if (!preset) { edit(i); throw Error('Choose at least one note available for this input.'); }
      return {name:s.name, input:s.input, preset:{...preset,instrument:s.instrument || undefined}};
    });
    try {
      localStorage.setItem(storageKey, JSON.stringify({mode, count:count.value, speed:speed.value,
        fields:Object.fromEntries(Object.entries(fields).map(([k,v]) => [k,v.value])),
        slots:slots.map(({name,input,preset,instrument}) => ({name,input,preset,instrument}))}));
    } catch { /* Settings still survive Play Again. */ }
    return {players:relayRoster(seats,Number(count.value),quick(),slots.slice(1).map(s => s.name)), rules};
  }};
}
