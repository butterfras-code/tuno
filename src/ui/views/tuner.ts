import { onUnmount } from '../../shared/ui/unmount.ts';
import type { AudioController } from '../../audio/controller.ts';
import { micIcon, tunerStage } from '../tuner/stage.ts';
import { buddyToggle } from '../buddy-head.ts';
import { LIMITS, TRANSPOSITIONS } from '../../practice/state.ts';
import { TUNER_VIEWS } from '../../music/tool-options.ts';
import type { PracticeStore, Settings } from '../../practice/state.ts';
import { button, el, field, numberInput, pitchText, optionGroup, optionText, responsiveLabel, optionSelect, row, segmented, select, view, volumePopover } from '../components.ts';

/** A narrow strip has room for the key itself. The full name is still read out. */
const SHORT = ['Concert', 'B♭', 'E♭', 'F'];

export function createTuner(store: PracticeStore, audio: AudioController) {
  const node = view('tuner', 'Tuner');
  const updateSettings = (patch: Partial<Settings>) => {
    const { a4, transposition, showUno } = store.get();
    store.dispatch({ type: 'settings', value: { a4, transposition, showUno, ...patch } });
  };
  const transposition = select(TRANSPOSITIONS, value => updateSettings({ transposition: Number(value) }));
  const narrow = matchMedia('(max-width: 800px)');
  const nameKeys = () => [...transposition.options].forEach((option, index) => {
    const { label } = TRANSPOSITIONS[index]!;
    option.textContent = narrow.matches ? SHORT[index]! : label;
    option.ariaLabel = label;
  });
  narrow.addEventListener('change', nameKeys);
  nameKeys();
  const reference = el('input');
  Object.assign(reference, { type: 'range', min: '432', max: '448', step: '1', value: String(store.get().a4) });
  reference.addEventListener('input', () => updateSettings({ a4: Number(reference.value) }));
  const calibration = volumePopover('A4 reference (Hz)', reference, { heading: 'Pitch reference', formatValue: value => `${value} Hz` });
  calibration.node.classList.remove('mobile-only');
  calibration.node.classList.add('tuner-reference');
  const views = segmented('Tuner view', TUNER_VIEWS, value => store.dispatch({ type: 'tuner-view', value }));
  views.node.classList.add('tuner-view');
  const listen = button('Start listening', audio.toggleMic);
  listen.classList.replace('control', 'ui-control');
  listen.classList.add('control--transport', 'tuner-mic');
  const micLabel = el('span', 'tuner-mic-label');
  listen.replaceChildren(micIcon(), micLabel);
  // The strip keeps the settings. Start is at the right, as it is in tuNotes, and phones move it down to the thumb.
  const options = row(optionGroup(optionSelect('Transposition', transposition), calibration.node, views.node, buddyToggle(store)), listen);
  options.classList.add('tuner-options', 'ui-controls');
  node.append(options);

  const body = el('div', 'tuner-body');
  const heading = el('h2', 'tuner-heading', 'Tuner');
  const stage = tunerStage(store, audio);
  body.append(heading, stage.node);
  node.append(body);

  const explorer = el('details', 'sample-panel');
  explorer.append(el('summary', '', 'Explore a sample pitch'));
  const form = el('form', 'sample-form');
  form.id = 'pitch-form';
  const input = numberInput(LIMITS.frequency.min, LIMITS.frequency.max, 440, 'any');
  input.id = 'frequency';
  const check = button('Check pitch');
  check.type = 'submit';
  const clear = button('Clear sample', () => store.dispatch({ type: 'pitch', value: null }));
  form.append(field('Frequency (Hz)', input), check, clear);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (form.reportValidity()) store.dispatch({ type: 'pitch', value: Number(input.value) });
  });
  const summary = el('p', 'small muted');
  summary.id = 'pitch-result';
  summary.setAttribute('role', 'status');
  explorer.append(el('p', 'small muted', 'Manual input only. This does not use your micronarrow.'), form, summary);
  node.append(explorer);

  const unsubscribe = store.subscribe((state) => {
    node.hidden = state.focus !== 'tuner';
    const text = pitchText(state);
    const listening = ['requesting', 'listening', 'no-signal', 'unreliable'].includes(state.micStatus);
    listen.setAttribute('aria-label', listening ? 'Stop listening' : 'Start listening');
    listen.setAttribute('aria-pressed', String(listening));
    listen.title = listening ? 'Stop listening' : 'Start listening';
    responsiveLabel(micLabel, listening ? 'Stop listening' : 'Start listening', listening ? 'Stop' : 'Start listening');
    summary.textContent = state.micStatus === 'idle' ? text.summary : 'Stop listening to explore manual samples.';
    input.disabled = check.disabled = clear.disabled = state.micStatus !== 'idle';
    transposition.value = String(state.transposition);
    // Keep a sixteen-hertz window even when the settings dialog supplies another reference.
    const referenceMin = state.a4 < 432 || state.a4 > 448 ? Math.max(LIMITS.a4.min, Math.min(state.a4 - 8, LIMITS.a4.max - 16)) : 432;
    if (state.a4 < Number(reference.min) || state.a4 > Number(reference.max)) {
      reference.min = String(referenceMin); reference.max = String(referenceMin + 16);
    }
    reference.value = String(state.a4);
    optionText(calibration.trigger, 'A4 ', `${state.a4} Hz`);
    calibration.trigger.setAttribute('aria-label', `A4 = ${state.a4} Hz`);
    views.update(state.tunerView);
    stage.update(state);
  });
  onUnmount(node, () => {
    unsubscribe(); stage.dispose(); narrow.removeEventListener('change', nameKeys);
  });
  return node;
}
