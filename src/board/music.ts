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
import { community } from '../shared/brand/names.ts';
import { getBuddy } from '../shared/theme/buddy.ts';
import { faces } from './faces.ts';
import { clamp, type Of } from './model.ts';
import { tunerPanel } from './tuner.ts';
import { actionButton, btn, el, labeled, quick, row, sym, toggle, type View } from './ui.ts';

export function music() {
  const store = createPracticeStore(),
    audio = createAudioController(store);
  document.addEventListener('visibilitychange', () => audio.visibilityChanged(document.hidden));
  function metronome(d: Of<'metronome'>, view: View) {
    const { body, changed, controls, dispose } = view;
    const companion = () => (community ? 'Uno' : (d.buddy ?? getBuddy()));
    const dog = beatDog(companion);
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
  const tuner = (d: Of<'tuner'>, view: View) => tunerPanel(store, audio, d, view);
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
  return { tuner, metronome, watchMic, watchSound, stopMetronome: audio.stopMetronome, stopMic: audio.stopMic, stop: audio.stopAll };
}
