import { buddyName, subscribeBuddy } from '../../shared/theme/buddy.ts';
import { onUnmount } from '../../shared/ui/unmount.ts';
import type { AudioController } from '../../audio/controller.ts';
import { animatedUno } from '../../official/shared/ui/expectant-uno.ts';
import { tunerAnimation } from '../../practice/tuner-animation.ts';
import micAsset from '../../assets/mic.svg';
import boneAsset from '../../official/assets/pitch-bone.svg';
import wonderlandBoneAsset from '../../official/assets/pitch-bone-wonderland.svg';
import { pickAsset } from '../../shared/theme/assets.ts';
import { subscribeTheme } from '../../shared/theme/state.ts';

const pitchBones = { default: boneAsset, wonderland: wonderlandBoneAsset } as const;
import { displayedHz, LIMITS, pitchReading, TRANSPOSITIONS } from '../../practice/state.ts';
import { TUNER_ACCURACIES } from '../../music/tool-options.ts';
import type { PracticeStore, Settings } from '../../practice/state.ts';
import { button, el, micStatusText, field, numberInput, pitchText, responsiveLabel, row, view, selectorPopover, volumePopover } from '../components.ts';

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

  const body = el('div', 'tuner-body');
  const readout = el('div', 'pitch-readout');
  const caption = el('h2', 'eyebrow', 'TUNER');
  const note = el('p', 'pitch-note', '—');
  const detail = el('p', 'pitch-detail muted');
  const feedback = el('p', 'pitch-feedback');
  const hint = el('p', 'muted small', 'Start listening or explore a sample pitch.');
  readout.append(caption, note, detail, feedback, hint);

  const lane = el('div', 'pitch-lane');
  lane.setAttribute('aria-hidden', 'true');
  lane.append(el('span', 'lane-label lane-label--sharp', 'SHARP'), el('div', 'lane-gradient'));
  for (const cents of [50, 25, 0, -25, -50]) {
    const tick = el('div', cents === 0 ? 'lane-tick lane-tick--center' : 'lane-tick');
    tick.style.top = `${((50 - cents) / 100) * 100}%`;
    tick.append(el('span', '', cents > 0 ? `+${cents}` : String(cents).replace('-', '−')));
    lane.append(tick);
  }
  lane.append(el('div', 'lane-stay'), el('div', 'lane-center'), el('span', 'lane-label lane-label--flat', 'FLAT'));
  const marker = el('img', 'pitch-marker');
  Object.assign(marker, { src: pickAsset(pitchBones), width: 114, height: 30, alt: '' });
  marker.hidden = true;
  const stopBoneTheme = subscribeTheme(theme => { marker.src = pickAsset(pitchBones, theme); });
  lane.append(marker);

  const friend = el('div', 'tuner-friend tuner-friend--sleeping');
  const encouragement = el('p', 'hold-feedback mobile-only teal', 'Ready when you are.');
  const holdCaption = el('div', 'hold-caption');
  const wakeButton = button(`Wake ${buddyName()}!`, audio.toggleMic);
  wakeButton.classList.add('wake-uno-button');
  const wakeLabel = el('span', '', `Wake ${buddyName()}!`);
  wakeButton.replaceChildren(micIcon.cloneNode(), wakeLabel);
  const holdStatus = el('p', 'hold-status muted');
  holdStatus.setAttribute('role', 'status');
  holdStatus.hidden = true;
  holdCaption.append(wakeButton, holdStatus);
  const hold = el('progress', 'hold-progress');
  hold.max = 1;
  hold.value = 0;
  hold.setAttribute('aria-label', 'Steady pitch hold');
  const dog = animatedUno('', true, undefined, 'tuner');
  dog.pose('sleep');
  dog.node.addEventListener('click', () => {
    if (!['requesting', 'listening', 'no-signal', 'unreliable'].includes(store.get().micStatus)) audio.toggleMic();
  });
  friend.append(encouragement, dog.node, el('p', 'friend-caption', 'A little practice. A good friend.'), hold, holdCaption);
  const syncHoldPrompt = (live: boolean) => {
    friend.classList.toggle('tuner-friend--sleeping', !live);
    wakeButton.hidden = live;
    const wakeText = live ? '' : `Wake ${buddyName()}!`;
    if (wakeLabel.textContent !== wakeText) wakeLabel.textContent = wakeText;
    holdStatus.hidden = !live;
    const holdText = live ? `Hold a note to give ${buddyName()} a treat` : '';
    if (holdStatus.textContent !== holdText) holdStatus.textContent = holdText;
  };
  const describePitch = (inTune: boolean, live: boolean) => {
    const state = store.get();
    const reading = pitchReading(state);
    const { direction } = pitchText(state);
    const sharp = reading !== null && reading.cents > 0;
    const encouragementText = !reading ? 'Ready when you are.'
      : inTune ? (live ? 'Hold steady.' : 'Right there.')
      : sharp ? 'A little lower.' : 'A little higher.';
    if (encouragement.textContent !== encouragementText) encouragement.textContent = encouragementText;
    if (reading && inTune) {
      const cents = `${reading.cents < 0 ? '−' : sharp ? '+' : ''}${Math.abs(reading.cents).toFixed(0)}`;
      responsiveLabel(feedback, live ? 'Right there. Hold steady.' : 'Right there.', `${cents} cents · In tune`);
    } else {
      // The smoothed number can still read zero for a moment after the note has left.
      const text = direction === 'In tune' ? encouragementText : direction;
      responsiveLabel(feedback, text, text);
    }
  };
  const animation = tunerAnimation(store, (result, live) => {
    const reading = pitchReading(store.get());
    dog.pose(live ? result.pose : 'sleep');
    hold.value = live ? result.progress : 0;
    describePitch(result.inTune, live);
    syncHoldPrompt(live);
    marker.hidden = !reading;
    if (reading) marker.style.top = `${50 - reading.cents}%`;
  });
  body.append(readout, lane, friend);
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

  onUnmount(node, subscribeBuddy(() => {
    showUno.textContent = 'Show ' + buddyName();
    syncHoldPrompt(animation.live);
    if (store.get().micStatus !== 'idle') caption.textContent = buddyName() + ' hears...';
  }));
  const unsubscribe = store.subscribe((state) => {
    node.hidden = state.focus !== 'tuner';
    const text = pitchText(state);
    const listening = ['requesting', 'listening', 'no-signal', 'unreliable'].includes(state.micStatus);
    listen.setAttribute('aria-label', listening ? 'Stop listening' : 'Start listening');
    listen.setAttribute('aria-pressed', String(listening));
    listen.title = listening ? 'Stop listening' : 'Start listening';
    micLabel.textContent = listening ? 'Stop listening' : 'Start listening';
    syncHoldPrompt(['listening', 'unreliable', 'no-signal'].includes(state.micStatus));
    hint.textContent = state.micStatus === 'idle' ? 'Start listening or explore a sample pitch.' : `${state.micStatus === 'no-signal' ? 'Play a note' : micStatusText(state.micStatus)} · Level ${state.rms.toFixed(3)} · Pitch quality ${state.quality.toFixed(2)}`;
    caption.textContent = state.micStatus !== 'idle' ? `${buddyName()} hears...` : state.manualHz === null ? 'TUNER' : 'SAMPLE PITCH';
    note.textContent = text.note;
    responsiveLabel(detail, text.detail, displayedHz(state) === null ? 'No pitch yet' : `${displayedHz(state)!.toFixed(1)} Hz`);
    const reading = pitchReading(state);
    readout.classList.toggle('pitch-readout--idle', reading === null);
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
    friend.hidden = !state.showUno;
    body.classList.toggle('tuner-body--no-friend', !state.showUno);
    // Missing evidence clears immediately, without waiting for the next paint.
    if (!reading) {
      marker.hidden = true;
      describePitch(false, false);
    }
    const { enterCents, leaveCents } = TUNER_ACCURACIES.find(option => option.value === state.tunerAccuracy)!;
    lane.style.setProperty('--enter-cents', String(enterCents));
    lane.style.setProperty('--leave-cents', String(leaveCents));
    animation.wake();
  });
  onUnmount(node, () => {
    unsubscribe(); stopBoneTheme(); animation.dispose(); dog.dispose();
  });
  return node;
}
