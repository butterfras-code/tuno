import { activeRoom } from '../../../shared/classroom/connection.ts';
import type { DoSystem } from '../domain/solfege.ts';
import { decodeInput, encodeInput } from '../domain/input.ts';
import { gameNotes, type RelaySettings } from '../arcade-sharing.ts';
import { resolveSharedPreset } from '../sharing.ts';
import { actionButton, button, el, field, recommendAction, numberInput, segmentedOption, select } from '../../../shared/ui/components.ts';
import { createArcadeArtwork } from '../../../shared/ui/arcade-artwork.ts';
import { selectedPitches, playablePreset, defaultPreset, catalogInstrumentId, instruments, instrumentPresets, normalizePreset } from '../domain/presets.ts';
import { MAX_PLAYERS } from '../engine/multiplayer.ts';
import { relayPresetRules, relayRoster, speedPresets, type RelayRules } from '../engine/hot-dog.ts';
import type { NotesStore } from '../persistence/store.ts';
import type { InputMode, InputState, noteEntry } from './note-entry.ts';
import { multiplayerPresetSetup } from './multiplayer-preset-setup.ts';
import { memoryPool } from './memory-pool.ts';
import { renderRangeEndpoints } from './setup.ts';
import { rosterIcon } from './roster-icon.ts';
import { startInputControl } from './start-input-control.ts';

type NoteAssignment = 'Quick Play' | 'Custom Play';
type SpeedPreset = keyof typeof speedPresets;
const speedOptions = [...Object.keys(speedPresets) as SpeedPreset[], 'Custom'] as const;
const defaultPace = relayPresetRules('Classic', 2);

