import { movableReady, syllableFor, type DoSystem } from '../domain/solfege.ts';
import { letters } from '../domain/notation.ts';
import { microphoneInput, type MicSnapshot } from './microphone-input.ts';
import type { MicrophoneHoldOptions } from '../engine/microphone.ts';
import { fingerHeld, isOpenFingering } from '../../../shared/input/fingering-code.ts';
import { keyboardAnswers } from './keyboard-answers.ts';
import { fingeringResize, type FingerPosition, type FingerSize } from '../../../shared/input/fingering-resize.ts';
import { fingeringInput } from '../../../shared/input/fingering-input.ts';
import { arrangementDirection } from './valve-arrangement.ts';
import { fingerSpacing, spacingPresets } from '../../../shared/input/fingering-layout.ts';
import type { FingerSpacing } from '../../../shared/input/fingering-layout.ts';
import { FingeringPolicy, type FingeringTiming } from '../engine/fingering-policy.ts';
import { fingeringFor } from '../domain/fingering.ts';
import type { NoteAnswer } from '../domain/fingering.ts';
import { chromatic } from '../domain/notation.ts';
import type { Preset } from '../domain/presets.ts';
import { fingeringStartTip } from './fingering-start-tip.ts';
import { el } from '../../../shared/ui/components.ts';
import { missingAccidentalHint } from '../domain/keyboard-guidance.ts';
import { spelling } from '../domain/notation.ts';
import type { Accidental, Letter, WrittenPitch } from '../domain/notation.ts';
import type { Practice, PromptToken } from '../engine/practice.ts';
import { answerControls } from './answers.ts';
import { answerFeedback } from './answer-feedback.ts';

export const keyboardGuidanceKey = 'tunotes:keyboard-accidental-guidance';
export type InputMode = 'names' | 'instrument' | 'mic' | 'solfege';
export type InstrumentChoiceState = Readonly<{
  value: string;
  label: string;
  disabled: boolean;
  reason: string;
  selected: boolean;
}>;
export type InputState = Readonly<{
  mode: InputMode;
  instrumentChosen: boolean;
  selectedInstrument: { value: string; label: string };
  instruments: InstrumentChoiceState[];
  anyInstrumentDisabled: boolean;
  mic: MicSnapshot;
}>;

