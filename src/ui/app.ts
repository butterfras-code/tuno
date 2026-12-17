import { getBuddy, subscribeBuddy } from '../shared/theme/buddy.ts';
import { portrait } from '../official/shared/ui/buddies.ts';
import { names as brandNames } from '../shared/brand/names.ts';
import { mountLandscape } from '../official/site/landscape.ts';
import './practice-art.css';
import { shareControl } from '../shared/sharing/share-control.ts';
import { captureTools, toolAdapter } from '../practice/sharing.ts';
import { addActivityShare } from '../shared/ui/shell.ts';
import { createAppHeader } from '../shared/ui/app-header.ts';
import { toolPaths } from '../shared/ui/tuno-routes.ts';
import classicTap from '../official/assets/character/classic/tap.svg';
import tapHeadAsset from '../official/assets/uno-tap-head.svg';
import tapHeadWonderlandAsset from '../official/assets/uno-tap-head-wonderland.svg';
import micAsset from '../assets/mic.svg';
import playAsset from '../assets/play.svg';
import stopAsset from '../assets/stop.svg';
import { pickAsset } from '../shared/theme/assets.ts';
import { subscribeTheme } from '../shared/theme/state.ts';
import { onUnmount } from '../shared/ui/unmount.ts';
import { prepareOffline } from '../distribution/offline.ts';
import { createAudioController } from '../audio/controller.ts';
import { noteName } from '../music/pitch.ts';
import { LIMITS, TOOLS, TUNER_ACCURACIES } from '../practice/state.ts';
import type { PracticeStore } from '../practice/state.ts';
import { button, el, micStatusText, pitchText, responsiveLabel, selectorPopover, volumePopover } from './components.ts';
import { createSettings } from './settings.ts';
import { createTuner } from './views/tuner.ts';
import { createTone } from './views/tone.ts';
import { createMetronome } from './views/metronome.ts';
import { tempoInput } from './tempo.ts';
import { createMobileTools } from './mobile-tools.ts';
import { createAppFooter } from '../shared/ui/app-footer.ts';
import { toolLabel } from './tool-label.ts';

const tapHeads = { classic: classicTap, default: tapHeadAsset, wonderland: tapHeadWonderlandAsset } as const;

