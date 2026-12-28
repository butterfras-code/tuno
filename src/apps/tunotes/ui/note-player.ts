import { noteFrequency, writtenToConcert } from '../../../music/pitch.ts';
import { mixedOutput } from '../../../shared/audio/mix.ts';
import type { ToneSound } from '../../../music/tone-sounds.ts';
import { createReferenceTone, type ReferenceTone } from '../../../shared/audio/tone.ts';
import { chromatic, type SpelledPitch } from '../domain/notation.ts';

/** One voice per activity. Replacing it never stops the other audio tools. */
export function notePlayer() {
  let audio: AudioContext | undefined, voice: ReferenceTone | undefined;
  function enable() {
    try {
      audio ??= new AudioContext();
      if (audio.state !== 'running') void audio.resume().catch(() => {});
    } catch { /* Text feedback still works without Web Audio. */ }
  }
  function stop() {
    if (!voice || !audio) return;
    const now = audio.currentTime;
    voice.gain.gain.cancelScheduledValues(now);
    voice.gain.gain.setTargetAtTime(0, now, .006);
    voice.oscillator.stop(now + .04);
    voice = undefined;
  }
  function play(pitch: SpelledPitch, offset: number, sustain = .5, sound: ToneSound = 'sweet') {
    enable();
    if (!audio) return;
    stop();
    const now = audio.currentTime;
    const tone = createReferenceTone(audio, noteFrequency(writtenToConcert(chromatic(pitch), offset)), sound, mixedOutput(audio));
    voice = tone;
    const volume = tone.gain.gain;
    volume.setTargetAtTime(.2, now, .005);
    volume.setTargetAtTime(0, now + sustain, sustain / 10);
    tone.oscillator.onended = () => { tone.dispose(); if (voice === tone) voice = undefined; };
    tone.oscillator.stop(now + sustain * 1.7);
    return tone.oscillator;
  }
  function dispose() {
    void audio?.close();
    audio = voice = undefined;
  }
  return { enable, play, stop, dispose };
}