export function hotDogSetup(store: NotesStore, entry: ReturnType<typeof noteEntry>, start: () => void, assigned?: RelaySettings) {
  const node = el('section', 'relay-setup memory-setup practice-layout');
  const doghouse = el('input'); doghouse.type = 'checkbox'; doghouse.checked = assigned?.doghouse !== false;
  const doghouseField = field('Doghouse – Practice your way back into the game!', doghouse);
  doghouseField.hidden = activeRoom()?.role !== 'teacher' && !new URLSearchParams(location.search).has('lesson');
  doghouse.addEventListener('change', () => save());
  let mode: NoteAssignment = 'Quick Play';
  let selectedSeat = 1;
  let speed: SpeedPreset | 'Custom' = activeRoom()?.role === 'teacher' ? 'Steady' : 'Classic';
  const count = select(Array.from({length: MAX_PLAYERS - 1}, (_, i) => ({value: i+2, label: String(i+2)})), () => {
    selectedSeat = Math.min(selectedSeat, Number(count.value));
    save();
    refresh();
  });
  const fields = {
    start: numberInput(20, 300, defaultPace.start),
    increase: numberInput(0, 100, defaultPace.increase),
    rounds: numberInput(1, 256, defaultPace.rounds),
    maximum: numberInput(20, 1000, 180),
  };
  fields.maximum.required = false; fields.maximum.value = ''; fields.maximum.placeholder = 'No limit';
  const slots = Array.from({length: MAX_PLAYERS + 1}, (_, i) => ({
    id: String(i), instrument:'', preset: defaultPreset, input: 'names', name: 'Player ' + Math.max(1,i),
    pool: memoryPool(syncDraft, 'tuno:relay-pool:' + i + ':', !assigned),
  }));
  type Seat = typeof slots[number];
  let notesChosen = !!assigned;
  const storageKey = 'tuno:hot-dog-setup';
  if (assigned) {
    mode = assigned.seats.length === 1 ? 'Quick Play' : 'Custom Play';
    speed = assigned.speed;
    count.value = String(assigned.players);
    store.data.configuration.showKeySignature = assigned.showKeySignature;
    if (assigned.pace) {
      for (const key of Object.keys(fields) as (keyof typeof fields)[]) {
        fields[key].value = String(assigned.pace[key] ?? '');
      }
    }
    assigned.seats.forEach((value,index) => {
      const seat = slots[mode === 'Quick Play' ? 0 : index+1]!;
      seat.preset = resolveSharedPreset(value.source,true);
      seat.input = value.input;
      seat.instrument = value.instrument;
      seat.pool.load(seat.preset);
      seat.pool.selectNotes(selectedPitches(seat.preset, value.notes));
      if (decodeInput(value.input).mode === 'instrument') {
        entry.syncPreset(seat.pool.selected()!);
        if (!entry.getInputState().instruments.some(i => i.value === value.input && !i.disabled))
          seat.input = 'piano';
      }
    });
  } else try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
    if (saved) {
      doghouse.checked = saved.doghouse !== false;
      mode = saved.mode === 'Custom Play' ? 'Custom Play' : 'Quick Play';
      if ([...count.options].some(option => option.value === saved.count)) count.value = saved.count;
      speed = speedOptions.find(option => option === saved.speed) ?? speed;
      for (const key of Object.keys(fields) as (keyof typeof fields)[]) {
        if (typeof saved.fields?.[key] === 'string') fields[key].value = saved.fields[key];
      }
      if (saved.fields && typeof saved.fields.rounds !== 'string') {
        // Convert a saved turn threshold using the saved starting roster.
        const minimum = Number(saved.fields.minimum);
        if (Number.isInteger(minimum) && minimum >= 1 && minimum <= 256)
          fields.rounds.value = String(Math.ceil(minimum / Number(count.value)));
        // A named preset with an overridden start is now a custom pace.
        if (speed !== 'Custom' && fields.start.validity.valid && fields.start.valueAsNumber !== defaultPace.start) {
          const preset = relayPresetRules(speed, Number(count.value));
          fields.rounds.value = String(preset.rounds);
          fields.increase.value = String(preset.increase);
          fields.maximum.value = '';
          speed = 'Custom';
        }
      }
      slots.forEach((seat, i) => {
        const value = saved.slots?.[i];
        if (value && typeof value.name === 'string' && typeof value.input === 'string') {
          seat.preset = normalizePreset(value.preset, { legacySpellings: true });
          seat.instrument = instruments.find(i => i.id === catalogInstrumentId(value.instrument))?.id ?? seat.preset.instrument ?? '';
          seat.input = value.input; seat.name = value.name;
        }
      });
      notesChosen = saved.notesChosen === true || mode === 'Custom Play' || slots[0]!.preset.id !== defaultPreset.id;
    }
  } catch { /* A fresh setup also works with unavailable storage. */ }

  let draft: { seats: Seat[]; count: number; showSignature?: boolean; finishPools: ((save: boolean) => void)[] } | undefined;
  let index = 0;
  const current = () => draft?.seats[index];
  const playerName = (seat: Seat, position: number) => seat.name.trim() || 'Player ' + position;
  const picker = multiplayerPresetSetup(store,'relay-',() => index ? draft?.seats.slice(1,(draft?.count ?? 0)+1) ?? [] : [],
    () => current()?.id ?? '',false,true,{
      get: () => draft?.showSignature ?? store.data.configuration.showKeySignature ?? false,
      set: value => { if (draft) draft.showSignature = value; },
    });
  picker.rangeTrigger.textContent = 'Choose range';
  const editor = el('dialog','multiplayer-player-popover relay-editor');
  const editorTitle = el('h3'); editorTitle.id = 'relay-editor-title';
  editor.setAttribute('aria-labelledby',editorTitle.id);
  const seatSelect = select([], () => edit(Number(seatSelect.value)));
  seatSelect.setAttribute('aria-label','Choose player');
  const roster = el('div','multiplayer-roster relay-roster');
  const active = el('div','multiplayer-slot selected');
  const remove = button('',removeSeat);
  remove.append(rosterIcon('remove')); remove.classList.add('multiplayer-delete');
  const add = button('+',addSeat); add.classList.add('multiplayer-add'); add.setAttribute('aria-label','Add player');
  active.append(seatSelect,remove); roster.append(active,add);
  const name = el('input','control'); name.maxLength = 40;
  const nameField = field('Player name',name);
  const instrument = select([{value:'', label:'Concert pitch'}, ...instruments.map(i => ({value:i.id, label:i.name}))]);
  const method = select([]);
  const methodField = field('Input method',method);
  const poolHost = el('div');
  const copyStatus = el('p','muted relay-copy-status'); copyStatus.setAttribute('role','status');
  const copy = button('Copy to all',() => {
    const source = current();
    if (!draft || !source) return;
    for (const seat of draft.seats.slice(1,draft.count+1)) {
      if (seat !== source) copySettings(source,seat);
    }
    copyStatus.textContent = 'Settings copied to all players.';
  });
  const noteActions = el('div','relay-editor-actions'); noteActions.append(picker.rangeTrigger,copy);
  const editorStatus = el('p','feedback relay-editor-status'); editorStatus.setAttribute('role','alert');
  const done = button('Use notes',applyNotes,true);
  const editorFooter = el('div','relay-editor-actions'); editorFooter.append(button('Cancel',() => finishNotes(false)),done);
  editor.append(editorTitle,roster,nameField,noteActions,field('Instrument',instrument),methodField,poolHost,copyStatus,editorStatus,editorFooter);
  editor.addEventListener('cancel',event => { event.preventDefault(); finishNotes(false); });

  const namesDialog = el('dialog','multiplayer-player-popover relay-editor');
  const namesTitle = el('h3','','Player names');
  namesTitle.id = 'relay-names-title';
  namesDialog.setAttribute('aria-labelledby',namesTitle.id);
  const nameInputs = el('div');
  const nameFooter = el('div','relay-editor-actions');
  nameFooter.append(button('Cancel',() => namesDialog.close()),button('Done',() => {
    [...nameInputs.querySelectorAll('input')].forEach((input,i) => { slots[i+1]!.name = input.value; });
    namesDialog.close();
    save();
    refresh();
  },true));
  namesDialog.append(namesTitle,nameInputs,nameFooter);
  const editNames = button('Names',() => {
    nameInputs.replaceChildren(...slots.slice(1,Number(count.value)+1).map((seat,i) => {
      const input = el('input','control');
      input.maxLength = 40;
      input.value = seat.name;
      input.placeholder = 'Player ' + (i+1);
      return field(input.placeholder,input);
    }));
    namesDialog.showModal();
    nameInputs.querySelector('input')?.select();
  });
  editNames.setAttribute('aria-label','Edit player names');
  editNames.setAttribute('aria-haspopup','dialog');
  const players = el('div','relay-quick teacher-local-settings'); players.append(field('Players',count),editNames);

  const pace = el('section','relay-pace mode-pill-selector');
  const paceTitle = el('h2','','Relay settings'); paceTitle.id = 'relay-settings-title';
  pace.setAttribute('aria-labelledby',paceTitle.id);
  const presets = el('fieldset','practice-mode-choices relay-presets');
  presets.setAttribute('aria-label','Speed preset');
  presets.append(...speedOptions.map(option => segmentedOption({
    label: option, content: el('span','',option), type:'radio', name:'hot-dog-speed',
    value:option, checked:speed === option,
    changed: input => {
      if (!input.checked) return;
      speed = option;
      updateSpeed();
      save();
    },
  }).label));
  const tempoSummary = el('dl','relay-pace-values');
  const custom = el('div','relay-pace-values');
  const labels = { start:'Starting BPM', increase:'BPM increase', rounds:'After rounds', maximum:'Max BPM' };
  const tempoValues = (Object.keys(fields) as (keyof typeof fields)[]).map(key => {
    const item = el('div');
    const output = el('dd');
    item.append(el('dt','field-label',labels[key]),output);
    tempoSummary.append(item);
    const input = fields[key];
    custom.append(field(labels[key],input));
    input.addEventListener('input',() => {
      updateSpeed();
      save();
    });
    return output;
  });
  const tempoForecast = el('p','muted relay-pace-forecast');
  tempoForecast.setAttribute('role','status');
  pace.append(paceTitle,presets,tempoSummary,custom,tempoForecast,doghouseField);
  const how = el('details','relay-help teacher-local-settings');
  how.append(el('summary','','How to play'),el('p','arcade-instructions',
    'You have four beats to read your note. Hand the device to the player named on the pass screen so they can start their turn. A round ends once everyone still in has had a turn. A wrong note or a timeout knocks you out. The last player left wins!'));

  const choose = el('div','relay-note-actions ui-controls');
  function notesAction(label: string, seat: boolean) {
    const choice = actionButton('alternative','',() => openEditor(seat ? selectedSeat : 0));
    choice.append(el('span','','Choose Notes'),el('small','relay-note-action-scope',label));
    choice.setAttribute('aria-haspopup','dialog');
    if (seat) choice.classList.add('teacher-local-settings');
    choose.append(choice);
    return choice;
  }
  const allNotes = notesAction('for all', false);
  notesAction('per player', true);
  const go = actionButton('cta', 'Start Relay',() => {
    if (speed !== 'Custom' || Object.values(fields).every(input => input.reportValidity())) start();
  });
  let sharedInput = entry.getInputState();
  const initialInput = decodeInput(slots[0]!.input);
  let sharedSystem: DoSystem = initialInput.mode === 'solfege' ? initialInput.system : 'movable';
  try {
    if (initialInput.mode !== 'solfege' && localStorage.getItem('tunotes:do-system') === 'fixed') sharedSystem = 'fixed';
  } catch { /* Session-only choice. */ }
  const split = startInputControl(go,{
    allowMic: true,
    solfege: {
      get system() { return sharedInput.mode === 'solfege' && slots[0]!.input === 'movable-do' && entry.solfege.movableAvailable ? 'movable' : 'fixed'; },
      get movableAvailable() { return entry.solfege.movableAvailable; },
      setSystem(value) {
        sharedSystem = value;
        try { if (!assigned) localStorage.setItem('tunotes:do-system',value); } catch { /* Session-only choice. */ }
        setSharedInput(encodeInput('solfege', sharedInput.selectedInstrument.value, value));
      },
    },
    getInputState: () => sharedInput,
    setMethod: (input: InputMode) => setSharedInput(encodeInput(input, sharedInput.selectedInstrument.value, sharedSystem)),
    selectInstrument: setSharedInput,
  },{
    micInstructions: 'The microphone starts with the relay. Choose an instrument in Choose Notes for All to set the transposition.',
    perPlayer: { active: () => mode === 'Custom Play', open: () => { openEditor(selectedSeat); method.focus(); } },
  });
  const actions = el('div','activity-setup-toolbar relay-toolbar'); actions.append(choose,split.node);
  const rangePreview = el('div','preset-preview range-grid relay-range');
  const preview = el('div','relay-preview');
  preview.append(rangePreview, createArcadeArtwork('hot-dog'));
  const selection = el('p','relay-selection muted'); selection.setAttribute('role','status');
  node.append(actions,players,preview,selection,how,pace,picker.node,editor,namesDialog);

  function save() {
    if (assigned) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify({notesChosen,doghouse:doghouse.checked,mode, count:count.value, speed,
        fields:Object.fromEntries(Object.entries(fields).map(([k,v]) => [k,v.value])),
        slots:slots.map(({name,input,preset,instrument}) => ({name,input,preset,instrument}))}));
    } catch { /* The configuration remains in memory. */ }
  }
  function openEditor(seat: number) {
    const seats = slots.map(value => ({...value}));
    draft = {seats, count:Number(count.value),
      finishPools:seats.map(value => value.pool.beginEdit())};
    editorTitle.textContent = seat ? 'Choose Notes per Player' : 'Choose Notes for All';
    roster.hidden = copy.hidden = nameField.hidden = methodField.hidden = !seat;
    edit(seat);
    editor.showModal();
  }
  function finishNotes(apply: boolean) {
    if (!draft) return;
    for (const finish of draft.finishPools) finish(apply);
    if (apply) {
      notesChosen = true;
      slots.splice(0,slots.length,...draft.seats);
      mode = index ? 'Custom Play' : 'Quick Play';
      if (index) selectedSeat = index;
      count.value = String(draft.count);
      const {showSignature} = draft;
      if (showSignature !== undefined && showSignature !== (store.data.configuration.showKeySignature ?? false)) {
        store.update(data => { data.configuration.showKeySignature = showSignature; });
      }
      save();
    }
    draft = undefined;
    editor.close();
    refresh();
  }
  function applyNotes() {
    if (!draft) return;
    const seats = index ? draft.seats.slice(1,draft.count+1) : [draft.seats[0]!];
    const missing = seats.findIndex(seat => {
      const range = selectedRange(seat);
      return !range || (index !== 0 && !playablePreset(range,seat.input));
    });
    if (missing >= 0) {
      edit(index ? missing+1 : 0);
      editorStatus.textContent = 'Choose at least one note available for this input.';
      return;
    }
    finishNotes(true);
  }
  function copySettings(source: Seat, target: Seat) {
    source.pool.load(source.preset);
    target.instrument = source.instrument;
    target.input = source.input;
    target.preset = source.preset;
    target.pool.load(target.preset);
    target.pool.selectNotes(source.pool.selected()?.pool ?? []);
  }
  function addSeat() {
    if (!draft || draft.count >= MAX_PLAYERS) return;
    const next = ++draft.count;
    const seat = draft.seats[next]!;
    Object.assign(seat,{name:'Player ' + next, preset:defaultPreset, input:'names', instrument:''});
    seat.pool.load(defaultPreset); seat.pool.selectNotes(defaultPreset.pool);
    edit(next); name.focus(); name.select();
  }
  function removeSeat() {
    if (!draft || draft.count <= 2) return;
    for (let i=index;i<draft.count;i++) {
      copySettings(draft.seats[i+1]!,draft.seats[i]!);
      draft.seats[i]!.name = draft.seats[i+1]!.name;
    }
    draft.count--;
    edit(Math.min(index,draft.count)); seatSelect.focus();
  }
  function playingRange(seat: Seat) {
    return playablePreset(selectedRange(seat),seat.input);
  }
  function selectedRange(seat: Seat) {
    seat.pool.load(seat.preset);
    return seat.pool.selected();
  }
  function inputState(seat: Seat): InputState {
    entry.syncPreset(selectedRange(seat) ?? seat.preset);
    const state = entry.getInputState();
    const chosen = state.instruments.find(item => !item.disabled && item.value === seat.input);
    const instrumentChoice = chosen ?? state.instruments.find(item => !item.disabled &&
      (item.value === seat.instrument || item.value.startsWith(seat.instrument + '-')))
      ?? state.instruments.find(item => item.value === 'piano')!;
    const requested = decodeInput(seat.input).mode;
    const mode = requested === 'instrument' && !chosen ? 'names' : requested;
    const transposition = instruments.find(item => item.id === seat.instrument);
    return {...state, mode, selectedInstrument:instrumentChoice, instrumentChosen:!!chosen,
      instruments:state.instruments.map(item => ({...item,selected:item === instrumentChoice})),
      mic:{...state.mic,live:false,transpositionShort:transposition?.transpose ? transposition.name : 'Concert pitch'}};
  }
  function syncDraft() {
    const seat = current();
    const preset = picker.selected();
    if (!seat || !preset) return;
    if (seat.preset !== preset && preset.instrument) seat.instrument = preset.instrument;
    seat.preset = preset;
    instrument.value = seat.instrument;
    const state = inputState(seat);
    const movable = new Option('Solfège · Movable Do','movable-do');
    movable.disabled = !entry.solfege.movableAvailable;
    method.replaceChildren(new Option('Note names','names'),new Option('Solfège · Fixed Do','fixed-do'),movable,new Option('Microphone','mic'),
      ...state.instruments.filter(item => !item.disabled).map(item => new Option(item.label,item.value)));
    method.value = movable.disabled && seat.input === movable.value ? 'fixed-do' : seat.input;
    if (!method.value) method.value = seat.input = 'names';
    seat.pool.showInput(seat.input);
    copy.disabled = !playingRange(seat);
    editorStatus.textContent = '';
    copyStatus.textContent = '';
  }
  function edit(seat: number) {
    if (!draft) return;
    index = seat;
    const selected = draft.seats[seat]!;
    editor.dataset.shared = String(!seat);
    seatSelect.replaceChildren(...draft.seats.slice(1,draft.count+1).map((p,i) => new Option(playerName(p,i+1),String(i+1))));
    seatSelect.value = String(seat);
    name.value = selected.name;
    remove.setAttribute('aria-label','Remove Player ' + seat);
    remove.disabled = draft.count <= 2;
    add.disabled = draft.count >= MAX_PLAYERS;
    poolHost.replaceChildren(selected.pool.node);
    picker.rangeContext(seat ? playerName(selected,seat) : 'All Players');
    picker.loadRange(selected.preset);
  }
  instrument.onchange = () => {
    const seat = current()!;
    seat.instrument = instrument.value;
    picker.loadRange(instrumentPresets.find(p => p.instrument === instrument.value) ?? defaultPreset);
  };
  name.oninput = () => {
    const seat = current()!;
    seat.name = name.value;
    seatSelect.selectedOptions[0]!.text = playerName(seat,index);
    picker.rangeContext(playerName(seat,index));
  };
  method.onchange = () => { current()!.input = method.value; syncDraft(); };
  function setSharedInput(input: string) {
    slots[0]!.input = input;
    refresh();
    save();
  }
  function refresh() {
    const shared = slots[0]!;
    const choice = decodeInput(shared.input);
    if (choice.mode === 'solfege') sharedSystem = choice.system;
    sharedInput = inputState(shared);
    if (sharedInput.mode === 'names') shared.input = 'names';
    split.sync();
    const seat = mode === 'Quick Play' ? shared : slots[selectedSeat]!;
    const range = playingRange(seat);
    rangePreview.replaceChildren();
    rangePreview.hidden = !range;
    if (range) renderRangeEndpoints(rangePreview,range,store.data.configuration.showKeySignature);
    go.disabled = mode === 'Quick Play' && !range;
    recommendAction(go, notesChosen && !go.disabled);
    recommendAction(allNotes, !notesChosen || go.disabled);
    const scope = mode === 'Quick Play' ? 'Shared notes' : 'Notes per player · ' + playerName(seat,selectedSeat);
    const size = range?.pool.length ?? 0;
    const subset = size === seat.preset.pool.length ? '' : size + (size === 1 ? ' note' : ' notes');
    const inputLabel = seat.input === 'names' ? 'Note names' : decodeInput(seat.input).mode === 'solfege' ? 'Solfège' : seat.input === 'mic' ? 'Microphone'
      : sharedInput.instruments.find(item => item.value === seat.input)?.label;
    selection.textContent = [scope,seat.preset.name,range ? subset : 'Choose notes or change the input method',inputLabel].filter(Boolean).join(' · ');
    updateSpeed();
  }
  function relayRules(): RelayRules {
    if (speed !== 'Custom') return relayPresetRules(speed,Number(count.value));
    return {
      start:fields.start.valueAsNumber, beats:defaultPace.beats, rounds:fields.rounds.valueAsNumber,
      increase:fields.increase.valueAsNumber, maximum:fields.maximum.value ? fields.maximum.valueAsNumber : undefined,
    };
  }
  function updateSpeed() {
    const isCustom = speed === 'Custom';
    custom.hidden = !isCustom;
    tempoSummary.hidden = isCustom;
    const rules = relayRules();
    const capBelowStart = isCustom && fields.start.validity.valid && rules.maximum !== undefined && rules.maximum < rules.start;
    const capError = capBelowStart ? 'Max BPM must be at least the starting BPM.' : '';
    fields.maximum.setCustomValidity(capError);
    tempoForecast.classList.toggle('relay-pace-error',capBelowStart);
    if (!isCustom) {
      const values = [String(rules.start), rules.increase ? '+' + rules.increase : 'None',
        rules.increase ? String(rules.rounds) : '—', 'No limit'];
      tempoValues.forEach((output,i) => { output.textContent = values[i]!; });
    }
    if (isCustom && Object.values(fields).some(input => !input.validity.valid)) {
      tempoForecast.textContent = capError;
      tempoForecast.hidden = !capError;
      return;
    }
    const nextBpm = Math.min(rules.maximum ?? Infinity, rules.start + rules.increase);
    tempoForecast.hidden = false;
    tempoForecast.textContent = nextBpm === rules.start ? 'The tempo stays the same throughout the relay.'
      : 'Round ' + (rules.rounds + 1) + ' starts at ' + nextBpm + ' BPM.';
    // The Worker uses the ready roster for live presets. The local player
    // selector only governs pass-and-play, including independent practice.
    if (activeRoom()?.role === 'teacher' && speed !== 'Custom' && rules.increase) {
      const paired = (local: string, live: string) => [
        el('span', 'teacher-local-settings', local), el('span', 'relay-live-pace', live),
      ];
      const rounds = tempoValues[2]!;
      rounds.replaceChildren(...paired(String(rules.rounds), 'By class size'));
      const threshold = speedPresets[speed].turns;
      tempoForecast.replaceChildren(...paired(tempoForecast.textContent,
        `With ${threshold} or more ready players, the tempo rises every round. Smaller groups get more rounds at each tempo.`));
    }
  }

  function capture(): RelaySettings {
    if (speed === 'Custom' && Object.values(fields).some(input => !input.validity.valid))
      throw Error('Check the highlighted tempo setting.');
    const players = Number(count.value);
    const seats = (mode === 'Quick Play' ? [slots[0]!] : slots.slice(1,players+1)).map(seat => ({
      ...gameNotes(selectedRange(seat),seat.input), instrument:seat.instrument,
    }));
    const {beats, ...pace} = relayRules();
    return {doghouse:doghouse.checked,players,seats,speed,showKeySignature:!!store.data.configuration.showKeySignature,
      ...(speed === 'Custom' ? {pace} : {})};
  }
  picker.onChange(syncDraft); refresh();
  return {node, capture, refresh, closeInput:split.close, dispose:split.dispose, configuration() {
    if (speed === 'Custom' && Object.values(fields).some(input => !input.validity.valid))
      throw Error('Check the highlighted tempo setting.');
    const rules = relayRules();
    const quick = mode === 'Quick Play';
    const seats = (quick ? [slots[0]!] : slots.slice(1,Number(count.value)+1)).map((seat,i) => {
      const preset = playingRange(seat);
      if (!preset) {
        openEditor(quick ? 0 : i+1);
        throw Error('Choose at least one note available for this input.');
      }
      return {name:seat.name, input:seat.input, preset:{...preset,instrument:seat.instrument || undefined}};
    });
    save();
    return {players:relayRoster(seats,Number(count.value),quick,slots.slice(1).map(s => s.name)), rules};
  }};
}
