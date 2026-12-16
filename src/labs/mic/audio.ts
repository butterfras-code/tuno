import { chirp } from './signal.ts';
import type { Detection, Observed } from './signal.ts';
import { exercise } from './analysis.ts';
import { scheduleClick } from '../../shared/audio/click.ts';
import type { Expected, Figure } from './analysis.ts';

export type Mode = 'Calibration' | 'Performance' | 'Silence';
export interface Settings extends Detection {
  figures?: Figure[];
  bpm: number; measures: number; sound: string; visual: boolean;
  processing: boolean; output: string; manualMs: number; windowMs: number;
}
export interface Meter { time: number; peak: number; floor: number }

export function schedule(mode: Mode, s: Settings, now: number) {
  const plan = exercise(s.bpm, s.measures, s.figures);
  const first = now + 1.3;
  if (mode === 'Calibration') {
    const clicks = Array.from({ length: 8 }, (_, i) => first + i * .8);
    return { first, start: first, end: clicks.at(-1)! + .65, clicks, expected: [] as Expected[] };
  }
  const start = first + plan.countIn;
  const clicks = plan.pulses.filter(p => s.sound === 'Continuous' || (p.countIn && s.sound === 'Count-in only'))
    .map(p => start + p.time);
  const expected: Expected[] = plan.notes.map(n => ({ time: start + n.start, duration: n.end - n.start }));
  return { first, start, end: start + plan.duration, clicks, expected };
}
export type Schedule = ReturnType<typeof schedule>;

// Listen uses the same written passage, without requesting microphone access.
export function listen(context: BaseAudioContext, s: Settings) {
  const plan = exercise(s.bpm, s.measures, s.figures);
  const first = context.currentTime + .12;
  const start = first + plan.countIn;
  for (const pulse of plan.pulses) {
    if (pulse.countIn) scheduleClick(context, { ...pulse, time: start + pulse.time, part: 0 },
      { accent: true, clickSound: 'wood', clickVolume: 70 });
  }
  for (const event of plan.notes) {
    scheduleClick(context, { time: start + event.start, downbeat: false, beat: 0, part: 0 },
      { accent: false, clickSound: 'drum', clickVolume: 90 });
  }
  return { first, end: start + plan.duration };
}

function diagnostics(context: AudioContext, track: MediaStreamTrack) {
  const t = track.getSettings();
  const stamp = context.getOutputTimestamp?.();
  return {
    sampleRate: context.sampleRate, baseLatency: context.baseLatency ?? null,
    outputLatency: context.outputLatency ?? null,
    outputTimestamp: stamp ? { contextTime: stamp.contextTime, performanceTime: stamp.performanceTime } : null,
    track: { sampleRate: t.sampleRate ?? null, sampleSize: t.sampleSize ?? null,
      channelCount: t.channelCount ?? null, echoCancellation: t.echoCancellation ?? null,
      noiseSuppression: t.noiseSuppression ?? null, autoGainControl: t.autoGainControl ?? null,
      latency: (t as MediaTrackSettings & { latency?: number }).latency ?? null },
  };
}
export type AudioInfo = ReturnType<typeof diagnostics>;

export class Capture {
  private context?: AudioContext;
  private stream?: MediaStream;
  private node?: AudioWorkletNode;
  private watchdog?: number;
  private stopped = false;

  stop() {
    this.stopped = true;
    clearTimeout(this.watchdog);
    this.node?.port.close();
    this.node?.disconnect();
    this.stream?.getTracks().forEach(t => t.stop());
    if (this.context) void this.context.close();
    this.context = undefined;
  }

  async open(settings: Settings, callbacks: {
    ready: (info: AudioInfo, inputChanged: boolean) => void;
    meter: (m: Meter, now: number) => void; attack: (a: Observed) => void;
    fail: (message: string) => void;
  }) {
    if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext)
      throw Error('Use HTTPS or localhost in a browser with microphone and Web Audio support.');
    const context = this.context = new AudioContext({ latencyHint: 'interactive' });
    if (!context.audioWorklet) throw Error('AudioWorklet unavailable. Try a recent Chromium or Firefox browser.');
    await context.resume();
    if (this.stopped) return;
    const enabled = settings.processing;
    const stream = await navigator.mediaDevices.getUserMedia({ video: false, audio: {
      echoCancellation: enabled, noiseSuppression: enabled, autoGainControl: enabled, channelCount: 1,
    } });
    if (this.stopped) { stream.getTracks().forEach(t => t.stop()); return; }
    this.stream = stream;
    const track = stream.getAudioTracks()[0]!;
    const interrupt = () => { if (!this.stopped) callbacks.fail('Audio interrupted. Check the device and try again.'); };
    track.onended = interrupt;
    context.onstatechange = () => { if (context.state !== 'running') interrupt(); };
    await context.audioWorklet.addModule('/labs/mic/worklet.js');
    if (this.stopped) return;
    const node = this.node = new AudioWorkletNode(context, 'mic-lab', {
      processorOptions: { sensitivity: settings.sensitivity, intervalMs: settings.intervalMs },
      channelCount: 1, channelCountMode: 'explicit', outputChannelCount: [1],
    });
    node.onprocessorerror = () => { if (!this.stopped) callbacks.fail('Microphone processor failed. Restart the test.'); };
    const guard = () => {
      clearTimeout(this.watchdog);
      this.watchdog = window.setTimeout(() => callbacks.fail('No audio frames received. Check microphone input.'), 3000);
    };
    guard();
    node.port.onmessage = ({ data }) => {
      if (this.stopped) return;
      if (data.attack) callbacks.attack(data.attack);
      else { guard(); callbacks.meter(data, context.currentTime); }
    };
    context.createMediaStreamSource(stream).connect(node).connect(context.destination);
    // Compare in memory only. Never serialize labels, IDs or arbitrary track fields.
    const inputChanged = lastInput !== undefined && lastInput !== track.getSettings().deviceId;
    lastInput = track.getSettings().deviceId;
    callbacks.ready(diagnostics(context, track), inputChanged);
  }

  info() { return diagnostics(this.context!, this.stream!.getAudioTracks()[0]!); }

  play(clicks: number[]) {
    const context = this.context!;
    const samples = chirp(context.sampleRate);
    const buffer = context.createBuffer(1, samples.length, context.sampleRate);
    buffer.getChannelData(0).set(samples);
    for (const time of clicks) {
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      source.start(time);
    }
  }
}
let lastInput: string | undefined;