/** Mount once. Views observe the same store and retain DOM/focus across updates. */
export function mountApp(root: HTMLElement, store: PracticeStore) {
  const audio = createAudioController(store);
  window.addEventListener('pagehide', audio.stopAll);
  window.addEventListener('class-pause', audio.stopAll);
  document.addEventListener('visibilitychange', () => audio.visibilityChanged(document.hidden));
  const settings = createSettings(store);
  const header = createAppHeader(brandNames.tuno, 'Practice with a friend.');
  mountLandscape(header);
  const navigation = el('nav', 'focus-navigation');
  navigation.setAttribute('aria-label', `${brandNames.tuno} tools`);
  const links = TOOLS.map((tool) => {
    const control = el('a', 'control');
    control.href = toolPaths[tool.id];
    control.addEventListener('click', event => {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      store.dispatch({ type: 'focus', value: tool.id });
    });
    toolLabel(control, tool.id);
    control.setAttribute('aria-label', tool.label);
    control.setAttribute('aria-controls', `view-${tool.id}`);
    navigation.append(control);
    return control;
  });
  const main = el('main', 'practice-surface');
  main.id = 'practice';
  main.tabIndex = -1;
  const stopAllButton = button('Stop all audio', () => {
    const hadFocus = document.activeElement === stopAllButton;
    audio.stopAll();
    if (hadFocus) main.focus();
  });
  stopAllButton.classList.add('stop-all-button');
  stopAllButton.setAttribute('aria-label', 'Stop all audio');
  stopAllButton.title = 'Stop all audio';
  const stopAllIcon = el('img', 'control-icon');
  Object.assign(stopAllIcon, { src: stopAsset, alt: '' });
  stopAllButton.replaceChildren(stopAllIcon, el('span', 'stop-all-label', 'Stop all audio'));
  stopAllButton.hidden = true;
  const panelHeader = el('div', 'practice-navigation');
  panelHeader.append(navigation, stopAllButton);
  addActivityShare(header, shareControl(toolAdapter,() => captureTools(store)));
  main.append(panelHeader, createTuner(store, audio), createTone(store, audio), createMetronome(store, audio));
  const tools = el('aside', 'tool-strip');
  tools.setAttribute('aria-label', 'Practice tools');
  const popups: HTMLElement[] = [];
  const accuracyPicker = selectorPopover('Tuner accuracy', TUNER_ACCURACIES, value => store.dispatch({ type: 'tuner-accuracy', value: value as typeof TUNER_ACCURACIES[number]['value'] }));
  popups.push(accuracyPicker.popup);
  // The piano can browse a different octave while the reference tone keeps sounding.
  const toneOctave = (note: number) => Math.floor(note / 12) - 1;
  const selectQuickTone = (pitchClass: number, octave: number) => {
    store.dispatch({ type: 'tone-note', value: (octave + 1) * 12 + pitchClass });
  };
  const notePicker = selectorPopover('Note', Array.from({ length: 12 }, (_, value) => ({ value, label: noteName(60 + value).replace(/\d+$/, '') })), value => {
    // C7 is the keyboard's top endpoint. Other notes stop at octave 6.
    const pitchClass = Number(value);
    const octave = toneOctave(store.get().toneNote);
    selectQuickTone(pitchClass, pitchClass === 0 ? octave : Math.min(octave, LIMITS.octave.max));
  });
  const octavePicker = selectorPopover('Octave', Array.from({ length: LIMITS.octave.max }, (_, i) => ({ value: i + 1, label: String(i + 1) })), value => {
    const octave = Number(value);
    store.dispatch({ type: 'octave', value: octave });
    selectQuickTone(store.get().toneNote % 12, octave);
  });
  const subdivPicker = selectorPopover('Quick subdivision', Array.from({ length: 7 }, (_, i) => ({ value: i + 1, label: String(i + 1) })), value => store.dispatch({ type: 'subdivision', value: Number(value) }));
  popups.push(notePicker.popup, octavePicker.popup, subdivPicker.popup);
  const volumeInput = el('input');
  Object.assign(volumeInput, { type: 'range', min: '0', max: '100', step: '1' });
  volumeInput.addEventListener('input', () => store.dispatch({ type: 'tone-volume', value: Number(volumeInput.value) }));
  const quickVolume = volumePopover('Quick tone volume', volumeInput);
  popups.push(quickVolume.node.querySelector('.volume-popup')!);
  const iconLabel = (control: HTMLButtonElement, label: string, asset: string) => {
    control.setAttribute('aria-label', label);
    let icon = control.querySelector('img');
    if (!icon) { icon = el('img', 'control-icon'); icon.alt = ''; control.replaceChildren(icon); }
    if (icon.getAttribute('src') !== asset) icon.src = asset;
  };
  const summaries = TOOLS.map((tool) => {
    const card = el('section', 'tool-card');
    const title = el('h2', 'eyebrow', tool.label.toUpperCase());
    const status = el('p', 'tool-status');
    const tempoStatus = el('span');
    const action = tool.id === 'tuner'
      ? button('Start listening', audio.toggleMic)
      : tool.id === 'tone'
        ? button('Play tone', audio.toggleTone)
        : button('Start metronome', audio.toggleMetronome);
    toolLabel(title, tool.id, true);
    const compact = el('div', 'compact-tools');
    const compactControl = (label: string, control: HTMLElement) => {
      const column = el('div', 'compact-tool');
      column.append(el('span', 'compact-label', label), control);
      compact.append(column);
      return column;
    };
    card.append(title, compact);
    if (tool.id === 'tuner') {
      compactControl('MIC', action);
      compactControl('PITCH', status);
      compactControl('ACCURACY', accuracyPicker.trigger);
      compact.append(el('div', 'compact-tool compact-tool--empty'));
    } else if (tool.id === 'tone') {
      compactControl('PLAY', action);
      compactControl('VOLUME', quickVolume.trigger);
      compactControl('NOTE', notePicker.trigger);
      compactControl('OCTAVE', octavePicker.trigger);
    } else {
      compactControl('START', action);
      status.append(tempoInput(store, 'Quick tempo (BPM)'), tempoStatus);
      compactControl('TEMPO', status);
      const tap = button('Tap tempo', audio.tapTempo);
      tap.classList.add('tool-tap');
      iconLabel(tap, 'Tap tempo', pickAsset(tapHeads));
      const tapIcon = tap.querySelector('img')!;
      tapIcon.classList.add('tap-head');
      const refresh = () => {
        tapIcon.src = getBuddy()==='Uno' ? pickAsset(tapHeads) : portrait(getBuddy(),true);
      };
      refresh();
      onUnmount(tap, subscribeTheme(refresh));
      onUnmount(tap, subscribeBuddy(refresh));
      compactControl('TAP', tap);
      compactControl('SUBDIVISION', subdivPicker.trigger);
    }
    tools.append(card);
    return { title, status, action, tempoStatus };
  });
  createMobileTools(tools);
  const availability = el('p', '', 'Reference tones and metronome clicks may be picked up by the microphone. Use headphones to compare.');
  availability.id = 'audio-availability';
  const offline = el('p', 'teal');
  offline.id = 'offline-status';
  prepareOffline(offline);
  const error = el('p');
  error.setAttribute('role', 'status');
  const footer = createAppFooter({ status: offline, message: error });
  const extra = el('details', 'footer-extra');
  extra.append(el('summary', '', 'More practice tools'), availability);
  settings.node.append(extra);
  const explorer = main.querySelector<HTMLElement>('.sample-panel')!;
  extra.append(explorer);
  root.append(header, main, tools, footer, settings.node, ...popups);
  store.subscribe((state) => {
    links.forEach((link, index) => TOOLS[index]!.id === state.focus ? link.setAttribute('aria-current', 'page') : link.removeAttribute('aria-current'));
    error.textContent = state.audioError;
    const listening = ['requesting', 'listening', 'no-signal', 'unreliable'].includes(state.micStatus);
    const anyActive = listening || state.tonePlaying || state.metronomePlaying;
    const stopAllHadFocus = !anyActive && document.activeElement === stopAllButton;
    stopAllButton.hidden = !anyActive;
    if (stopAllHadFocus) main.focus();
    iconLabel(summaries[0]!.action, listening ? 'Stop listening' : 'Start listening', micAsset);
    summaries[0]!.action.setAttribute('aria-pressed', String(listening));
    accuracyPicker.update(state.tunerAccuracy);
    iconLabel(summaries[1]!.action, state.tonePlaying ? 'Stop tone' : 'Play tone', state.tonePlaying ? stopAsset : playAsset);
    summaries[1]!.action.setAttribute('aria-pressed', String(state.tonePlaying));
    summaries[0]!.status.textContent = state.micStatus !== 'idle' ? micStatusText(state.micStatus) : state.manualHz === null ? '—' : `Sample · ${pitchText(state).note}`;
    responsiveLabel(summaries[1]!.status, `${noteName(state.toneNote)} · ${state.sustain ? 'Sustain' : 'Selected'}`, noteName(state.toneNote));
    iconLabel(summaries[2]!.action, state.metronomePlaying ? 'Stop metronome' : 'Start metronome', state.metronomePlaying ? stopAsset : playAsset);
    summaries[2]!.action.setAttribute('aria-pressed', String(state.metronomePlaying));
    responsiveLabel(summaries[2]!.tempoStatus, ` BPM · ${state.metronomePlaying ? 'Playing' : 'Stopped'}`, ' BPM');
    notePicker.update(state.toneNote % 12);
    octavePicker.update(toneOctave(state.toneNote));
    quickVolume.trigger.textContent = `${state.toneVolume}%`;
    volumeInput.value = String(state.toneVolume);
    subdivPicker.update(state.subdivision);
    if (pitchText(state).note !== '—') summaries[0]!.status.textContent = `${pitchText(state).note} · ${pitchText(state).detail.split(' · ')[1]!.replace(' cents', '¢')}`;
  });
}
