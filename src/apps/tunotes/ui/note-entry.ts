import { placementKey, stringKeys } from '../../../shared/input/string-input.ts';
import { requiredPlacement, exercisePlacements, onString, placementName, positionName, StringCoach, type StringEvidence } from '../domain/string-practice.ts';
import { trombone, type SlideLayouts } from './trombone.ts';
import { inputInstruments, practiceInstruments, decodeInput, instrumentAvailability, type InputMode } from '../domain/input.ts';
import { movableReady, referenceDo, degreeAnswer, pitchSyllable, degreeOf, type DoSystem } from '../domain/solfege.ts';
import { letters } from '../domain/notation.ts';
import { microphoneInput, type MicSnapshot } from './microphone-input.ts';
import { micGap, micGapNotice, type MicGap } from './mic-gap.ts';
import type { MicrophoneHoldOptions } from '../engine/microphone.ts';
import { isOpenFingering } from '../../../shared/input/fingering-code.ts';
import { keyboardAnswers } from './keyboard-answers.ts';
import { fingeringFor, isOpenNote, slideRestriction, primarySlide } from '../domain/fingering.ts';
import type { NoteAnswer } from '../domain/fingering.ts';
import { chromatic, sameSound } from '../domain/notation.ts';
import type { Preset } from '../domain/presets.ts';
import { microphoneHears } from '../engine/invitation.ts';
import { createFingeringPanel } from '../../../shared/input/fingering-panel.ts';
import type { FingeringTiming, OpenWait } from '../../../shared/input/fingering-policy.ts';
import { el } from '../../../shared/ui/components.ts';
import { reinforcement } from '../domain/enharmonic.ts';
import { missingAccidentalHint } from '../domain/keyboard-guidance.ts';
import { spelling, spokenSpelling } from '../domain/notation.ts';
import type { Alteration, Letter, SpelledPitch } from '../domain/notation.ts';
import type { Practice, PromptToken } from '../engine/practice.ts';
import { answerControls } from './answers.ts';
import { answerFeedback } from './answer-feedback.ts';

export const keyboardGuidanceKey = 'tunotes:keyboard-accidental-guidance';
export type { InputMode } from '../domain/input.ts';
export type InstrumentChoiceState = Readonly<{
  value: string;
  label: string;
  disabled: boolean;
  reason: string;
  hidden?: boolean;
  selected: boolean;
}>;
export type InputState = Readonly<{
  mode: InputMode;
  instrumentChosen: boolean;
  selectedInstrument: { value: string; label: string };
  instruments: InstrumentChoiceState[];
  anyInstrumentDisabled: boolean;
  mic: MicSnapshot;
  /** Notes in this range that the microphone cannot hear, whatever the current input is. */
  micGap?: MicGap;
}>;

