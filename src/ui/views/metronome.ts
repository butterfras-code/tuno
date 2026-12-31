import type { AudioController } from '../../audio/controller.ts';
import { CLICK_SOUNDS, type ClickSound } from '../../music/click-sounds.ts';
import { LIMITS, METERS, meterInfo } from '../../practice/state.ts';
import type { Meter, PracticeStore } from '../../practice/state.ts';
import { actionButton, button, el, iconToggle, optionGroup, optionSelect, responsiveLabel, row, select, view, volumePopover } from '../components.ts';
import { buddyToggle } from '../buddy-head.ts';
import { petTempo } from '../pet-tempo.ts';
import { tempoDrag, tempoInput } from '../tempo.ts';
import playAsset from '../../assets/play.svg';
import stopAsset from '../../assets/stop.svg';
import dragHintAsset from '../../assets/tempo-drag-hint.svg';

export function createMetronome(store: PracticeStore, audio: AudioController) {
  const node = view('metronome', 'Metronome');
  const meter = select(METERS.map(item => ({ ...item, label: `Accent: ${item.value === 'free' ? 'None' : item.label}` })), (value) => store.dispatch({ type: 'meter', value: value as Meter }));
  const beatOne = el('span', 'icon-toggle-beat', '1');
  const showBeats = iconToggle('Show beats', beatOne, () => store.dispatch({ type: 'numbered', value: !store.get().numbered }));
  showBeats.classList.add('beats-toggle');
  const top = el('div', 'metronome-heading ui-controls');
  const play = actionButton('transport', 'Start metronome', audio.toggleMetronome);
  play.classList.add('metronome-play');
  const playIcon = el('span', 'control-icon'), playLabel = el('span');
  playIcon.setAttribute('aria-hidden', 'true');
  play.replaceChildren(playIcon, playLabel);
  top.append(optionGroup(optionSelect('Accent', meter), showBeats, buddyToggle(store)), play);
  const body = el('div', 'metronome-body');
  const pet = petTempo(store, audio);
  const tempo = tempoInput(store, 'Tempo (BPM)', pet.look);
  tempo.classList.add('tempo-input');
  const unit = el('p', 'muted', 'BPM');
  const reading = el('div', 'tempo-reading');
  reading.append(tempo, unit);
  const nudge = (amount: number) => button(`${amount > 0 ? '+' : '−'}${Math.abs(amount)}`, () => {
    const { min, max } = LIMITS.tempo;
    store.dispatch({ type: 'tempo', value: Math.max(min, Math.min(max, store.get().tempo + amount)) });
  });
  const down1 = nudge(-1);
  const down5 = nudge(-5);
  const up1 = nudge(1);
  const up5 = nudge(5);
  const increase = optionGroup(up1, up5);
  const decrease = optionGroup(down1, down5);
  increase.classList.add('tempo-nudges', 'tempo-nudges--increase');
  decrease.classList.add('tempo-nudges', 'tempo-nudges--decrease');
  const transport = el('div', 'tempo-controls');
  transport.append(increase, reading, decrease);
  const friend = el('div', 'pulse-friend');
  friend.append(pet.node);
  const petHint = el('p', 'tempo-pet-hint');
  const tapHint = el('span', 'tempo-pet-hint-line');
  const visualsHint = el('span', 'tempo-pet-hint-line');
  responsiveLabel(tapHint, 'Tap head for tempo', 'Head: tap tempo');
  responsiveLabel(visualsHint, 'Double-tap body for visuals', 'Body: double-tap visuals');
  petHint.append(tapHint, visualsHint);
  const sharedTempo = el('div', 'tempo-and-uno');
  const dragHint = el('img', 'tempo-drag-hint') as HTMLImageElement;
  Object.assign(dragHint, { src: dragHintAsset, alt: '', draggable: false });
  const dragArea = button('Drag to adjust tempo');
  dragArea.className = 'tempo-drag-area';
  dragArea.setAttribute('aria-label', 'Drag to adjust tempo');
  const dragLabel = el('span', 'tempo-drag-label', 'Adjust');
  dragLabel.setAttribute('aria-hidden', 'true');
  dragArea.replaceChildren(dragLabel);
  tempoDrag(dragArea, store, pet.look);
  dragArea.addEventListener('keydown', event => {
    if (['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].includes(event.key)) {
      event.preventDefault();
      const direction = event.key === 'ArrowUp' || event.key === 'ArrowRight' ? 1 : -1;
      store.dispatch({ type: 'tempo', value: Math.max(LIMITS.tempo.min, Math.min(LIMITS.tempo.max, store.get().tempo + direction)) });
    }
  });
  sharedTempo.append(transport, dragHint, friend, dragArea, petHint);
  body.append(sharedTempo);
  const beatHint = el('p', 'beat-hint muted', 'Touch to toggle accents');
  const beats = el('ol', 'beat-grid');
  beats.setAttribute('aria-label', 'Meter beats');
  const beatItems = Array.from({ length: 7 }, (_, index) => {
    const beat = el('li', 'beat');
    const toggle = button(String(index + 1), () => store.dispatch({ type: 'beat-accent', value: index }));
    toggle.classList.add('beat-number');
    toggle.setAttribute('aria-label', `Accent beat ${index + 1}`);
    beat.append(toggle);
    beats.append(beat);
    return beat;
  });
  const subdivision = select([
    ...Array.from({ length: 7 }, (_, i) => ({ value: i + 1, label: `Subdivision: ${i + 1}` })),
  ], (value) => store.dispatch({ type: 'subdivision', value: Number(value) }));
  const sound = select(CLICK_SOUNDS,
    (value) => store.dispatch({ type: 'click-sound', value: value as ClickSound }));
  const mobile = matchMedia('(max-width: 650px), (max-width: 760px) and (max-height: 500px)');
  const syncLabels = () => {
    [...sound.options].forEach(option => { option.textContent = `${mobile.matches ? '' : 'Sound · '}${CLICK_SOUNDS.find(sound => sound.value === option.value)!.label}`; });
  };
  mobile.addEventListener('change', syncLabels);
  syncLabels();
  const volume = el('input');
  Object.assign(volume, { type: 'range', min: '0', max: '100', step: '1' });
  volume.addEventListener('input', () => store.dispatch({ type: 'click-volume', value: Number(volume.value) }));
  const current = el('p', 'current-beat', 'Stopped');
  current.id = 'current-beat';
  const note = el('p', 'small muted', 'Tempo, meter, and subdivisions change at the next unscheduled beat. In 6/8, choose 3 per beat for eighth-note pulses.');
  note.id = 'metronome-availability';
  const subdivisionField = optionSelect('Subdivision', subdivision);
  subdivisionField.classList.add('subdivision-field');
  const soundField = optionSelect('Click sound', sound);
  soundField.classList.add('sound-field');
  const compactVolume = volumePopover('Beat volume', volume);
  compactVolume.node.classList.add('beat-volume');
  const rhythmControls = row(optionGroup(subdivisionField, soundField, compactVolume.node));
  rhythmControls.classList.add('rhythm-controls', 'ui-controls');
  node.append(top, beatHint, beats, current, body, rhythmControls, note);
  store.subscribe((state) => {
    node.hidden = state.focus !== 'metronome';
    const info = meterInfo(state);
    // A steady pulse has no beats to show, even where the older numbered view was saved with it.
    const free = state.meter === 'free', counted = state.numbered && !free;
    playIcon.style.maskImage = `url(${JSON.stringify(state.metronomePlaying ? stopAsset : playAsset)})`;
    responsiveLabel(playLabel, state.metronomePlaying ? 'Stop' : 'Start', state.metronomePlaying ? 'Pause' : 'Start');
    play.setAttribute('aria-label', state.metronomePlaying ? 'Stop metronome' : 'Start metronome');
    play.setAttribute('aria-pressed', String(state.metronomePlaying));
    compactVolume.trigger.textContent = `Volume · ${state.clickVolume}%`;
    subdivision.value = String(state.subdivision);
    sound.value = state.clickSound;
    volume.value = String(state.clickVolume);
    current.textContent = !state.metronomePlaying ? 'Stopped' : state.currentBeat === null ? 'Starting…'
      : `${free ? 'Pulse' : `Beat ${state.currentBeat + 1}${state.currentBeat === 0 ? ' · Downbeat' : ''}`} · Pulse ${state.currentPart + 1}`;

    meter.value = state.meter;
    unit.textContent = 'BPM';
    tempo.classList.toggle('tempo-input--three', state.tempo >= 100);
    showBeats.hidden = free;
    showBeats.setAttribute('aria-pressed', String(counted));
    node.classList.toggle('metronome--numbered', counted);
    node.classList.toggle('metronome--alone', !state.showUno);
    beats.hidden = beatHint.hidden = !counted;
    beats.style.setProperty('--beats', String(info.beats));
    beatItems.forEach((beat, index) => {
      beat.hidden = index >= info.beats;
      beat.setAttribute('aria-current', String(state.currentBeat === index));
      beat.querySelector('button')!.setAttribute('aria-pressed', String(state.beatAccents[index]));
    });
    friend.hidden = !state.showUno;
    down1.disabled = state.tempo === LIMITS.tempo.min;
    down5.disabled = state.tempo === LIMITS.tempo.min;
    up1.disabled = state.tempo === LIMITS.tempo.max;
    up5.disabled = state.tempo === LIMITS.tempo.max;
  });
  return node;
}
