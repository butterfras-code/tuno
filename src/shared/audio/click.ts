import { beepHold } from '../../music/beep.ts';
import { mixedOutput } from './mix.ts';
import { CLICK_PEAKS, struckBuffer } from './struck.ts';
import type { ClickRole } from './struck.ts';
import type { Pulse } from '../../music/rhythm.ts';
import type { ClickSound } from '../../music/click-sounds.ts';
export type ClickSettings = Readonly<{ accent: boolean; clickVolume: number; clickSound: ClickSound; passageNote?: boolean }>;

/** Short synthesized sounds keep both distributions independent of sound files. */
export function scheduleClick(context: BaseAudioContext, pulse: Pulse, settings: ClickSettings, destination: AudioNode = mixedOutput(context)) {
  const gain = context.createGain();
  const role: ClickRole = pulse.downbeat && settings.accent ? 'accent' : pulse.part === 0 ? 'beat' : 'part';
  // The slider scales every sound equally, including Beep.
  const volume = settings.clickVolume / 100;
  let source: AudioScheduledSourceNode, start = pulse.time, end: number | undefined;
  if (settings.clickSound === 'beep') {
    const oscillator = context.createOscillator();
    const hold = beepHold(role === 'accent', pulse.part, settings.clickVolume);
    const attack = pulse.time + 0.001, level = volume * CLICK_PEAKS[role];
    end = pulse.time + hold + 0.016;
    oscillator.type = 'square';
    oscillator.frequency.value = (role === 'accent' ? 2880 : 2160) * (pulse.part > 0 ? 2 : 1);
    gain.gain.setValueAtTime(0, pulse.time);
    gain.gain.linearRampToValueAtTime(level, attack);
    if (level > 0) {
      gain.gain.setValueAtTime(level, attack + hold);
      gain.gain.exponentialRampToValueAtTime(level * 0.00001, end - 0.005);
    }
    gain.gain.setValueAtTime(0, end);
    source = oscillator;
  } else {
    const player = context.createBufferSource();
    player.buffer = struckBuffer(context, settings.clickSound, role);
    gain.gain.value = volume * (settings.passageNote ? 0.5 / CLICK_PEAKS[role] : 1);
    // Starting between two samples would blur the sharp attack.
    start = Math.round(pulse.time * context.sampleRate) / context.sampleRate;
    source = player;
  }
  source.connect(gain);
  gain.connect(destination);
  const cleanup = () => { source.disconnect(); gain.disconnect(); };
  source.onended = cleanup;
  source.start(start);
  if (end !== undefined) source.stop(end);
  return { source, stop() {
    source.onended = null;
    source.stop();
    cleanup();
  } };
}