/** Shared entry surface and feedback lifecycle for every note-reading mode. */
export function noteEntry(accept: (answer: NoteAnswer, token: PromptToken) => void, options: {
  movableDoAllowed?: (preset: Preset) => boolean;
  concurrentPointers?: boolean;
  submitOnPress?: boolean;
  fingeringTiming?: FingeringTiming;
  /** Wind players can lift to answer in solo Practice. */
  liftForOpen?: () => boolean;
  openWait?: OpenWait;
  fingering?: boolean;
  slidePractice?: { enabled: () => boolean; layouts: SlideLayouts };
  disableFingeringWhenLocked?: boolean;
  allowMic?: boolean;
  showMicPitch?: () => boolean;
  micPolicy?: MicrophoneHoldOptions;
  shared?: boolean;
  timedPrompts?: () => boolean;
  currentPitch?: () => SpelledPitch | undefined;
  /** The range the student chose, while Adaptive may have added notes. It alone decides which fingerings are offered. */
  chosenRange?: () => Preset | undefined;
  /** What the student is asked now, when that differs from `currentPitch`. Uncommon names here open the contextual answer board (B08). */
  question?: () => readonly SpelledPitch[];
  beforeFit?: () => () => void;
  onMethodChange?: () => void;
  onStringAttack?: (evidence: StringEvidence) => void;
  /** Correct Only and Yard Guard can re-open the same question after scoring a miss. */
  retainedQuestion?: () => number | undefined;
  /** An unanswered Auto Every note has priority during the lookahead window. */
  priorityQuestion?: () => { pitch: SpelledPitch; token: PromptToken } | undefined;
  guidance: () => boolean;
  showKeySignature: () => boolean | undefined;
  disableGuidance: () => void;
}) {
  const instruments = options.slidePractice ? practiceInstruments : inputInstruments;
  const allowMic = options.allowMic !== false;
  const inputListeners = new Set<() => void>();
  const notifyInput = () => { for (const listener of inputListeners) listener(); };
  const microphone = microphoneInput(accept, notifyInput, options.micPolicy, options.showMicPitch, options.shared, options.currentPitch);
  // A new transposition can put the visible note or lookahead outside the detector.
  microphone.node.addEventListener('change', () => options.onMethodChange?.());
  let system: DoSystem = 'movable';
  let currentPreset: Preset | undefined;
  const allowsMovable = options.movableDoAllowed ?? movableReady;
  const canMove = () => !!currentPreset && allowsMovable(currentPreset);
  const effectiveSystem = () => canMove() ? system : 'fixed';
  let voiceFeedback = false;
  const singing = () => method === 'mic' && voiceFeedback && canMove();
  function answerLabel(pitch: SpelledPitch, spoken = false) {
    if (singing()) {
      const syllable = pitchSyllable(pitch, currentPreset!.key);
      return spoken ? syllable + ', ' + spokenSpelling(pitch) : syllable + ' (' + spelling(pitch) + ')';
    }
    const tonic = doLetter();
    return tonic ? pitchSyllable(pitch,movableKey()) : spelling(pitch);
  }
  function showMiss(pitch: SpelledPitch) {
    feedback.show(`That was ${answerLabel(pitch)}.`, false, 1000, `That was ${answerLabel(pitch,true)}.`);
  }
  /** The right sound under another name is close, so say what the staff showed. */
  function missed(session: Practice) {
    const { pitch, answer } = session.last!, again = session.continueAfter === 'correct';
    const respelled = !('kind' in answer) && sameSound(answer, pitch);
    if (respelled) return again ? 'Same sound! Read its written name.' : `Same sound! It’s written ${spelling(pitch)}.`;
    if ('kind' in answer && answer.kind === 'fingering' && answer.instrument === 'trombone' && !again)
      return `${answerLabel(pitch)} · position ${primarySlide(pitch)}`;
    return again ? 'Try again' : `That was ${answerLabel(pitch)}.`;
  }
  const doLetter = () => method === 'solfege' ? effectiveSystem() === 'fixed' ? 'C' : currentPreset?.key.tonic.letter : undefined;
  const movableKey = () => effectiveSystem() === 'movable' ? currentPreset?.key : undefined;
  const question = () => {
    if (options.question) return options.question();
    const pitch = options.currentPitch?.();
    return pitch ? [pitch] : [];
  };
  const answers = answerControls((value,token) => {
    const tonic = doLetter();
    accept(tonic ? degreeAnswer(value,movableKey()) : value,token);
  }, {...options,doLetter,movable: () => !!movableKey(),question});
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
  const pianoInstrument = instruments.find(item => item.value === 'piano')!;
  let selectedInstrument: typeof instruments[number] = pianoInstrument;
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
      if (inputPaused && method !== 'fingering') instrumentButton.focus();
      else if (method === 'keyboard') keyboard.focus();
      else panel().focus();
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
  let configuration: ReturnType<typeof fingeringFor>;
  const sliding = () => selectedInstrument.value === 'trombone' && method === 'fingering';
  const slide = options.slidePractice ? trombone((code,token) => accept({kind:'fingering',instrument:'trombone',code},token),options.slidePractice.layouts,options.beforeFit) : undefined;
  const panel = () => sliding() && slide ? slide : hand;
  const coach = new StringCoach();
  const correction = el('p', 'string-correction');
  correction.hidden = true;
  correction.setAttribute('role', 'status');
  const focusLabel = el('span', 'string-focus');
  let focusString: string | undefined;
  let focusInstrument: string | undefined;
  const focused = () => selectedInstrument.instrument === focusInstrument ? focusString : undefined;
  const hand = createFingeringPanel(node, {
    beforeFit: options.beforeFit, enabled: options.fingering, disableFingeringWhenLocked: options.disableFingeringWhenLocked,
    active: () => supported && method === 'fingering' && !sliding(), paused: () => inputPaused,
    locked: () => Boolean(lastUpdate?.[2]), instrument: () => selectedInstrument.value,
    submit(code, token, action) {
      const pitch = options.currentPitch?.();
      if (pitch && configuration?.placements && configuration.strings) {
        const priority = options.priorityQuestion?.();
        // A correct attack for the still-visible note belongs to it, including a successful retry.
        const current = priority && configuration.pitches[chromatic(priority.pitch)]?.includes(code) ? priority : undefined;
        const question = current?.token ?? { session: token.session, prompt: options.retainedQuestion?.() ?? token.prompt };
        const target = coach.correction(question, configuration, current?.pitch ?? pitch, code, options.onStringAttack);
        if (target) {
          const key = placementKey(target.placement).toUpperCase();
          const attack = stringKeys[configuration.strings.indexOf(target.string)]!.toUpperCase();
          const position = positionName(target);
          correction.hidden = false;
          const verb = action === 'sticky' ? 'Select ' : 'Hold ';
          const label = placementName(target.placement);
          const direction = target.placement.length > 1 && hand.stringDirection(target.placement);
          const spot = (direction ? direction + ' ' : '') + target.finger;
          correction.textContent = position + (action === 'keys' ? label + ' (' + key + '), then ' + target.string + ' (' + attack + ').'
            : label + '. ' + verb + spot + ', tap ' + target.string + '.');
          return;
        }
      }
      correction.hidden = true;
      accept({ kind: 'fingering', code, instrument: selectedInstrument.instrument }, token);
    },
    timing: options.fingeringTiming, openWait: options.openWait,
  });
  const keyboard = keyboardAnswers(accept);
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
  const resetGestures = () => { answers.reset(); slide?.reset(); hand.reset(); keyboard.reset(); microphone.disarm(); };
  const reset = () => { resetGestures(); microphone.stop(); };
  const instrumentReasons = new Map<string, string>();
  let anyInstrumentDisabled = false;
  const chosenRange = (preset: Preset) => options.chosenRange?.() ?? preset;
  /** Whether the current input has a way to give this written note. */
  function canAnswer(pitch: SpelledPitch) {
    if (method === 'solfege') return !!degreeOf(pitch,movableKey());
    if (method === 'mic') return !currentPreset || microphoneHears({ ...currentPreset, pool: [pitch] }, microphone.soundOffset);
    const chart = method === 'fingering' ? fingeringFor(selectedInstrument.instrument, selectedInstrument.valves) : undefined;
    return !chart || onString(chart, pitch, focused());
  }
  const syncPreset = (preset: Preset) => {
    currentPreset = preset;
    if (!initialized || presetInstrument !== preset.instrument) {
      const hadInstrument = presetInstrument !== undefined;
      initialized = true; presetInstrument = preset.instrument;
      microphone.setInstrument(preset.instrument);
      // A choice already made for this instrument stays: a euphonium with four valves keeps its fourth after a reload.
      const kept = instrumentChosen && preset.instrument && selectedInstrument.instrument === preset.instrument;
      if (!kept && (preset.instrument || hadInstrument || !instrumentChosen)) {
        selectedInstrument = instruments.find(item => item.instrument === preset.instrument) ?? pianoInstrument;
      }
    }
    anyInstrumentDisabled = false;
    for (const item of instruments) {
      const choice = instrumentChoices.get(item.value)!;
      const { chart, disabled } = instrumentAvailability(item, chosenRange(preset));
      choice.hidden = item.value === 'trombone' && !options.slidePractice?.enabled();
      const slideReason = item.value === 'trombone' ? slideRestriction(chosenRange(preset).pool) || slideRestriction(preset.pool) : '';
      choice.disabled = choice.hidden || disabled || !!slideReason;
      if (choice.disabled && !choice.hidden) anyInstrumentDisabled = true;
      const reason = slideReason || (choice.disabled ? (chart?.placements ? 'outside supported positions' : 'outside note range') : '');
      instrumentReasons.set(item.value, reason);
      choice.textContent = item.label + (reason ? ` (${reason})` : '');
    }
    instrumentHint.hidden = !anyInstrumentDisabled;
    if (instrumentChoices.get(selectedInstrument.value)!.disabled) {
      if (sliding()) { slide?.reset(); method = 'names'; }
      selectedInstrument = pianoInstrument;
    }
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
      hidden: !!instrumentChoices.get(item.value)?.hidden,
      reason: instrumentReasons.get(item.value) ?? '',
      selected: item === selectedInstrument,
    })),
    anyInstrumentDisabled,
    mic: microphone.getSnapshot(),
    micGap: currentPreset && micGap(currentPreset, microphone.soundOffset, !!selectedInstrument.instrument, microphone.maybeBells),
  });
  const gapNotice = micGapNotice(mode => { selectMode(mode); focus(); });
  microphone.node.append(gapNotice.node);
  const showGap = () => gapNotice.show(method === 'mic' ? getInputState().micGap : undefined, selectorDisabled);
  inputListeners.add(showGap);
  const refreshMethod = () => {
    if (!allowMic && method === 'mic') method = 'names';
    const active = supported && method === 'fingering';
    answers.node.hidden = active || method === 'keyboard' || method === 'mic';
    systems.hidden = method !== 'solfege';
    const ready = canMove();
    systems.querySelectorAll('button').forEach(button => {
      button.setAttribute('aria-pressed',String(button.dataset.system === effectiveSystem()));
      button.disabled = selectorDisabled || button.dataset.system === 'movable' && !ready;
    });
    microphone.enable(method === 'mic');
    keyboard.node.hidden = method !== 'keyboard'; keyboard.enable(method === 'keyboard');
    for (const [value, button] of methodButtons) button.setAttribute('aria-pressed', String(value === (method === 'names' || method === 'solfege' || method === 'mic' ? method : 'instrument')));
    instrumentButton.textContent = sliding() ? 'Slide' : instrumentChosen ? selectedInstrument.label : 'Instrument';
    instrumentButton.setAttribute('aria-label', instrumentChosen ? `Choose instrument: ${selectedInstrument.label}` : 'Choose instrument');
    hand.sync();
    if (slide) {
      slide.node.hidden = !active || !sliding();
      if (slide.node.hidden) slide.stopPlacing();
    }
    node.dataset.inputMethod = active ? 'fingering' : method;
    notifyInput();
  };
  if (options.fingering) {
    interactionBody.append(answers.node, hand.node, keyboard.node, microphone.node);
    if (slide) interactionBody.append(slide.node);
    interaction.append(methodSelector, systems, interactionBody, instrumentPicker); node.append(interaction);
  } else node.append(answers.node);

  function update(...args: Parameters<typeof answers.update>) {
    lastUpdate = args;
    const [preset, token, locked, overlap] = args;
    syncPreset(preset);
    const availability = options.fingering && instrumentAvailability(selectedInstrument, chosenRange(preset));
    const config = availability ? availability.chart : undefined;
    supported = Boolean(availability && config && !availability.disabled);
    configuration = config; hand.configure(config?.instrument === 'trombone' ? undefined : config);
    if (config && hand.stringActions) {
      hand.stringExercise(exercisePlacements(config, chosenRange(preset).pool, focused()));
      if (correction.parentElement !== hand.stringActions) hand.stringActions.append(focusLabel, correction);
      focusLabel.hidden = !focused();
      focusLabel.textContent = focused() ? focused() + ' string practice' : '';
    }
    if (!supported && method === 'fingering') method = 'names';
    microphone.setExercise(preset);
    microphone.update(token, locked, options.timedPrompts?.() ?? false, overlap);
    keyboard.update(token, locked, preset);
    const pitch = options.currentPitch?.();
    const primary = pitch && config?.pitches[chromatic(pitch)]?.[0];
    const open = pitch && config && options.liftForOpen?.() ? isOpenNote(config,pitch) : Boolean(primary && isOpenFingering(primary));
    hand.update(token, locked, open, overlap);
    slide?.update(token, locked || !sliding());
    refreshMethod();
    const identity = `${token.session}:${token.prompt}`;
    if (identity !== prompt || locked) correction.hidden = dismiss.hidden = true;
    prompt = identity;
    answers.update(...args);
  }

  function focus() { if (method === 'mic') microphone.focus(); else if (method === 'keyboard') keyboard.focus(); else if (supported && method === 'fingering') panel().focus(); else answers.focus(); }
  // Keep controls and their live announcement together in every mode.
  node.append(feedback.node);
  return {
    ...answers,
    dock(...args: Parameters<typeof hand.dock>) {
      const [bounds,schedule] = args;
      if (slide && sliding() && supported && bounds && schedule) {
        hand.dock();
        return slide.dock(bounds,schedule);
      }
      return hand.dock(...args);
    }, node, feedback, status, reset, resetGestures, syncPreset, allowMic,
    /** The full-screen hand step before a first round. `begin` runs once it closes. False when there is nothing to ask. */
    placeFirstHand(begin: () => void) {
      if (!supported || method !== 'fingering') return false;
      if (configuration?.strings && currentPreset) {
        return hand.placeFirst(begin, requiredPlacement(configuration, chosenRange(currentPreset).pool, focused()));
      }
      return panel().placeFirst(begin);
    },
    fitHand(value: string = selectedInstrument.value) {
      // A relay can preview the shared chart without changing any player's choice.
      const item = instruments.find(option => option.value === value);
      if (!item?.instrument) return;
      if (item.instrument === 'trombone') return slide?.fit();
      hand.configure(fingeringFor(item.instrument,item.valves));
      hand.fit();
    },
    setStringFocus(instrument: string, focus?: string) {
      focusInstrument = instrument;
      focusString = focus;
    },
    get stringFocus() { return focused(); },
    get inputLabel() {
      return method === 'names' ? 'Note Names' : method === 'solfege' ? 'Solfège' : method === 'mic' ? 'Mic' : selectedInstrument.label;
    },
    closeHandScreen() { slide?.stopPlacing(); hand.stopPlacing(); },
    referencePlaying: microphone.referencePlaying,
    setVoiceFeedback(value: boolean) { voiceFeedback = value; }, showMiss,
    get micOffset() { return method === 'mic' ? microphone.soundOffset : undefined; },
    get isMic() { return method === 'mic'; },
    get isSolfege() { return method === 'solfege'; },
    getInputState,
    solfege: {
      get preferredSystem() { return system; },
      get system() { return effectiveSystem(); },
      get reference() { return currentPreset && canMove() ? referenceDo(currentPreset) : undefined; },
      get movableAvailable() { return canMove(); },
      get shortcut() {
        return answers.alteredDegrees() ? '1–7 · ↑ raise · ↓ lower' : 'Tap a syllable or press 1–7.';
      },
      get help() {
        return 'Tap a syllable or press 1–7 for Do through Ti. ' + (effectiveSystem() === 'fixed'
          ? 'Fixed Do follows the written letter. C is Do even with an accidental.'
          : 'Do follows the written major key. Hold ↑ to raise a degree or ↓ to lower it. For example, ↑ + 4 is Fi and ↓ + 5 is Se.');
      },
      get context() {
        const key = currentPreset && !currentPreset.keyless ? spelling(currentPreset.key.tonic) + ' major' : 'No key signature';
        if (system === 'movable' && !canMove() && currentPreset && !currentPreset.keyless)
          return key + ' · Fixed Do (unsupported alteration)';
        return key + ' · ' + (effectiveSystem() === 'fixed' ? 'Fixed Do' : 'Movable Do');
      },
      setSystem,
    },
    answerLabel: (pitch: SpelledPitch) => answerLabel(pitch), canAnswer,
    setMethod: selectMode,
    selectInstrument: (value: string) => selectInstrumentByValue(value, false),
    startMic: microphone.start, micState: microphone.getSnapshot, clearMicSubmission: microphone.clearSubmission,
    get fingeringAttackStart() { return hand.attackStart; },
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
      showGap();
    },
    lockForSetup() {
      lastUpdate = undefined;
      microphone.setLocked(true);
    },
    onInputChange(listener: () => void) {
      inputListeners.add(listener);
      return () => { inputListeners.delete(listener); };
    },
    dispose() { reset(); slide?.stopPlacing(); hand.dispose(); microphone.dispose(); inputListeners.clear(); },
    get isMusicalKeyboard() { return method === 'keyboard'; },
    applyInput(input: string) {
      const choice = decodeInput(input);
      if (choice.mode === 'instrument') {
        const option = instrumentChoices.get(choice.instrument);
        selectInstrumentByValue(option && !option.disabled ? choice.instrument : 'piano');
      } else {
        selectMode(choice.mode);
        if (choice.mode === 'solfege') setSystem(choice.system);
      }
    },
    get inputFingering() { return supported && method === 'fingering' ? configuration : undefined; },
    /** The chart the student chose, known before the first note is drawn. */
    get chosenFingering() { return method === 'fingering' ? fingeringFor(selectedInstrument.instrument,selectedInstrument.valves) : undefined; },
    get isFingering() { return supported && method === 'fingering'; },
    syllableIndex(index: number, offset: Alteration) {
      const tonic = doLetter();
      if (tonic && index >= 0 && index < 7) answers.letter(letters[(letters.indexOf(tonic)+index)%7]!,offset);
    },
    syllableKey(event: KeyboardEvent, fresh: boolean, arrows: ReadonlySet<string>) {
      const tonic = doLetter();
      if (!tonic || !/^[1-7]$/.test(event.key)) return false;
      event.preventDefault();
      if (fresh && arrows.size <= 1) answers.letter(letters[(letters.indexOf(tonic)+Number(event.key)-1)%7]!,
        arrows.has('ArrowUp') ? 1 : arrows.has('ArrowDown') ? -1 : 0);
      return true;
    },
    heldKeydown(event: KeyboardEvent) {
      if (!supported || method !== 'fingering' || instrumentPicker.matches(':popover-open')) return false;
      return panel().keydown(event);
    },
    heldKeyup(event: KeyboardEvent) { panel().keyup(event); },
    focus,
    update,
    paused(paused: boolean) {
      if (inputPaused === paused) return;
      inputPaused = paused;
      if (paused) reset();
      hand.sync();
      if (paused) dismiss.hidden = true;
    },
    focusedKey(event: KeyboardEvent, fresh: boolean) {
      if (method === 'mic' || method === 'keyboard' || supported && method === 'fingering') return false;
      if ((event.key !== 'Enter' && event.key !== ' ') || !answers.buttons.includes(event.target as HTMLButtonElement)) return false;
      event.preventDefault();
      if (fresh) answers.focused(event.target as HTMLButtonElement);
      return true;
    },
    keyboard(letter: Letter, accidental: Alteration, explicit: boolean, session: Practice, shortcut?: (hint: string) => string) {
      if (method === 'solfege' || instrumentPicker.matches(':popover-open') || method === 'mic' || method === 'keyboard' || supported && method === 'fingering') return;
      const hint = !explicit && options.guidance() && session.state === 'running' && !session.earlyNext
        ? missingAccidentalHint(letter, session.pitch, session.preset, options.showKeySignature()) : undefined;
      if (hint) {
        answers.reset(); dismiss.hidden = false;
        feedback.show(shortcut ? shortcut(hint) : hint, false, 2500);
      } else answers.letter(letter, accidental);
    },
    respond(session: Practice, reward: { treat: boolean; text: string }, previousAnnouncement?: string, classroomPractice = false) {
      if (session.last!.correct) {
        const label = singing() ? answerLabel(session.last!.pitch) + '!' : '';
        feedback.celebrate(reward, session.announcement !== previousAnnouncement ? session.announcement : '',
          label ? { text: label, spoken: answerLabel(session.last!.pitch, true) + '!' } : reinforcement(session.last!.pitch, session.lastEquivalent));
      }
      else if (classroomPractice && !session.auto) {
        const name = answerLabel(session.last!.pitch);
        feedback.guide(session.continueAfter === 'correct' ? `Try ${name} again.` : `That was ${name}.`);
      } else if (singing() && session.continueAfter !== 'correct') showMiss(session.last!.pitch);
      else feedback.show(missed(session), false);
      // Toasts keep their own lifetime while zero-delay prompts advance immediately.
      if (!session.selfPaced) session.advance(session.token);
    },
  };
}
