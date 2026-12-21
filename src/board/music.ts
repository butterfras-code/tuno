import { createAudioController } from '../audio/controller.ts';
import {
  createPracticeStore,
  pitchReading,
  TRANSPOSITIONS,
  METERS,
  meterInfo,
  LIMITS,
  type Meter,
} from '../practice/state.ts';
import { TUNER_FEEDBACK } from '../practice/feedback.ts';
import { TUNER_ACCURACIES, type TunerAccuracy } from '../music/tool-options.ts';
import { noteName } from '../music/pitch.ts';
import { CLICK_SOUNDS, type ClickSound } from '../music/click-sounds.ts';
import { beatDog } from '../official/ui/beat-dog.ts';
import { select, numberInput } from '../shared/ui/components.ts';
import { clamp, type Of } from './model.ts';
import { actionButton, btn, dialog, el, labeled, row, toggle, type View } from './ui.ts';

export function music() {
  const store = createPracticeStore(),
    audio = createAudioController(store);
  document.addEventListener('visibilitychange', () => audio.visibilityChanged(document.hidden));
  function metronome(d: Of<'metronome'>, { body, changed, settings, dispose }: View) {
    const dog = beatDog();
    const bpm = numberInput(LIMITS.tempo.min, LIMITS.tempo.max, d.tempo);
    bpm.ariaLabel = 'Beats per minute';
    const tap = btn('Tap tempo', () => {
      audio.tapTempo();
      dog.nod();
    });
    const play = actionButton('transport', 'Start', audio.toggleMetronome);
    const beats = el('div', 'beats'),
      readout = el('div', 'bpm');
    const error = el('small');
    error.role = 'status';
    const set = (v: number) => {
      store.dispatch({ type: 'tempo', value: clamp(v, LIMITS.tempo.min, LIMITS.tempo.max) });
      bpm.value = String(store.get().tempo);
    };
    bpm.onchange = () => set(bpm.valueAsNumber);
    const less = btn('−', () => set(d.tempo - 1)),
      more = btn('+', () => set(d.tempo + 1));
    less.ariaLabel = 'Slower';
    more.ariaLabel = 'Faster';
    readout.append(bpm, el('small', '', 'BPM'));
    const tempo = row(less, readout, more);
    tempo.classList.add('tempo');
    const face = el('div', 'met-face');
    face.append(dog.node, tempo);
    body.append(face, beats, error, row(play, tap));
    function apply() {
      store.dispatch({ type: 'tempo', value: d.tempo });
      store.dispatch({ type: 'meter', value: d.meter });
      store.dispatch({ type: 'subdivision', value: d.subdivision });
      store.dispatch({ type: 'click-sound', value: d.clickSound });
      store.dispatch({ type: 'click-volume', value: d.clickVolume });
      store.dispatch({ type: 'accent', value: d.accent });
      beats.replaceChildren(...Array.from({ length: meterInfo(store.get()).beats || 1 }, () => el('i')));
    }
    apply();
    settings('Metronome settings', () => {
      const meter = select(METERS),
        sound = select(CLICK_SOUNDS),
        parts = numberInput(1, 7, d.subdivision),
        vol = numberInput(0, 100, d.clickVolume);
      meter.value = d.meter;
      sound.value = d.clickSound;
      vol.type = 'range';
      let accent = d.accent;
      const modal = dialog(
        'Metronome',
        labeled('Meter', meter),
        labeled('Clicks per beat', parts),
        labeled('Sound', sound),
        labeled('Volume', vol),
        toggle('Accent first beat', accent, (v) => (accent = v)),
      );
      modal.append(
        actionButton('primary', 'Apply', () => {
          if (!parts.reportValidity()) return;
          d.meter = meter.value as Meter;
          d.clickSound = sound.value as ClickSound;
          d.subdivision = parts.valueAsNumber;
          d.clickVolume = vol.valueAsNumber;
          d.accent = accent;
          apply();
          changed();
          modal.close();
        }),
      );
    });
    const unsub = store.subscribe((s) => {
      if (d.tempo !== s.tempo) {
        d.tempo = s.tempo;
        bpm.value = String(d.tempo);
        changed();
      }
      const running = s.metronomePlaying;
      if (play.ariaPressed !== String(running)) {
        play.ariaPressed = String(running);
        play.textContent = running ? 'Stop' : 'Start';
      }
      if (error.textContent !== s.audioError)
        error.textContent = s.micStatus === 'error' || s.micStatus === 'interrupted' ? '' : s.audioError;
    });
    const unpulse = audio.onPulseFrame((angle, playing, index, accent, fraction) => {
      dog.tail(angle, playing, index, 'bounce', fraction);
      dog.accent(accent);
      const target = index === null ? -1 : index % beats.childElementCount;
      if (beats.dataset.current !== String(target)) {
        beats.dataset.current = String(target);
        [...beats.children].forEach((b, i) => b.classList.toggle('active', i === target));
      }
    });
    dispose(() => {
      unsub();
      unpulse();
      audio.stopMetronome();
      dog.dispose();
    });
  }
  function tuner(d: Of<'tuner'>, { body, settings, changed, dispose }: View) {
    const note = el('strong', 'pitch'),
      info = el('div', 'reading'),
      needle = el('i'),
      track = el('div', 'tune-track');
    track.append(needle);
    const mic = actionButton('transport', 'Start mic', audio.toggleMic);
    body.append(note, track, info, mic);
    function apply() {
      store.dispatch({ type: 'settings', value: { a4: d.a4, transposition: d.transposition, showUno: true } });
      store.dispatch({ type: 'tuner-accuracy', value: d.accuracy });
    }
    apply();
    settings('Tuner settings', () => {
      const a4 = numberInput(400, 480, d.a4, 'any'),
        trans = select(TRANSPOSITIONS);
      trans.value = String(d.transposition);
      const accuracy = select(TUNER_ACCURACIES.map(({ value }) => ({ value, label: value })));
      accuracy.value = d.accuracy;
      const modal = dialog(
        'Tuner',
        labeled('A4 · Hz', a4),
        labeled('Transposition', trans),
        labeled('Accuracy', accuracy),
      );
      modal.append(
        actionButton('primary', 'Apply', () => {
          if (a4.reportValidity()) {
            d.accuracy = accuracy.value as TunerAccuracy;
            d.a4 = a4.valueAsNumber;
            d.transposition = Number(trans.value);
            apply();
            changed();
            modal.close();
          }
        }),
      );
    });
    const unsub = store.subscribe((s) => {
      const pitch = pitchReading(s),
        on = !['idle', 'error', 'interrupted'].includes(s.micStatus);
      mic.ariaPressed = String(on);
      mic.textContent = s.micStatus === 'requesting' ? 'Cancel' : on ? 'Stop mic' : 'Start mic';
      note.textContent = pitch ? noteName(pitch.writtenNote) : '—';
      needle.hidden = !pitch;
      const cents = Math.round(pitch?.cents ?? 0);
      const tolerance =
        TUNER_FEEDBACK.leaveCents * TUNER_ACCURACIES.find((a) => a.value === s.tunerAccuracy)!.scale;
      track.style.setProperty('--tolerance', tolerance + '%');
      needle.style.left = clamp(50 + cents, 1, 99) + '%';
      info.textContent = pitch
        ? (cents > 0 ? '+' : '') +
          cents +
          ' ¢ · ' +
          (Math.abs(pitch.cents) <= tolerance ? 'In tune' : cents < 0 ? 'Flat' : 'Sharp')
        : s.micStatus === 'idle'
          ? 'Mic off · A4 = ' + s.a4 + ' Hz'
          : s.micStatus === 'requesting'
            ? 'Allow microphone access'
            : on
              ? 'Listening…'
              : 'Mic off · ' + (s.audioError || 'Try again');
    });
    dispose(() => {
      unsub();
      audio.stopMic();
    });
  }
  function watchMic(set: (on: boolean) => void) {
    let last: boolean | undefined;
    store.subscribe((s) => {
      const active = !['idle', 'error', 'interrupted'].includes(s.micStatus);
      if (active !== last) set(active);
      last = active;
    });
  }
  return { tuner, metronome, watchMic, stopMic: audio.stopMic, stop: audio.stopAll };
}
