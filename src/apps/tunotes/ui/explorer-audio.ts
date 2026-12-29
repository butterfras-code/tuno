import { noteFrequency, writtenToConcert } from '../../../music/pitch.ts';
import { mixedOutput } from '../../../shared/audio/mix.ts';
import { createReferenceTone, type ReferenceTone } from '../../../shared/audio/tone.ts';
import { chromatic, type SpelledPitch } from '../domain/notation.ts';

/** A fresh attack damps its own string. The others can still ring. */
export function explorerAudio() {
  let audio: AudioContext | undefined;
  let disposed = false;
  const voices = new Map<string, ReferenceTone>();

  // Unlock in the physical gesture, before the input engine settles both hands.
  function enable() {
    if (disposed) return;
    try {
      audio ??= new AudioContext({ latencyHint: 'interactive' });
      if (audio.state !== 'running') void audio.resume().catch(() => {});
    } catch { /* The staff and four pitch labels work without Web Audio. */ }
  }

  function damp(key: string) {
    const voice = voices.get(key);
    if (!voice || !audio) return;
    voices.delete(key);
    const now = audio.currentTime;
    voice.gain.gain.cancelScheduledValues(now);
    voice.gain.gain.setTargetAtTime(0, now, .005);
    voice.oscillator.stop(now + .035);
  }

  function play(pitch: SpelledPitch, offset: number, string = '') {
    enable();
    if (!audio || audio.state !== 'running') return;
    damp(string);
    const hz = noteFrequency(writtenToConcert(chromatic(pitch), offset));
    const now = audio.currentTime;
    // A short bright attack. Upper harmonics fade before the fundamental.
    const body = audio.createBiquadFilter();
    body.type = 'lowpass';
    body.frequency.setValueAtTime(4400, now);
    body.frequency.exponentialRampToValueAtTime(Math.max(600, hz * 1.6), now + .22);
    body.connect(mixedOutput(audio));
    const tone = createReferenceTone(audio, hz, 'rich', body, { bloom: false });
    voices.set(string, tone);
    const volume = tone.gain.gain;
    volume.setTargetAtTime(.16, now, .0015);
    volume.setTargetAtTime(0, now + .008, .19);
    tone.oscillator.onended = () => {
      if (voices.get(string) === tone) voices.delete(string);
      tone.dispose();
      body.disconnect();
    };
    tone.oscillator.stop(now + 1.5);
  }

  function stop() {
    for (const key of voices.keys()) damp(key);
  }

  function dispose() {
    disposed = true;
    stop();
    void audio?.close().catch(() => {});
    audio = undefined;
  }

  return { enable, play, stop, dispose };
}
