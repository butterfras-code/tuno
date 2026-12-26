import { buddyName, subscribeBuddy } from '../../shared/theme/buddy.ts';
import { onUnmount } from '../../shared/ui/unmount.ts';
import type { AudioController } from '../../audio/controller.ts';
import micAsset from '../../assets/mic.svg';
import { tunerStage } from '../tuner/stage.ts';
import { LIMITS, TRANSPOSITIONS } from '../../practice/state.ts';
import { TUNER_VIEWS } from '../../music/tool-options.ts';
import type { PracticeStore, Settings } from '../../practice/state.ts';
import { button, el, field, numberInput, pitchText, responsiveLabel, row, view, selectorPopover, volumePopover } from '../components.ts';

export function createTuner(store: PracticeStore, audio: AudioController) {
  const node = view('tuner', 'Tuner');
  const updateSettings = (patch: Partial<Settings>) => {
    const { a4, transposition, showUno } = store.get();
    store.dispatch({ type: 'settings', value: { a4, transposition, showUno, ...patch } });
  };
  const transposition = selectorPopover('Transposition', TRANSPOSITIONS, value => updateSettings({ transposition: Number(value) }));
  const reference = el('input');
  Object.assign(reference, { type: 'range', min: '432', max: '448', step: '1', value: String(store.get().a4) });
  reference.addEventListener('input', () => updateSettings({ a4: Number(reference.value) }));
  const calibration = volumePopover('A4 reference (Hz)', reference, { heading: 'Pitch reference', formatValue: value => `${value} Hz` });
  calibration.node.classList.remove('mobile-only');
  calibration.node.classList.add('tuner-reference');
  const showUno = button(`Show ${buddyName()}`, () => updateSettings({ showUno: !store.get().showUno }));
  showUno.classList.add('control--toggle');
  const listen = button('Start listening', audio.toggleMic);
  listen.classList.replace('control', 'ui-control');
  listen.classList.add('control--transport', 'tuner-mic');
  const micIcon = el('span', 'control-icon');
  micIcon.setAttribute('aria-hidden', 'true');
  micIcon.style.maskImage = `url(${JSON.stringify(micAsset)})`;
  const micLabel = el('span', 'tuner-mic-label', 'Start listening');
  listen.replaceChildren(micIcon, micLabel);
  const options = row(listen, transposition.trigger, calibration.node, showUno);
  options.classList.add('tuner-options', 'ui-controls');
  node.append(options, transposition.popup);

  const viewButton = button('View: Dial', () => store.dispatch({ type: 'tuner-view', value: store.get().tunerView === 'dial' ? 'trail' : 'dial' }));
  viewButton.classList.add('tuner-view');
  showUno.before(viewButton);

  const body = el('div', 'tuner-body');
  const heading = el('h2', 'tuner-heading', 'Tuner');
  const stage = tunerStage(store, audio, micIcon);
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
  explorer.append(el('p', 'small muted', 'Manual input only. This does not use your microphone.'), form, summary);
  node.append(explorer);

  onUnmount(node, subscribeBuddy(() => { showUno.textContent = 'Show ' + buddyName(); }));
  const unsubscribe = store.subscribe((state) => {
    node.hidden = state.focus !== 'tuner';
    const text = pitchText(state);
    const listening = ['requesting', 'listening', 'no-signal', 'unreliable'].includes(state.micStatus);
    listen.setAttribute('aria-label', listening ? 'Stop listening' : 'Start listening');
    listen.setAttribute('aria-pressed', String(listening));
    listen.title = listening ? 'Stop listening' : 'Start listening';
    micLabel.textContent = listening ? 'Stop listening' : 'Start listening';
    summary.textContent = state.micStatus === 'idle' ? text.summary : 'Stop listening to explore manual samples.';
    input.disabled = check.disabled = clear.disabled = state.micStatus !== 'idle';
    const transposeLabel = TRANSPOSITIONS.find(option => option.value === state.transposition)!.label;
    transposition.update(state.transposition);
    const compact = state.transposition === 0 ? 'Concert pitch' : `${({ 2: 'B♭', 9: 'E♭', 7: 'F' } as Record<number, string>)[state.transposition]} (+${state.transposition})`;
    responsiveLabel(transposition.trigger, `${transposeLabel} ▾`, `${compact} ▾`);
    transposition.trigger.setAttribute('aria-label', 'Transposition');
    // Keep a sixteen-hertz window even when the settings dialog supplies another reference.
    const referenceMin = state.a4 < 432 || state.a4 > 448 ? Math.max(LIMITS.a4.min, Math.min(state.a4 - 8, LIMITS.a4.max - 16)) : 432;
    if (state.a4 < Number(reference.min) || state.a4 > Number(reference.max)) {
      reference.min = String(referenceMin); reference.max = String(referenceMin + 16);
    }
    reference.value = String(state.a4);
    calibration.trigger.textContent = `${state.a4} Hz`;
    calibration.trigger.setAttribute('aria-label', `A4 = ${state.a4} Hz`);
    showUno.setAttribute('aria-pressed', String(state.showUno));
    viewButton.textContent = `View: ${TUNER_VIEWS.find(option => option.value === state.tunerView)!.label}`;
    stage.update(state);
  });
  onUnmount(node, () => {
    unsubscribe(); stage.dispose();
  });
  return node;
}
