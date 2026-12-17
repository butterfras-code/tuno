import { beepHold } from '../../music/beep.ts';
import { mixedOutput } from './mix.ts';
import type { Pulse } from '../../music/rhythm.ts';
import type { ClickSound } from '../../music/click-sounds.ts';
export type ClickSettings = Readonly<{ accent: boolean; clickVolume: number; clickSound: ClickSound; passageNote?: boolean }>;

/** Short synthesized sounds keep both distributions independent of sound files. */
export function scheduleClick(context: BaseAudioContext, pulse: Pulse, settings: ClickSettings, destination: AudioNode = mixedOutput(context)) {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const accented = pulse.downbeat && settings.accent;
  const beep = settings.clickSound === 'beep';
  const drum = settings.clickSound === 'drum';
  const subdivisionPitch = pulse.part > 0 ? 2 : 1;
  const hold = settings.passageNote ? 0 : beep ? beepHold(accented, pulse.part, settings.clickVolume)
    : accented ? 0.024 : pulse.part === 0 ? 0.016 : 0.009;
  const duration = beep ? hold + 0.016 : drum ? 0.06 : 0.04;
  oscillator.type = beep ? 'square' : drum || settings.clickSound === 'wood' ? 'triangle' : 'sine';
  if (drum) {
    // A fast pitch drop gives a tight tom attack; triangle overtones add definition.
    oscillator.frequency.setValueAtTime((accented ? 720 : 480) * subdivisionPitch, pulse.time);
    oscillator.frequency.exponentialRampToValueAtTime((accented ? 240 : 160) * subdivisionPitch, pulse.time + 0.025);
  } else {
    oscillator.frequency.value = (beep ? (accented ? 2880 : 2160) : accented ? 1500 : 1000) * subdivisionPitch;
  }
  // Normalize the original 0.78 / 0.675 / 0.4 balance to a full-scale accent.
  // The slider scales every sound equally, including Beep.
  const peak = accented ? 1 : pulse.part === 0 ? 0.675 / 0.78 : 0.4 / 0.78;
  const attack = pulse.time + (beep ? 0.001 : 0.002);
  const volume = settings.clickVolume / 100;
  const level = volume * (settings.passageNote ? 0.5 : peak);
  gain.gain.setValueAtTime(0, pulse.time);
  gain.gain.linearRampToValueAtTime(level, attack);
  if (level > 0) {
    if (hold) gain.gain.setValueAtTime(level, attack + hold);
    gain.gain.exponentialRampToValueAtTime(settings.passageNote ? 0.00001 : level * 0.00001, pulse.time + duration - 0.005);
  }
  gain.gain.setValueAtTime(0, pulse.time + duration);
  oscillator.connect(gain);
  gain.connect(destination);
  const cleanup = () => { oscillator.disconnect(); gain.disconnect(); };
  oscillator.onended = cleanup;
  oscillator.start(pulse.time);
  oscillator.stop(pulse.time + duration);
  return { oscillator, stop() {
    oscillator.onended = null;
    oscillator.stop();
    cleanup();
  } };
}