/** Shared entry surface and feedback lifecycle for every note-reading mode. */
export function noteEntry(accept: (answer: NoteAnswer, token: PromptToken) => void, options: {
  movableDoAllowed?: (preset: Preset) => boolean;
  concurrentPointers?: boolean;
  submitOnPress?: boolean;
  fingeringTiming?: FingeringTiming;
  fingering?: boolean;
  disableFingeringWhenLocked?: boolean;
  allowMic?: boolean;
  showMicPitch?: () => boolean;
  micPolicy?: MicrophoneHoldOptions;
  shared?: boolean;
  timedPrompts?: () => boolean;
  currentPitch?: () => WrittenPitch | undefined;
  onMethodChange?: () => void;
  guidance: () => boolean;
  showKeySignature: () => boolean | undefined;
  disableGuidance: () => void;
}) {
  const allowMic = options.allowMic !== false;
  const inputListeners = new Set<() => void>();
  const notifyInput = () => { for (const listener of inputListeners) listener(); };
  const microphone = microphoneInput(accept, notifyInput, options.micPolicy, options.showMicPitch, options.shared);
  let system: DoSystem = 'movable';
  let currentPreset: Preset | undefined;
  const allowsMovable = options.movableDoAllowed ?? movableReady;
  const canMove = () => !!currentPreset && allowsMovable(currentPreset);
  const effectiveSystem = () => canMove() ? system : 'fixed';
  const doLetter = () => method === 'solfege' ? effectiveSystem() === 'fixed' ? 'C' : currentPreset?.key.tonic.letter : undefined;
  const answers = answerControls((value,token) => {
    const tonic = doLetter();
    accept(tonic ? {kind:'solfege',syllable:syllableFor(value.letter,tonic),doLetter:tonic} : value,token);
  }, {...options,doLetter});
  const feedback = answerFeedback();
  const status = el('p', 'feedback'); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
  const statusText = el('span');
  const dismiss = el('button', 'control keyboard-guidance-dismiss', 'Dismiss accidental reminders');
  dismiss.type = 'button'; dismiss.hidden = true;
  dismiss.addEventListener('click', () => { options.disableGuidance(); dismiss.hidden = true; feedback.clear(); });
  status.append(statusText, dismiss);
  let prompt = '';
  let method = 'names';
  let inputPaused = false;
  let supported = false;
  const instruments = [
    ...['violin','viola','cello','double-bass'].map(instrument => ({value: instrument, label: instrument === 'double-bass' ? 'Double bass' : instrument[0]!.toUpperCase() + instrument.slice(1), instrument, valves: 3 as const})),
    { value: 'piano', label: 'Piano', instrument: undefined, valves: 3 as const },
    { value: 'trumpet-bb', label: 'B♭ Trumpet', instrument: 'trumpet-bb', valves: 3 as const },
    { value: 'horn-f', label: 'Horn in F (Dbl)', instrument: 'horn-f', valves: 3 as const },
    { value: 'euphonium-3', label: 'Euphonium – 3V', instrument: 'euphonium', valves: 3 as const },
    { value: 'euphonium-4', label: 'Euphonium – 4V', instrument: 'euphonium', valves: 4 as const },
    { value: 'tuba-3', label: 'B♭ Tuba – 3V', instrument: 'tuba', valves: 3 as const },
    { value: 'tuba-4', label: 'B♭ Tuba – 4V', instrument: 'tuba', valves: 4 as const },
  ];
  const pianoInstrument = instruments.find(item => item.value === 'piano')!;
  let selectedInstrument = pianoInstrument;
  let presetInstrument: string | undefined;
  let initialized = false;
  let instrumentChosen = false;
  let lastUpdate: Parameters<typeof answers.update> | undefined;
  const methodStorageKey = 'tunotes:input-method';
  const instrumentStorageKey = 'tunotes:input-instrument';
  const saveInputPreference = () => {
    if (!options.fingering || options.shared) return;
    const savedMode: InputMode = method === 'names' || method === 'solfege' || (allowMic && method === 'mic') ? method : 'instrument';
    try {
      localStorage.setItem(methodStorageKey, savedMode);
      if (instrumentChosen) localStorage.setItem(instrumentStorageKey, selectedInstrument.value);
    } catch { /* Session-only preference. */ }
  };
  if (options.fingering && !options.shared) {
    try {
      const savedMode = localStorage.getItem(methodStorageKey);
      if (localStorage.getItem('tunotes:do-system') === 'fixed') system = 'fixed';
      if (savedMode === 'solfege') method = savedMode;
      const savedInst = instruments.find(item => item.value === localStorage.getItem(instrumentStorageKey));
      if (savedInst) { selectedInstrument = savedInst; instrumentChosen = true; }
      if (savedMode === 'mic' && allowMic) method = 'mic';
      else if (savedMode === 'instrument') method = selectedInstrument.instrument ? 'fingering' : 'keyboard';
    } catch { /* Session-only preference. */ }
  }
  const node = el('div', 'note-entry');
  const interaction = el('section', 'input-workspace');
  interaction.setAttribute('aria-label', 'Note answer input');
  const methodSelector = el('div', 'interaction-selector');
  methodSelector.setAttribute('role', 'group'); methodSelector.setAttribute('aria-label', 'Answer method');
  const methodButtons = new Map<string, HTMLButtonElement>();
  let selectorDisabled = false;
  const selectMode = (next: InputMode) => {
    if (next === 'mic' && !allowMic) next = 'names';
    if (next === 'instrument') {
      const target = selectedInstrument.instrument ? 'fingering' : 'keyboard';
      if (method === target && instrumentChosen) return;
      reset(); feedback.clear(); dismiss.hidden = true;
      instrumentChosen = true;
      method = target;
      saveInputPreference();
      options.onMethodChange?.();
      if (lastUpdate) update(...lastUpdate);
      else refreshMethod();
      return;
    }
    if (method === next) return;
    reset(); feedback.clear(); dismiss.hidden = true; method = next;
    saveInputPreference();
    options.onMethodChange?.();
    if (lastUpdate) update(...lastUpdate); else refreshMethod();
  };
  const selectInstrumentByValue = (value: string, focusAfter = false) => {
    const item = instruments.find(entry => entry.value === value);
    if (!item || instrumentChoices.get(item.value)?.disabled) return;
    reset(); feedback.clear(); dismiss.hidden = true;
    selectedInstrument = item; instrumentChosen = true;
    method = item.instrument ? 'fingering' : 'keyboard';
    saveInputPreference();
    options.onMethodChange?.();
    if (instrumentPicker.matches(':popover-open')) instrumentPicker.hidePopover();
    if (lastUpdate) update(...lastUpdate);
    else {
      for (const entry of instruments) instrumentChoices.get(entry.value)!.setAttribute('aria-pressed', String(entry === selectedInstrument));
      refreshMethod();
    }
    if (focusAfter) {
      if (inputPaused) (method === 'fingering' ? resize : instrumentButton).focus();
      else if (method === 'keyboard') keyboard.focus();
      else fingers.node.querySelector('button')?.focus();
    }
  };
  for (const [value, title] of [['names', 'Note Names'], ['solfege','Solfège'], ['instrument', 'Instrument'], ['mic', 'Mic']] as const) {
    const button = el('button', 'control', title); button.type = 'button';
    if (value === 'mic' && !allowMic) button.hidden = true;
    button.addEventListener('click', () => {
      if (value === 'instrument') {
        reset();
        if (instrumentPicker.matches(':popover-open')) instrumentPicker.hidePopover();
        else {
          const bounds = button.getBoundingClientRect();
          instrumentPicker.style.width = `${Math.min(320, innerWidth - 16)}px`;
          instrumentPicker.style.left = `${Math.max(8, Math.min(bounds.right - 320, innerWidth - 328))}px`;
          instrumentPicker.showPopover();
          const height = instrumentPicker.getBoundingClientRect().height;
          instrumentPicker.style.top = `${Math.max(8, bounds.top - height - 8)}px`;
          (instrumentPicker.querySelector<HTMLButtonElement>('[aria-pressed="true"]:not(:disabled)') ?? instrumentPicker.querySelector<HTMLButtonElement>('button:not(:disabled)'))?.focus();
        }
        return;
      }
      selectMode(value);
    });
    methodButtons.set(value, button); methodSelector.append(button);
  }
  function setSystem(value: DoSystem) {
    system = value; resetGestures();
    try { if (!options.shared) localStorage.setItem('tunotes:do-system',value); } catch { /* Session-only choice. */ }
    options.onMethodChange?.();
    if (lastUpdate) update(...lastUpdate); else refreshMethod();
  }
  const systems = el('div','segments solfege-systems');
  systems.setAttribute('role','group'); systems.setAttribute('aria-label','Solfège system');
  for (const value of ['fixed','movable'] as const) {
    const button = el('button','control',value === 'fixed' ? 'Fixed Do' : 'Movable Do');
    button.type = 'button'; button.dataset.system = value;
    button.onclick = () => setSystem(value); systems.append(button);
  }
  const interactionBody = el('div', 'interaction-body');
  const policy = new FingeringPolicy((code, token) => accept({ kind: 'fingering', code, instrument: selectedInstrument.instrument }, token), options.fingeringTiming);
  let configuration: ReturnType<typeof fingeringFor>;
  let fingers = fingeringInput([], (code, intentional) => policy.change(code, intentional));
  const keyboard = keyboardAnswers(accept);
  const fingeringPanel = el('div', 'fingering-panel'); fingeringPanel.hidden = true;
  const open = el('button', 'control fingering-open', 'Open (Space)'); open.type = 'button'; open.setAttribute('aria-keyshortcuts','Space');
  open.addEventListener('click', () => policy.open());
  open.addEventListener('keydown', e => { if (e.repeat && (e.key === ' ' || e.key === 'Enter')) e.preventDefault(); });
  const side = el('p','muted horn-side','F side'); side.hidden = true;
  const instrumentPicker = el('div', 'instrument-picker');
  instrumentPicker.setAttribute('popover', 'auto');
  instrumentPicker.setAttribute('role', 'dialog'); instrumentPicker.setAttribute('aria-label', 'Choose instrument');
  const instrumentButton = methodButtons.get('instrument')!;
  instrumentButton.setAttribute('aria-haspopup', 'dialog');
  instrumentButton.setAttribute('aria-expanded', 'false');
  instrumentPicker.addEventListener('beforetoggle', event => instrumentButton.setAttribute('aria-expanded', String((event as ToggleEvent).newState === 'open')));
  const instrumentChoices = new Map<string, HTMLButtonElement>();
  for (const item of instruments) {
    const choice = el('button', 'control', item.label); choice.type = 'button';
    choice.dataset.instrument = item.value;
    choice.addEventListener('click', () => selectInstrumentByValue(item.value, true));
    instrumentChoices.set(item.value, choice); instrumentPicker.append(choice);
  }
  const instrumentHint = el('p', 'muted instrument-picker-hint', 'Choose an instrument preset in Choose Notes to unlock its chart.');
  instrumentHint.hidden = true;
  instrumentPicker.append(instrumentHint);
  const move = el('button', 'control fingering-move', 'Move Panel'); move.type = 'button';
  const flip = el('button', 'control fingering-flip'); flip.type = 'button';
  const flipIcon = el('span', 'fingering-tool-icon', '⇄');
  flipIcon.setAttribute('aria-hidden', 'true');
  flip.append(flipIcon);
  const resize = el('button', 'control fingering-resize'); resize.type = 'button';
  const resizeLabel = el('span', '', 'Adjust Input'), doneLabel = el('span', '', 'Done');
  doneLabel.hidden = true; resize.append(resizeLabel, doneLabel);
  const hints = el('div','fingering-edit-hints');
  for (const [symbol, label] of [['✥','Drag to move'], ['↘','Drag to resize']] as const) {
    const hint = el('span'), icon = el('b','',symbol);
    icon.setAttribute('aria-hidden','true');
    hint.append(icon,document.createTextNode(label)); hints.append(hint);
  }
  hints.hidden = true;
  const tip = fingeringStartTip(interaction,fingeringPanel,active => {
    hints.hidden = !active;
    doneLabel.textContent = active ? 'Done & play' : 'Done';
    editSize(active);
  });
  const layoutTools = el('div', 'fingering-layout-tools'); layoutTools.append(move, resize);
  const restore = el('button', 'control fingering-restore', '↺'); restore.type = 'button'; restore.hidden = true;
  restore.setAttribute('aria-label', 'Reset arrangement'); restore.title = 'Reset arrangement';
  flip.style.visibility = 'hidden';
  let resizing = false, activeScaleKey = '';
  let selectedScale: FingerSize = { x: 1, y: 1 };
  const scales = new Map<string, FingerSize>();
  let selectedPosition: FingerPosition = { x: 0.5, y: 0.5 };
  const handPositions = new Map<string, FingerPosition>();
  const handPositionKey = () => activeScaleKey.replace('finger-scale:', 'finger-position:');
  const scaleKey = () => `tunotes:finger-scale:${orientation.matches ? 'landscape' : 'portrait'}`;
  function changeScale(value: FingerSize, commit: boolean, position: FingerPosition) {
    selectedPosition = { ...position }; handPositions.set(handPositionKey(), selectedPosition);
    selectedScale = value; scales.set(activeScaleKey, value);
    node.dataset.handScale = String(Math.min(value.x, value.y));
    if (commit) try { localStorage.setItem(activeScaleKey, JSON.stringify(value)); localStorage.setItem(handPositionKey(), JSON.stringify(position)); } catch { /* Session-only size and position. */ }
  }
  let resizer = fingeringResize(fingers.node, changeScale);
  resizer.outline.append(flip, restore);
  function syncFingeringControls() {
    const locked = Boolean(lastUpdate?.[2]);
    const suspended = inputPaused || resizing;
    fingers.enable(supported && method === 'fingering' && !suspended && !(locked && options.disableFingeringWhenLocked));
    open.disabled = locked || suspended;
  }
  function editSize(value: boolean) {
    reset(); resizing = value; restore.hidden = !value;
    flip.style.visibility = value ? 'visible' : 'hidden';
    resizeLabel.hidden = value;
    doneLabel.hidden = !value;
    resize.setAttribute('aria-pressed', String(value));
    resizer.edit(value);
    syncFingeringControls();
  }
  function finishAdjustingInput() { if (resizing) editSize(false); }
  resize.setAttribute('aria-pressed', 'false');
  resize.addEventListener('click', () => tip.adjusting ? tip.finish() : editSize(!resizing));
  type Position = 'left' | 'bottom' | 'right';
  let position: Position = 'bottom', flipped = false;
  let selectedSpacing: FingerSpacing = 'regular';
  const spacingKey = 'tunotes:finger-spacing';
  let spacingLoaded = false;
  const layouts = new Map<string, { position: Position }>();
  const overrides = new Map<string, boolean>();
  const orientation = matchMedia('(orientation: landscape)');
  const layoutKey = () => `tunotes:grip:${orientation.matches ? 'landscape' : 'portrait'}`;
  const legacyKey = (key: string) => key.replace(/:(portrait|landscape)$/, `:${selectedInstrument.value}:$1`);
  const overrideKey = () => `tunotes:arrangement-v2:${selectedInstrument.value}:${position}:${orientation.matches ? 'landscape' : 'portrait'}`;
  function loadFlip() {
    const key = overrideKey();
    if (!overrides.has(key)) {
      let value = false;
      try { value = localStorage.getItem(key) === 'true'; } catch { /* Session-only preference. */ }
      overrides.set(key, value);
    }
    flipped = overrides.get(key)!;
  }
  function saveFlip(value: boolean) {
    flipped = value; overrides.set(overrideKey(), value);
    try {
      if (value) localStorage.setItem(overrideKey(), 'true');
      else localStorage.removeItem(overrideKey());
    } catch { /* Session-only preference. */ }
    applyLayout();
  }
  function applyLayout() {
    node.dataset.gripPosition = position;
    fingers.node.style.setProperty('--direction', String(arrangementDirection(configuration?.control === 'finger' ? 'strings' : configuration?.instrument === 'horn-f' ? 'horn' : 'brass', position)));
    fingers.node.dataset.flipped = String(flipped);
    fingers.node.dataset.spacing = selectedSpacing;
    fingers.node.style.setProperty('--finger-spacing', `${fingerSpacing[selectedSpacing]}px`);
    resizer.update(selectedScale, fingerSpacing[selectedSpacing], selectedPosition);
    node.dataset.handScale = String(Math.min(selectedScale.x, selectedScale.y));
    const next = positions[(positions.indexOf(position) + 1) % positions.length]!;
    move.setAttribute('aria-label', `Move Panel: ${position}. Move to ${next}`);
    move.title = `Input on ${position}; move to ${next}`;
    flip.setAttribute('aria-label', 'Flip finger order');
    flip.setAttribute('aria-pressed', String(flipped));
    flip.title = 'Reverse finger order';
  }
  const positions: readonly Position[] = ['left', 'bottom', 'right'];
  function loadLayout() {
    editSize(false); activeScaleKey = scaleKey();
    selectedPosition = handPositions.get(handPositionKey()) ?? { x: 0.5, y: 0.5 };
    if (!handPositions.has(handPositionKey())) try {
      const value = JSON.parse(localStorage.getItem(handPositionKey()) ?? localStorage.getItem(legacyKey(handPositionKey())) ?? 'null');
      if (value && Number.isFinite(value.x) && Number.isFinite(value.y) && value.x >= 0 && value.x <= 1 && value.y >= 0 && value.y <= 1) selectedPosition = value;
    } catch { /* Session-only position. */ }
    selectedScale = scales.get(scaleKey()) ?? { x: 1, y: 1 };
    if (!scales.has(scaleKey())) try {
      const saved = JSON.parse(localStorage.getItem(scaleKey()) ?? localStorage.getItem(legacyKey(scaleKey())) ?? 'null');
      const value = typeof saved === 'number' ? { x: saved, y: saved } : saved;
      if (value && [value.x, value.y].every(axis => Number.isFinite(axis) && axis >= 0.75 && axis <= 20)) selectedScale = value;
    } catch { /* Session-only size. */ }
    const key = layoutKey();
    let saved = layouts.get(key);
    if (!saved) try {
      const shared = localStorage.getItem(key);
      const value = JSON.parse(shared ?? localStorage.getItem(legacyKey(key)) ?? 'null');
      if (value && positions.includes(value.position)) saved = { position: value.position };
    } catch { /* Session-only layout if storage is unavailable. */ }
    position = saved?.position ?? 'bottom';
    loadFlip();
    // Preserve the baseline of existing saved arrangements after removing the spacing tool.
    if (!spacingLoaded) try {
      const value = localStorage.getItem(spacingKey) ?? localStorage.getItem(`${spacingKey}:${selectedInstrument.value}`);
      if (spacingPresets.includes(value as FingerSpacing)) selectedSpacing = value as FingerSpacing;
    } catch { /* Session-only spacing if storage is unavailable. */ }
    spacingLoaded = true;
    // Adopt the first loaded arrangement, then share it across instrument changes.
    // Cache defaults too, so unavailable storage cannot restore instrument-specific layouts.
    handPositions.set(handPositionKey(), selectedPosition);
    scales.set(activeScaleKey, selectedScale);
    layouts.set(key, { position });
    try {
      localStorage.setItem(handPositionKey(), JSON.stringify(selectedPosition));
      localStorage.setItem(activeScaleKey, JSON.stringify(selectedScale));
      localStorage.setItem(key, JSON.stringify({ position }));
      localStorage.setItem(spacingKey, selectedSpacing);
    } catch { /* Session-only preferences. */ }
    applyLayout();
  }
  function saveLayout() {
    const value = { position }; layouts.set(layoutKey(), value);
    try { localStorage.setItem(layoutKey(), JSON.stringify(value)); } catch { /* Session-only preference. */ }
    applyLayout();
  }
  move.addEventListener('click', () => {
    reset(); position = positions[(positions.indexOf(position) + 1) % positions.length]!; loadFlip(); saveLayout();
  });
  flip.addEventListener('click', () => { reset(); saveFlip(!flipped); });
  restore.addEventListener('click', () => { reset(); saveFlip(false); });
  for (const button of [move, flip, resize, restore]) button.addEventListener('pointerdown', () => reset());
  const orientationChanged = () => {
    if (method === 'mic') return;
    loadLayout();
    if (tip.adjusting) editSize(true);
  };
  if (options.fingering) orientation.addEventListener('change', orientationChanged);
  const fingeringActions = el('div','fingering-actions'); fingeringActions.append(side,open,hints,layoutTools);
  fingeringPanel.append(fingers.node, fingeringActions);
  const resetGestures = () => { answers.reset(); fingers.reset(); keyboard.reset(); policy.cancel(); microphone.disarm(); };
  const reset = () => { resetGestures(); microphone.stop(); };
  const instrumentReasons = new Map<string, string>();
  let anyInstrumentDisabled = false;
  const syncPreset = (preset: Preset) => {
    currentPreset = preset;
    if (!initialized || presetInstrument !== preset.instrument) {
      const hadInstrument = presetInstrument !== undefined;
      initialized = true; presetInstrument = preset.instrument;
      microphone.setInstrument(preset.instrument);
      if (preset.instrument || hadInstrument || !instrumentChosen) {
        selectedInstrument = instruments.find(item => item.instrument === preset.instrument) ?? pianoInstrument;
      }
    }
    anyInstrumentDisabled = false;
    for (const item of instruments) {
      const choice = instrumentChoices.get(item.value)!;
      const chart = fingeringFor(item.instrument, item.valves);
      choice.disabled = Boolean(item.instrument && (!chart || !preset.pool.every(p => chart.pitches[chromatic(p)])));
      if (choice.disabled) anyInstrumentDisabled = true;
      const reason = choice.disabled ? (chart?.control === 'finger' ? 'string presets only' : 'outside note range') : '';
      instrumentReasons.set(item.value, reason);
      choice.textContent = item.label + (reason ? ` (${reason})` : '');
    }
    instrumentHint.hidden = !anyInstrumentDisabled;
    if (instrumentChoices.get(selectedInstrument.value)!.disabled) selectedInstrument = pianoInstrument;
    for (const item of instruments) instrumentChoices.get(item.value)!.setAttribute('aria-pressed', String(item === selectedInstrument));
    if (method !== 'names' && method !== 'solfege' && method !== 'mic') method = selectedInstrument.instrument ? 'fingering' : 'keyboard';
    refreshMethod();
  };
  const getInputState = (): InputState => ({
    mode: method === 'names' || method === 'solfege' || method === 'mic' ? method : 'instrument',
    instrumentChosen,
    selectedInstrument: { value: selectedInstrument.value, label: selectedInstrument.label },
    instruments: instruments.map(item => ({
      value: item.value,
      label: item.label,
      disabled: instrumentChoices.get(item.value)?.disabled ?? false,
      reason: instrumentReasons.get(item.value) ?? '',
      selected: item === selectedInstrument,
    })),
    anyInstrumentDisabled,
    mic: microphone.getSnapshot(),
  });
  const refreshMethod = () => {
    if (!allowMic && method === 'mic') method = 'names';
    const active = supported && method === 'fingering';
    answers.node.hidden = active || method === 'keyboard' || method === 'mic'; fingeringPanel.hidden = !active;
    systems.hidden = method !== 'solfege';
    const ready = canMove();
    systems.querySelectorAll('button').forEach(button => {
      button.setAttribute('aria-pressed',String(button.dataset.system === effectiveSystem()));
      button.disabled = selectorDisabled || button.dataset.system === 'movable' && !ready;
    });
    microphone.enable(method === 'mic');
    keyboard.node.hidden = method !== 'keyboard'; keyboard.enable(method === 'keyboard');
    for (const [value, button] of methodButtons) button.setAttribute('aria-pressed', String(value === (method === 'names' || method === 'solfege' || method === 'mic' ? method : 'instrument')));
    instrumentButton.textContent = instrumentChosen ? selectedInstrument.label : 'Instrument';
    instrumentButton.setAttribute('aria-label', instrumentChosen ? `Choose instrument: ${selectedInstrument.label}` : 'Choose instrument');
    if (!active && resizing) editSize(false);
    syncFingeringControls();
    node.dataset.inputMethod = active ? 'fingering' : method;
    notifyInput();
  };
  if (options.fingering) {
    interactionBody.append(answers.node, fingeringPanel, keyboard.node, microphone.node);
    interaction.append(methodSelector, systems, interactionBody, instrumentPicker); node.append(interaction);
  } else node.append(answers.node);

  function update(...args: Parameters<typeof answers.update>) {
    lastUpdate = args;
    const [preset, token, locked, overlap] = args;
    syncPreset(preset);
    const config = options.fingering ? fingeringFor(selectedInstrument.instrument, selectedInstrument.valves) : undefined;
    supported = Boolean(config && preset.pool.every(p => config.pitches[chromatic(p)]));
    if (configuration !== config) {
      editSize(false); resizer.dispose(); configuration = config;
      const previous = fingers.node;
      fingers = fingeringInput(config?.fingers ?? [], (code, intentional) => {
        policy.change(code,intentional);
        side.textContent = fingerHeld(code, 'leftThumb') ? 'B♭ side — trigger held' : 'F side';
      }, config?.instrument === 'horn-f' ? { index: 3, anchor: 0, along: -0.75, across: 1 } : undefined);
      previous.replaceWith(fingers.node);
      resizer = fingeringResize(fingers.node, changeScale);
      resizer.outline.append(flip, restore);
      fingers.node.dataset.instrument = config?.instrument ?? '';
      fingers.node.dataset.hand = config?.hand ?? 'right';
      fingers.node.dataset.control = config?.control ?? 'valve';
      loadLayout();
      side.hidden = config?.instrument !== 'horn-f';
    }
    if (!supported && method === 'fingering') method = 'names';
    microphone.setPoolRange(preset.pool.length ? Math.min(...preset.pool.map(chromatic)) : undefined);
    microphone.update(token, locked, options.timedPrompts?.() ?? false, overlap);
    keyboard.update(token, locked, preset.pool);
    const pitch = options.currentPitch?.();
    const primary = pitch && config?.pitches[chromatic(pitch)]?.[0];
    policy.update(token, locked, Boolean(primary && isOpenFingering(primary)), overlap);
    refreshMethod();
    const identity = `${token.session}:${token.prompt}`;
    if (identity !== prompt || locked) dismiss.hidden = true;
    prompt = identity;
    answers.update(...args);
  }

  // Keep controls and their live announcement together in every mode.
  node.append(feedback.node);
  return {
    ...answers, node, feedback, status, reset, resetGestures, syncPreset, allowMic,
    showFingeringTip(begin: () => void) { return supported && method === 'fingering' && tip.show(begin); },
    closeFingeringTip: tip.close,
    get isSolfege() { return method === 'solfege'; },
    getInputState,
    solfege: {
      get preferredSystem() { return system; },
      get system() { return effectiveSystem(); },
      get movableAvailable() { return canMove(); },
      get context() {
        const key = currentPreset && !currentPreset.keyless ? spelling(currentPreset.key.tonic) + ' major' : 'No key signature';
        return key + ' · ' + (effectiveSystem() === 'fixed' ? 'Fixed Do' : 'Movable Do');
      },
      setSystem,
    },
    answerLabel(pitch: WrittenPitch) { const tonic = doLetter(); return tonic ? syllableFor(pitch.letter,tonic) : spelling(pitch); },
    setMethod: selectMode,
    selectInstrument: (value: string) => selectInstrumentByValue(value, false),
    finishAdjustingInput,
    startMic: microphone.start, micState: microphone.getSnapshot, clearMicSubmission: microphone.clearSubmission,
    get fingeringAttackStart() { return policy.attackStart; },
    get micAttackStart() { return microphone.attackStart; },
    toggleMic() {
      if (!allowMic) return;
      if (method !== 'mic') selectMode('mic');
      microphone.toggle();
    },
    setMicTransposition(offset: string) { microphone.setTransposition(offset); },
    setSelectorDisabled(disabled: boolean) {
      selectorDisabled = disabled;
      if (disabled && instrumentPicker.matches(':popover-open')) instrumentPicker.hidePopover();
      for (const button of methodButtons.values()) button.disabled = disabled;
    },
    lockForSetup() {
      lastUpdate = undefined;
      microphone.setLocked(true);
    },
    onInputChange(listener: () => void) {
      inputListeners.add(listener);
      return () => { inputListeners.delete(listener); };
    },
    dispose() { tip.close(); reset(); microphone.dispose(); resizer.dispose(); orientation.removeEventListener('change', orientationChanged); inputListeners.clear(); },
    get isMusicalKeyboard() { return method === 'keyboard'; },
    get inputFingering() { return supported && method === 'fingering' ? configuration : undefined; },
    get isFingering() { return supported && method === 'fingering'; },
    syllableIndex(index: number) {
      const tonic = doLetter();
      if (tonic && index >= 0 && index < 7) answers.letter(letters[(letters.indexOf(tonic)+index)%7]!);
    },
    syllableKey(event: KeyboardEvent, fresh: boolean) {
      const tonic = doLetter();
      if (!tonic || !/^[1-7]$/.test(event.key)) return false;
      event.preventDefault();
      if (fresh) answers.letter(letters[(letters.indexOf(tonic)+Number(event.key)-1)%7]!);
      return true;
    },
    heldKeydown(event: KeyboardEvent) {
      if (!supported || method !== 'fingering' || instrumentPicker.matches(':popover-open')) return false;
      if (resizing) {
        if (event.key === 'Escape') { event.preventDefault(); editSize(false); resize.focus(); return true; }
        if (event.target === resize || event.target === move || event.target === flip || event.target === restore) return false;
        if (event.key === ' ' || configuration?.fingers.some(f => f.key === event.key.toLowerCase())) { event.preventDefault(); return true; }
        return false;
      }
      // Space is the flashcard Open action even when a valve has focus.
      // Leave unrelated buttons (Pause, Finish, etc.) their native activation.
      const button = event.target instanceof HTMLElement ? event.target.closest('button') : null;
      if (event.key === ' ' && (!button || button === open || fingers.node.contains(button))) {
        event.preventDefault();
        if (!event.repeat) policy.open();
        return true;
      }
      return fingers.keydown(event);
    },
    heldKeyup(event: KeyboardEvent) { fingers.keyup(event); },
    focus() { if (method === 'mic') microphone.focus(); else if (method === 'keyboard') keyboard.focus(); else if (supported && method === 'fingering') fingers.node.querySelector('button')?.focus(); else answers.focus(); },
    update,
    paused(paused: boolean) {
      if (inputPaused === paused) return;
      inputPaused = paused;
      if (paused) reset();
      else finishAdjustingInput();
      syncFingeringControls();
      statusText.textContent = paused ? 'Paused. Resume when you’re ready.' : '';
    },
    focusedKey(event: KeyboardEvent, fresh: boolean) {
      if (method === 'mic' || method === 'keyboard' || supported && method === 'fingering') return false;
      if ((event.key !== 'Enter' && event.key !== ' ') || !answers.buttons.includes(event.target as HTMLButtonElement)) return false;
      event.preventDefault();
      if (fresh) answers.focused(event.target as HTMLButtonElement);
      return true;
    },
    keyboard(letter: Letter, accidental: Accidental, explicit: boolean, session: Practice, shortcut?: (hint: string) => string) {
      if (method === 'solfege' || instrumentPicker.matches(':popover-open') || method === 'mic' || method === 'keyboard' || supported && method === 'fingering') return;
      const hint = !explicit && options.guidance() && session.state === 'running' && !session.earlyNext
        ? missingAccidentalHint(letter, session.pitch, session.preset, options.showKeySignature()) : undefined;
      if (hint) {
        answers.reset(); dismiss.hidden = false;
        feedback.show(shortcut ? shortcut(hint) : hint, false, 2500);
      } else answers.letter(letter, accidental);
    },
    respond(session: Practice, reward: { treat: boolean; text: string }, previousAnnouncement?: string) {
      if (session.last!.correct) feedback.celebrate(reward, session.announcement !== previousAnnouncement ? session.announcement : '');
      else feedback.show(session.continueAfter === 'correct' ? 'Try again' : `That note is ${doLetter() ? syllableFor(session.pitch.letter,doLetter()!) : spelling(session.pitch)}.`, false);
      // Toasts keep their own lifetime while zero-delay prompts advance immediately.
      if (!session.selfPaced) session.advance(session.token);
    },
  };
}
