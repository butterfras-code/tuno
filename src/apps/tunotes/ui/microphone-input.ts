import micAsset from '../../../assets/mic.svg';
import { createMicrophoneCapture } from '../../../shared/audio/microphone.ts';
import { type PitchReading, noteFrequency, noteName, writtenToConcert } from '../../../music/pitch.ts';
import { el } from '../../../shared/ui/components.ts';
import type { NoteAnswer } from '../domain/fingering.ts';
import { instruments, type Preset } from '../domain/presets.ts';
import { chromatic, pitchLabel, soundLabel, type SpelledPitch } from '../domain/notation.ts';
import type { PromptToken } from '../engine/practice.ts';
import { MIC_HOLD_MS, MIC_TOLERANCE_CENTS, MicrophoneHold, type MicrophoneHoldOptions, highestRise, malletRise, microphoneTranspositions, soundsHigher } from '../engine/microphone.ts';

export type MicSnapshot = Readonly<{
  live: boolean;
  requesting: boolean;
  statusText: string;
  pitchText: string;
  pitchTitle: string;
  cents: number | null;
  transpositionOffset: string;
  transpositionShort: string;
  error: string;
}>;

const shortTransposition = (offset: string) => {
  const item = microphoneTranspositions.find(entry => String(entry.offset) === offset);
  return item ? item.label.split(' — ')[0]! : 'C';
};

