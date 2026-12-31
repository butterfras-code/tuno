import { scheduleClick } from './click.ts';
import { struckSamples } from '../shared/audio/struck.ts';
import { CLICK_SOUNDS } from '../music/click-sounds.ts';
import type { ClickSamples, MetronomeSettings } from './metronome-renderer.ts';

const roles = ['accent', 'beat', 'part'] as const;

/** One full-volume copy of each sound and role, with the timbre and envelope every activity plays. */
async function renderSamples(rate: number): Promise<ClickSamples> {
  const beep = roles.map(async role => {
    const ac = new OfflineAudioContext(1, Math.ceil(rate * 0.09), rate);
    scheduleClick(ac, { time: 0, downbeat: role === 'accent', part: role === 'part' ? 1 : 0, beat: 0 },
      { accent: true, clickVolume: 100, clickSound: 'beep' }, ac.destination);
    return (await ac.startRendering()).getChannelData(0);
  });
  const entries = await Promise.all(CLICK_SOUNDS.map(async ({ value: sound }) => {
    const samples = sound === 'beep' ? await Promise.all(beep) : roles.map(role => struckSamples(sound, role, rate));
    return [sound, Object.fromEntries(roles.map((role, index) => [role, samples[index]]))] as const;
  }));
  return Object.fromEntries(entries) as ClickSamples;
}

export async function prepareMetronome(context: AudioContext) {
  if (!context.audioWorklet || typeof AudioWorkletNode === 'undefined') {
    throw Error('This browser cannot run the metronome audio engine. Please use a current browser.');
  }
  const [, samples] = await Promise.all([
    context.audioWorklet.addModule('/tune/metronome-worklet.js'), renderSamples(context.sampleRate),
  ]);
  return (settings: MetronomeSettings) => new AudioWorkletNode(context, 'tuno-metronome', {
    numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1], processorOptions: { samples, settings },
  });
}
