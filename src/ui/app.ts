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
import { actionButton, button, el, micStatusText, pitchText, responsiveLabel, selectorPopover, volumePopover } from './components.ts';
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
  const stopAllIcon = el('span', 'control-icon');
  stopAllIcon.setAttribute('aria-hidden', 'true');
  stopAllIcon.style.maskImage = `url(${JSON.stringify(stopAsset)})`;
  const stopAllLabel = el('span', 'stop-all-label', 'Stop all');
  stopAllLabel.append(el('span', 'stop-all-more', ' audio'));
  stopAllButton.replaceChildren(stopAllIcon, stopAllLabel);
  stopAllButton.hidden = true;
  const panelHeader = el('div', 'practice-navigation');
  panelHeader.append(navigation);
  addActivityShare(header, shareControl(toolAdapter,() => captureTools(store)));
  // Its slot keeps the room while the button is hidden, so nothing moves when sound starts.
  const stopAllSlot = el('span', 'stop-all-slot');
  stopAllSlot.append(stopAllButton);
  const demonstration = new URLSearchParams(location.search).has('class-demo');
  // In a class the room's bar is the page header, and it can arrive after this page. A class demonstration has neither.
  const houseStopAll = () => {
    const right = header.querySelector('.shell-right') ?? document.querySelector('.shell-bar .shell-right');
    if (right && stopAllSlot.parentElement !== right) right.prepend(stopAllSlot);
    else if (!stopAllSlot.isConnected) root.append(stopAllSlot);
    stopAllSlot.classList.toggle('stop-all-slot--class', !header.contains(stopAllSlot));
  };
  if (!demonstration) houseStopAll();
  // Scrolling the header away leaves the button in the corner of the window.
  const slotSeen = new IntersectionObserver(([entry]) => stopAllSlot.classList.toggle('stop-all-slot--away', !entry!.isIntersecting));
  if (demonstration) { root.append(stopAllSlot); stopAllSlot.classList.add('stop-all-slot--away'); }
  else slotSeen.observe(stopAllSlot);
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
  const summaries = TOOLS.map((tool) => {
    const card = el('section', 'tool-card');
    const title = el('h2', 'eyebrow', tool.label.toUpperCase());
    const status = el('p', 'tool-status');
    const tempoStatus = el('span');
    const [start, stop, toggle] = tool.id === 'tuner'
      ? ['Start listening', 'Stop listening', audio.toggleMic] as const
      : tool.id === 'tone'
        ? ['Play tone', 'Stop tone', audio.toggleTone] as const
        : ['Start metronome', 'Stop metronome', audio.toggleMetronome] as const;
    const action = actionButton('transport', start, toggle);
    action.classList.add('control--compact');
    const icon = el('span', 'control-icon');
    action.replaceChildren(icon);
    toolLabel(title, tool.id, true);
    const compact = el('div', 'compact-tools');
    const compactControl = (label: string, control: HTMLElement) => {
      const column = el('div', 'compact-tool');
      const caption = el('span', 'compact-label', label);
      column.append(caption, control);
      compact.append(column);
      return caption;
    };
    card.append(title, compact);
    const caption = compactControl('', action);
    action.parentElement!.classList.add('ui-controls');
    function updateAction(active: boolean) {
      if (action.getAttribute('aria-pressed') === String(active)) return;
      action.setAttribute('aria-pressed', String(active));
      action.setAttribute('aria-label', active ? stop : start);
      caption.textContent = active ? 'STOP' : tool.id === 'tone' ? 'PLAY' : 'START';
      const asset = tool.id === 'tuner' ? micAsset : active ? stopAsset : playAsset;
      icon.style.maskImage = `url(${JSON.stringify(asset)})`;
    }
    if (tool.id === 'tuner') {
      compactControl('PITCH', status);
      compactControl('ACCURACY', accuracyPicker.trigger);
      compact.append(el('div', 'compact-tool compact-tool--empty'));
    } else if (tool.id === 'tone') {
      compactControl('VOLUME', quickVolume.trigger);
      compactControl('NOTE', notePicker.trigger);
      compactControl('OCTAVE', octavePicker.trigger);
    } else {
      status.append(tempoInput(store, 'Quick tempo (BPM)'), tempoStatus);
      compactControl('TEMPO', status);
      const tap = button('Tap tempo', audio.tapTempo);
      tap.classList.add('tool-tap');
      tap.setAttribute('aria-label', 'Tap tempo');
      const tapIcon = el('img', 'control-icon tap-head');
      tapIcon.alt = '';
      tap.replaceChildren(tapIcon);
      const refresh = () => {
        tapIcon.src = getBuddy()==='Uno' ? pickAsset(tapHeads) : portrait(getBuddy(),'icon');
      };
      refresh();
      onUnmount(tap, subscribeTheme(refresh));
      onUnmount(tap, subscribeBuddy(refresh));
      compactControl('TAP', tap);
      compactControl('SUBDIVISION', subdivPicker.trigger);
    }
    tools.append(card);
    return { title, status, updateAction, tempoStatus };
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
    if (!demonstration) houseStopAll();
    stopAllButton.hidden = !anyActive;
    if (stopAllHadFocus) main.focus();
    summaries[0]!.updateAction(listening);
    accuracyPicker.update(state.tunerAccuracy);
    summaries[1]!.updateAction(state.tonePlaying);
    summaries[0]!.status.textContent = state.micStatus !== 'idle' ? micStatusText(state.micStatus) : state.manualHz === null ? '—' : `Sample · ${pitchText(state).note}`;
    responsiveLabel(summaries[1]!.status, `${noteName(state.toneNote)} · ${state.sustain ? 'Sustain' : 'Selected'}`, noteName(state.toneNote));
    summaries[2]!.updateAction(state.metronomePlaying);
    responsiveLabel(summaries[2]!.tempoStatus, ` BPM · ${state.metronomePlaying ? 'Playing' : 'Stopped'}`, ' BPM');
    notePicker.update(state.toneNote % 12);
    octavePicker.update(toneOctave(state.toneNote));
    quickVolume.trigger.textContent = `${state.toneVolume}%`;
    volumeInput.value = String(state.toneVolume);
    subdivPicker.update(state.subdivision);
    const { note, brief: [cents, aim] } = pitchText(state), pitch = summaries[0]!.status;
    pitch.classList.toggle('tool-status--aimed', Boolean(aim));
    if (note !== '—') {
      const text = cents ? `${note} · ${cents}` : note;
      // Measured from a moved target the reading is longer, so it takes two lines.
      if (aim) pitch.replaceChildren(el('span', '', text), ' ', el('span', '', aim));
      else pitch.textContent = text;
    }
  });
}
