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
import { actionButton, btn, el, labeled, quick, row, sym, toggle, type View } from './ui.ts';

export function music() {
  const store = createPracticeStore(),
    audio = createAudioController(store);
  document.addEventListener('visibilitychange', () => audio.visibilityChanged(document.hidden));
  function metronome(d: Of<'metronome'>, { body, changed, controls, dispose }: View) {
    const dog = beatDog();
    const bpm = numberInput(LIMITS.tempo.min, LIMITS.tempo.max, d.tempo);
    bpm.dataset.hint = bpm.ariaLabel = 'Beats per minute';
    const tapBeat = () => {
      audio.tapTempo();
      dog.nod();
    };
    const tap = btn('Tap tempo', tapBeat);
    const friend = el('button', 'tap-friend');
    friend.dataset.hint = friend.ariaLabel = 'Tap the beat to set tempo';
    friend.append(dog.node);
    friend.onclick = tapBeat;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const play = actionButton('transport', 'Start', audio.toggleMetronome);
    const beats = el('div', 'beats'),
      readout = el('div', 'bpm');
    const error = el('small');
    error.role = 'status';
    const set = (v: number) => {
      store.dispatch({ type: 'tempo', value: clamp(v, LIMITS.tempo.min, LIMITS.tempo.max) });
      bpm.value = String(store.get().tempo);
    };
    bpm.onfocus = () => bpm.select();
    bpm.onchange = () => {
      if (Number.isFinite(bpm.valueAsNumber)) set(Math.round(bpm.valueAsNumber));
      bpm.value = String(d.tempo);
    };
    bpm.onkeydown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        bpm.value = String(d.tempo);
        bpm.blur();
      }
      if (e.key === 'Enter') bpm.blur();
    };
    const less = btn('−', () => set(d.tempo - 1)),
      more = btn('+', () => set(d.tempo + 1));
    less.dataset.hint = less.ariaLabel = 'Slower';
    more.dataset.hint = more.ariaLabel = 'Faster';
    readout.append(bpm, el('small', '', 'BPM'));
    const tempo = row(less, readout, more);
    tempo.classList.add('tempo');
    const face = el('div', 'met-face');
    face.append(friend, tempo);
    body.append(face, beats, error, row(play, tap));
    function apply() {
      store.dispatch({ type: 'tempo', value: d.tempo });
      store.dispatch({ type: 'meter', value: d.meter });
      store.dispatch({ type: 'subdivision', value: d.subdivision });
      store.dispatch({ type: 'click-sound', value: d.clickSound });
      store.dispatch({ type: 'click-volume', value: d.clickVolume });
      store.dispatch({ type: 'accent', value: d.accent });
      const count = meterInfo(store.get()).beats;
      beats.replaceChildren(
        ...Array.from({ length: count || 1 }, (_, i) => el('i', '', count ? String(i + 1) : '')),
      );
      delete beats.dataset.current;
    }
    apply();
    const meter = quick('Meter', select(METERS));
    const parts = quick(
      'Clicks per beat',
      select(Array.from({ length: 7 }, (_, i) => ({ value: i + 1, label: '×' + (i + 1) }))),
    );
    meter.value = d.meter;
    parts.value = String(d.subdivision);
    meter.onchange = () => {
      d.meter = meter.value as Meter;
      apply();
      changed();
    };
    parts.onchange = () => {
      d.subdivision = Number(parts.value);
      store.dispatch({ type: 'subdivision', value: d.subdivision });
      changed();
    };
    const sound = select(CLICK_SOUNDS);
    sound.value = d.clickSound;
    sound.onchange = () => {
      d.clickSound = sound.value as ClickSound;
      store.dispatch({ type: 'click-sound', value: d.clickSound });
      changed();
    };
    const vol = numberInput(0, 100, d.clickVolume);
    vol.type = 'range';
    vol.oninput = () => {
      d.clickVolume = vol.valueAsNumber;
      store.dispatch({ type: 'click-volume', value: d.clickVolume });
      changed();
    };
    const mix = row(
      labeled('Sound', sound),
      labeled('Volume', vol),
      toggle('Accent first beat', d.accent, (v) => {
        d.accent = v;
        store.dispatch({ type: 'accent', value: v });
        changed();
      }),
    );
    mix.classList.add('mix');
    mix.hidden = true;
    face.after(mix);
    const audioTools = sym('Click sound and volume', 'sound', () => {
      mix.hidden = !mix.hidden;
      audioTools.ariaExpanded = String(!mix.hidden);
      face.hidden = beats.hidden = !mix.hidden;
    });
    audioTools.ariaExpanded = 'false';
    controls.append(meter, parts, audioTools);
    let visible = true;
    const observer = new IntersectionObserver((entries) => {
      visible = entries[0]?.isIntersecting ?? false;
    });
    observer.observe(body);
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
      if (playing && (!visible || face.hidden)) return;
      dog.tail(angle, playing, index, reduced.matches ? 'edges' : 'bounce', fraction);
      dog.accent(reduced.matches ? 0 : accent);
      const target = index === null ? -1 : index % beats.childElementCount;
      if (beats.dataset.current !== String(target)) {
        beats.dataset.current = String(target);
        [...beats.children].forEach((b, i) => b.classList.toggle('active', i === target));
      }
    });
    dispose(() => {
      unsub();
      observer.disconnect();
      unpulse();
      audio.stopMetronome();
      dog.dispose();
    });
  }
  function tuner(d: Of<'tuner'>, { body, controls, changed, dispose }: View) {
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
    const a4 = quick('A4 · Hz', numberInput(400, 480, d.a4, 'any'), 'Reference pitch · A4 in Hz');
    const keyNames: Record<number, string> = { 0: 'C', 2: 'B♭', 9: 'E♭', 7: 'F' };
    const trans = quick(
      'Transposition',
      select(TRANSPOSITIONS.map(({ value }) => ({ value, label: keyNames[value]! }))),
    );
    trans.value = String(d.transposition);
    const accuracy = quick('Accuracy', select(TUNER_ACCURACIES));
    accuracy.value = d.accuracy;
    const reference = el('label', 'reference', 'A4');
    reference.append(a4);
    function describe() {
      trans.dataset.hint = 'Transposition · ' + TRANSPOSITIONS.find((t) => t.value === d.transposition)!.label;
      accuracy.dataset.hint = 'Accuracy · ' + d.accuracy;
    }
    describe();
    function update() {
      if (!a4.reportValidity()) a4.value = String(d.a4);
      d.accuracy = accuracy.value as TunerAccuracy;
      d.a4 = a4.valueAsNumber;
      d.transposition = Number(trans.value);
      describe();
      apply();
      changed();
    }
    a4.onchange = trans.onchange = accuracy.onchange = update;
    controls.append(reference, trans, accuracy);
    const unsub = store.subscribe((s) => {
      const pitch = pitchReading(s),
        on = !['idle', 'error', 'interrupted'].includes(s.micStatus);
      if (mic.ariaPressed !== String(on)) mic.ariaPressed = String(on);
      const label = s.micStatus === 'requesting' ? 'Cancel' : on ? 'Stop mic' : 'Start mic';
      if (mic.textContent !== label) mic.textContent = label;
      const name = pitch ? noteName(pitch.writtenNote) : on ? '♪' : '—';
      if (note.textContent !== name) note.textContent = name;
      if (needle.hidden === !!pitch) needle.hidden = !pitch;
      const cents = Math.round(pitch?.cents ?? 0);
      const tolerance =
        TUNER_FEEDBACK.leaveCents * TUNER_ACCURACIES.find((a) => a.value === s.tunerAccuracy)!.scale;
      track.style.setProperty('--tolerance', tolerance + '%');
      needle.style.left = clamp(50 + cents, 1, 99) + '%';
      const tuned = !!pitch && Math.abs(pitch.cents) <= tolerance;
      note.classList.toggle('tuned', tuned);
      const message = pitch
        ? (cents > 0 ? '+' : '') + cents + ' ¢ · ' + (tuned ? 'In tune' : cents < 0 ? 'Flat' : 'Sharp')
        : s.micStatus === 'idle'
          ? 'Mic off · A4 = ' + s.a4 + ' Hz'
          : s.micStatus === 'requesting'
            ? 'Allow microphone access'
            : on
              ? 'Listening · Play a note'
              : 'Mic off · ' + (s.audioError || 'Try again');
      if (info.textContent !== message) info.textContent = message;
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
