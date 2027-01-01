import { scheduleClick } from './click.ts';
import { struckSamples } from '../shared/audio/struck.ts';
import { CLICK_SOUNDS } from '../music/click-sounds.ts';
import { createTimeline } from '../music/rhythm.ts';
import { METRONOME_LEAD, type BarEdge, type ClickSamples, type MetronomeSettings, type VisualPulse } from './metronome-renderer.ts';

export interface MetronomePort {
  onmessage: ((event: MessageEvent<VisualPulse[]>) => void) | null;
  postMessage(data: { type: 'stop' } | { type: 'position' } | { type: 'settings'; settings: MetronomeSettings }): void;
  close(): void;
}
export interface MetronomeNode {
  readonly port: MetronomePort;
  onprocessorerror: ((ev: ErrorEvent) => any) | null;
  connect(destination: AudioNode): AudioNode | void;
  disconnect(): void;
}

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

/** Main-thread Web Audio scheduler for opaque-origin frames, which cannot fetch the separate worklet file. */
function inlineMetronome(context: AudioContext): (settings: MetronomeSettings) => MetronomeNode {
  return (settings: MetronomeSettings) => {
    const output = context.createGain();
    const scheduled = new Set<ReturnType<typeof scheduleClick>>();
    const history: VisualPulse[] = [];
    let current = settings, active = true, beatIndex = -1, beatDuration = 0;
    let cursor = createTimeline(context.currentTime + METRONOME_LEAD);
    const pump = () => {
      if (!active) return;
      const now = context.currentTime;
      if (now > cursor.time + 1) cursor = createTimeline(now + METRONOME_LEAD);
      let guard = 0;
      while (cursor.time <= now + 0.18 && guard++ < 16) {
        const pulse = cursor.next(current);
        const accented = current.beats > 0 && pulse.part === 0 && !!current.beatAccents[pulse.beat];
        if (pulse.part === 0) { beatIndex++; beatDuration = 60 / current.tempo; }
        const barEdge: BarEdge | undefined = pulse.downbeat ? 'first'
          : pulse.part === 0 && pulse.beat + 1 === current.beats ? 'last' : undefined;
        history.push({ ...pulse, index: beatIndex, duration: beatDuration, accented, barEdge });
        if (history.length > 64) history.shift();
        const handle = scheduleClick(context, { ...pulse, downbeat: accented },
          { accent: accented, clickVolume: 100, clickSound: current.clickSound }, output);
        scheduled.add(handle);
        const onEnded = handle.source.onended;
        handle.source.onended = event => { scheduled.delete(handle); onEnded?.call(handle.source, event); };
      }
    };
    pump();
    const timer = window.setInterval(pump, 40);
    const port: MetronomePort = {
      onmessage: null,
      postMessage(data) {
        if (data.type === 'stop') {
          active = false;
          clearInterval(timer);
          for (const handle of scheduled) { try { handle.stop(); } catch { /* Already stopped. */ } }
          scheduled.clear();
          return;
        }
        if (data.type === 'settings') { current = data.settings; pump(); return; }
        pump();
        const snapshot = history.slice();
        queueMicrotask(() => { if (active) port.onmessage?.({ data: snapshot } as MessageEvent<VisualPulse[]>); });
      },
      close() { port.onmessage = null; },
    };
    return {
      port,
      onprocessorerror: null,
      connect: destination => output.connect(destination),
      disconnect: () => output.disconnect(),
    };
  };
}

export async function prepareMetronome(context: AudioContext): Promise<(settings: MetronomeSettings) => MetronomeNode> {
  if (typeof self !== 'undefined' && self.origin === 'null') return inlineMetronome(context);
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
