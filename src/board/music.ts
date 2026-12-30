import { createAudioController } from '../audio/controller.ts';
import {
  createPracticeStore,
  METERS,
  meterInfo,
  LIMITS,
  type Meter,
} from '../practice/state.ts';
import { CLICK_SOUNDS, type ClickSound } from '../music/click-sounds.ts';
import { beatDog } from '../official/ui/beat-dog.ts';
import { select, numberInput } from '../shared/ui/components.ts';
import { tempoDrag, tempoInput } from '../ui/tempo.ts';
import dragHint from '../assets/tempo-drag-hint.svg';
import { community } from '../shared/brand/names.ts';
import { getBuddy } from '../shared/theme/buddy.ts';
import { faces } from './faces.ts';
import { clamp, type Of } from './model.ts';
import { noisePanel } from './noise-view.ts';
import { tunerPanel } from './tuner.ts';
import { actionButton, btn, el, labeled, quick, row, sym, type View } from './ui.ts';

export function music() {
  const store = createPracticeStore(),
    audio = createAudioController(store);
  document.addEventListener('visibilitychange', () => audio.visibilityChanged(document.hidden));
  function metronome(d: Of<'metronome'>, view: View) {
    const { body, changed, controls, dispose } = view;
    const companion = () => (community ? 'Uno' : (d.buddy ?? getBuddy()));
    const dog = beatDog(companion);
    // The number and the strip beside it work as they do in UnoMet: tap to type, drag or scroll to change.
    const bpm = tempoInput(store, 'Beats per minute', dog.look, dispose);
    bpm.title = '';
    bpm.dataset.hint = 'Tap to type · drag to change';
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
    beats.role = 'group';
    beats.ariaLabel = 'Beats · press one to accent it';
    const error = el('small');
    error.role = 'status';
    // A number out of range becomes the nearest one in it, before the shared control reads it.
    const nearest = () => {
      if (Number.isFinite(bpm.valueAsNumber))
        bpm.value = String(clamp(Math.round(bpm.valueAsNumber), LIMITS.tempo.min, LIMITS.tempo.max));
    };
    bpm.addEventListener('change', nearest, true);
    bpm.addEventListener('keydown', (e) => e.key === 'Enter' && nearest(), true);
    // This Escape is for the number, not an enlarged widget.
    bpm.addEventListener('keydown', (e) => e.key === 'Escape' && e.stopPropagation());
    const nudge = (by: number) => {
      const b = btn((by < 0 ? '−' : '+') + Math.abs(by), () =>
        store.dispatch({
          type: 'tempo',
          value: clamp(store.get().tempo + by, LIMITS.tempo.min, LIMITS.tempo.max),
        }),
      );
      b.dataset.by = String(by);
      b.ariaLabel = Math.abs(by) + ' BPM ' + (by < 0 ? 'slower' : 'faster');
      return b;
    };
    const nudges = [-5, -1, 1, 5].map(nudge);
    // Another place to drag, for a finger that would cover the number. The keyboard has the number itself.
    const grip = el('div', 'tempo-grip'),
      cue = el('img');
    Object.assign(cue, { src: dragHint, alt: '', draggable: false });
    grip.ariaHidden = 'true';
    grip.dataset.hint = 'Drag to change tempo';
    grip.append(cue, el('span', '', 'Adjust'));
    tempoDrag(grip, store, dog.look, undefined, dispose);
    readout.append(bpm, el('small', '', 'BPM'));
    const tempo = row(nudges[0]!, nudges[1]!, readout, grip, nudges[2]!, nudges[3]!);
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
      store.get().beatAccents.forEach((on, i) => {
        if (on !== (i ? !!d.accents?.includes(i) : d.accent)) store.dispatch({ type: 'beat-accent', value: i });
      });
      const count = meterInfo(store.get()).beats;
      beats.replaceChildren(
        ...Array.from({ length: count || 1 }, (_, i) => {
          const beat = el('button', 'beat', count ? String(i + 1) : '');
          beat.type = 'button';
          beat.ariaLabel = count ? 'Accent beat ' + (i + 1) : 'One steady pulse';
          beat.disabled = !count;
          beat.onclick = () => accent(i);
          return beat;
        }),
      );
      delete beats.dataset.current;
      showAccents();
    }
    function showAccents() {
      if (d.meter === 'free') return;
      [...beats.children].forEach((b, i) => (b.ariaPressed = String(store.get().beatAccents[i])));
    }
    function accent(beat: number) {
      store.dispatch({ type: 'beat-accent', value: beat });
      const [first, ...rest] = store.get().beatAccents;
      d.accent = first!;
      // Written only for beats after the first, so that other boards still open in earlier versions.
      const accents = rest.flatMap((on, i) => (on ? [i + 1] : []));
      if (accents.length) d.accents = accents;
      else delete d.accents;
      showAccents();
      changed();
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
    faces(view, 'metronome', companion, (id) => {
      if (id !== 'off') d.buddy = id;
      dog.recast();
      changed();
    });
    let visible = true;
    const observer = new IntersectionObserver((entries) => {
      visible = entries[0]?.isIntersecting ?? false;
    });
    observer.observe(body);
    const unsub = store.subscribe((s) => {
      if (d.tempo !== s.tempo) {
        d.tempo = s.tempo;
        changed();
      }
      for (const b of nudges)
        b.ariaDisabled = String(s.tempo === (Number(b.dataset.by) < 0 ? LIMITS.tempo.min : LIMITS.tempo.max));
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
  const tuner = (d: Of<'tuner'>, view: View) => tunerPanel(store, audio, d, view);
  const noise = (d: Of<'noise'>, view: View) => noisePanel(store, audio, d, view);
  function watchMic(set: (on: boolean) => void) {
    let last: boolean | undefined;
    store.subscribe((s) => {
      const active = !['idle', 'error', 'interrupted'].includes(s.micStatus);
      if (active !== last) set(active);
      last = active;
    });
  }
  function watchSound(set: (on: boolean) => void) {
    let last = false;
    store.subscribe((s) => {
      const on = s.metronomePlaying || s.tonePlaying;
      if (on !== last) set((last = on));
    });
  }
  return { tuner, noise, metronome, watchMic, watchSound, stopMetronome: audio.stopMetronome, stopMic: audio.stopMic, stop: audio.stopAll };
}