export function microphoneInput(
  accept: (answer: NoteAnswer, token: PromptToken) => void,
  onStateChange?: (snapshot: MicSnapshot) => void,
  holdOptions?: MicrophoneHoldOptions,
  showMicPitch?: () => boolean,
  shared = false,
  currentPitch?: () => SpelledPitch | undefined,
) {
  const holdMs = holdOptions?.holdMs ?? MIC_HOLD_MS;
  const node = el('div', 'notes-mic'); node.hidden = true;
  const controls = el('div', 'notes-mic-controls');
  const toggle = el('button', 'control'); toggle.type = 'button'; toggle.setAttribute('aria-pressed', 'false');
  const icon = el('img', 'notes-mic-icon');
  Object.assign(icon, { src: micAsset, alt: '', width: 24, height: 24 }); toggle.append(icon);
  const label = el('label', 'notes-mic-transposition', 'Transposition');
  const select = el('select', 'control'); select.setAttribute('aria-label', 'Microphone transposition');
  for (const item of microphoneTranspositions) {
    const option = el('option', '', item.label); option.value = String(item.offset); select.append(option);
  }
  try { const saved = localStorage.getItem('tunotes:mic-transposition'); if (microphoneTranspositions.some(item => String(item.offset) === saved)) select.value = saved!; } catch { /* Session-only preference. */ }
  let manualTransposition = select.value;
  label.append(select); controls.append(toggle, label);
  const pitch = el('p', 'notes-mic-pitch', '—');
  const meter = el('div', 'notes-mic-meter'); meter.setAttribute('role', 'meter');
  meter.setAttribute('aria-valuemin', '-50'); meter.setAttribute('aria-valuemax', '50');
  meter.style.setProperty('--mic-tolerance', `${MIC_TOLERANCE_CENTS}%`);
  const marker = el('span', 'notes-mic-marker'); meter.append(marker);
  const scale = el('div', 'notes-mic-scale');
  scale.append(el('span', '', 'Flat'), el('span', '', 'In tune'), el('span', '', 'Sharp'));
  let currentCents: number | null = null;
  const setCents = (cents: number | null) => { currentCents = cents; marker.hidden = cents === null; marker.style.left = `${50 + (cents ?? 0)}%`; meter.setAttribute('aria-valuenow', String(cents ?? 0)); };
  setCents(null);
  meter.setAttribute('aria-label', 'Pitch deviation in cents');
  let displayed: PitchReading | null = null;
  let candidate: number | undefined;
  let candidateSince = 0;
  const clearPitch = () => {
    displayed = null; candidate = undefined;
    pitch.textContent = '—'; pitch.title = 'Written pitch'; setCents(null);
  };
  function displayPitch(reading: PitchReading | null, now: number) {
    if (showMicPitch) {
      if (!showMicPitch()) { clearPitch(); return; }
      // Require a sustained change before renaming the player's note. Short
      // harmonic excursions and dropouts retain the last confirmed reading.
      if (candidate !== reading?.writtenNote) {
        candidate = reading?.writtenNote;
        candidateSince = now;
      }
      if (reading?.writtenNote !== displayed?.writtenNote && now - candidateSince < 150) return;
    }
    displayed = reading;
    // The written note takes the exercise's name. A transposed sound keeps the tuner's usual name.
    const asked = currentPitch?.();
    const note = reading && writtenNote(reading.writtenNote, asked);
    const written = note !== null && (asked && chromatic(asked) === note ? pitchLabel(asked) : soundLabel(note, exercise));
    pitch.textContent = reading ? `${written} · ${Math.round(reading.cents)}¢` : '—';
    pitch.title = reading ? `Written pitch · sounding ${reading.concertNote === note ? written : noteName(reading.concertNote)}` : 'Written pitch';
    setCents(reading?.cents ?? null);
  }
  const hold = el('progress', 'notes-mic-hold'); hold.max = 1; hold.value = 0; hold.setAttribute('aria-label', 'Stable pitch hold');
  const status = el('p', 'muted notes-mic-status', `Start mic, then hold a note for ${holdMs} ms within ±${MIC_TOLERANCE_CENTS} cents.`); status.setAttribute('role', 'status');
  node.append(controls, pitch, scale, meter, hold, status);
  const policy = new MicrophoneHold(holdOptions && { ...holdOptions, expectedNote: heard => {
    const expected = holdOptions.expectedNote?.();
    return expected !== undefined && heard !== undefined && rises() && heard - malletRise(heard, expected, rise) === expected ? heard : expected;
  } });
  let attackToken: PromptToken | undefined, attackPitch: SpelledPitch | undefined;
  /** How far above the written note this student's mallet instrument sounds, once a right answer shows it. */
  let rise: number | undefined, instrument: string | undefined;
  /** A transposition that someone chose by hand is exact. */
  const rises = () => soundsHigher(instrument) && select.value === '0';
  function writtenNote(heard: number, asked: SpelledPitch | undefined) {
    return asked && rises() ? heard - malletRise(heard, chromatic(asked), rise) : heard;
  }
  let active = false, locked = true, token: PromptToken | undefined, identity = '', lastFrame = -1;
  let exercise: Preset | undefined;
  let listeningToReference = false;
  let lastLive = false, lastRequesting = false, lastError = '', lastBlocked = false;
  const getSnapshot = (): MicSnapshot => ({
    live: lastLive,
    requesting: lastRequesting,
    statusText: status.textContent ?? '',
    pitchText: pitch.textContent ?? '—',
    pitchTitle: pitch.title || 'Written pitch',
    cents: currentCents,
    transpositionOffset: select.value,
    transpositionShort: shortTransposition(select.value),
    error: lastError,
  });
  const notify = () => onStateChange?.(getSnapshot());
  const updateStatusMessage = () => {
    const message = lastError || (listeningToReference ? 'Listen to Do…' : lastRequesting
      ? 'Allow microphone access to begin.'
      : lastLive
        ? showMicPitch && !showMicPitch()
          ? 'Mic is live. Scoring begins on your turn.'
          : locked
          ? 'Mic is live — play a note to test. Scoring begins when you start.'
          : lastBlocked
            ? 'Note counted — change note or release to play again.'
            : `Hold a note for ${holdMs} ms within ±${MIC_TOLERANCE_CENTS} cents. A4 = 440 Hz.`
        : `Start mic, then hold a note for ${holdMs} ms within ±${MIC_TOLERANCE_CENTS} cents.`);
    if (status.textContent !== message) status.textContent = message;
    status.toggleAttribute('data-urgent', !!lastError || lastRequesting || lastBlocked);
  };
  const disarm = () => { policy.reset(); hold.value = 0; };
  const clearSubmission = () => { lastBlocked = false; policy.clearSubmission(); hold.value = 0; updateStatusMessage(); notify(); };
  const stop = () => { lastBlocked = false; policy.clear(); hold.value = 0; audio.stop(); };
  const toggleCapture = () => { if (active) audio.toggle(); };
  const syncRangeHint = () => {
    if (!exercise?.pool.length) { audio.setRangeHint(undefined); return; }
    audio.setRangeHint(noteFrequency(writtenToConcert(Math.min(...exercise.pool.map(chromatic)), Number(select.value))));
  };
  const setTransposition = (offset: string) => {
    if (!microphoneTranspositions.some(item => String(item.offset) === offset)) return;
    select.value = offset;
    lastBlocked = false; policy.clear(); hold.value = 0;
    clearPitch();
    manualTransposition = select.value;
    syncRangeHint();
    if (!shared) try { localStorage.setItem('tunotes:mic-transposition', select.value); } catch { /* Session-only preference. */ }
    updateStatusMessage();
    notify();
  };
  toggle.addEventListener('click', toggleCapture);
  select.addEventListener('change', () => setTransposition(select.value));
  const audio = createMicrophoneCapture(state => {
    const live = ['requesting', 'listening', 'no-signal', 'unreliable'].includes(state.micStatus);
    lastLive = live;
    lastRequesting = state.micStatus === 'requesting';
    lastError = state.audioError;
    toggle.setAttribute('aria-label', live ? 'Stop mic' : 'Start mic'); toggle.title = live ? 'Stop mic' : 'Start mic'; toggle.setAttribute('aria-pressed', String(live));
    if (!live) { lastBlocked = false; policy.clear(); clearPitch(); hold.value = 0; }
    if (listeningToReference || !live || state.pitchUpdatedAt === lastFrame) { updateStatusMessage(); notify(); return; }
    lastFrame = state.pitchUpdatedAt;
    const result = policy.update(state.pitchUpdatedAt, state.micStatus === 'listening' ? state.liveHz : null, Number(select.value), active && !locked && !document.hidden, state.micStatus === 'no-signal', state.rms);
    lastBlocked = result.blocked;
    updateStatusMessage();
    if (result.progress === 0) { attackToken = token; attackPitch = currentPitch?.(); }
    hold.value = result.progress;
    // Keep a demo tone that carries into the response from revealing the opener.
    const carriedTone = showMicPitch && !displayed && result.blocked && !result.progress;
    displayPitch(carriedTone ? null : result.reading, state.pitchUpdatedAt);
    notify();
    if (result.answer !== undefined && attackToken) {
      // Answers, saved history and class messages all hold the written note.
      const note = writtenNote(result.answer, attackPitch);
      if (rises() && attackPitch && note === chromatic(attackPitch)) rise = result.answer - note;
      accept({ kind: 'keyboard', note, matchOctave: true }, attackToken);
    }
  });
  const visibility = () => { if (document.hidden) stop(); };
  document.addEventListener('visibilitychange', visibility);
  return { node, stop, disarm, clearSubmission, start: audio.start, get attackStart() { return policy.attackStart; }, toggle: toggleCapture, setTransposition, getSnapshot, focus: () => toggle.focus(),
    referencePlaying(value: boolean) {
      // Forget both partial evidence and the sounding pitch that beginWindow
      // would latch. The singer may start on exactly the same Do.
      listeningToReference = value;
      policy.clear();
      lastBlocked = false;
      hold.value = 0;
      clearPitch();
      updateStatusMessage();
      notify();
    },
    setLocked(value: boolean) {
      locked = value;
      if (value) { lastBlocked = false; policy.reset(); hold.value = 0; }
      updateStatusMessage();
      notify();
    },
    setExercise(preset: Preset) {
      exercise = preset;
      syncRangeHint();
    },
    /** Mallet Percussion whose octave is not known yet. */
    get maybeBells() { return rises() && rise === undefined; },
    /** Concert-to-written, for a student who may be playing the highest-sounding mallet instrument. */
    get soundOffset() { return Number(select.value) - (rises() ? rise ?? highestRise : 0); },
    setInstrument(next: string | undefined) {
      instrument = next; rise = undefined;
      select.value = String(instruments.find(item => item.id === instrument)?.transpose ?? (instrument?.startsWith('vocal-') ? 0 : manualTransposition));
      lastBlocked = false; policy.clear(); hold.value = 0; clearPitch();
      syncRangeHint();
      updateStatusMessage();
      notify();
    },
    enable(value: boolean) { if (active && !value) stop(); active = value; node.hidden = !value; notify(); },
    update(next: PromptToken, disabled: boolean, timed: boolean, overlap = false) {
      if (showMicPitch && !showMicPitch()) clearPitch();
      const key = `${next.session}:${next.prompt}`;
      if (!disabled && (locked || timed && identity !== key && !overlap)) policy.beginWindow(performance.now());
      if (identity !== key && !overlap || disabled) { policy.reset(); hold.value = 0; attackToken = next; attackPitch = currentPitch?.(); }
      identity = key; token = next; locked = disabled;
      updateStatusMessage();
      notify();
    },
    dispose() { audio.dispose(); document.removeEventListener('visibilitychange', visibility); },
  };
}
