import { activityClickSettings } from '../click-preferences.ts';
import { chirp } from './signal.ts';
import type { Detection, Observed } from './signal.ts';

export interface Meter { time: number; peak: number; floor: number }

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

  async open(settings: Detection & { processing: boolean }, callbacks: {
    ready?: (info: AudioInfo, inputChanged: boolean) => void;
    meter: (m: Meter, now: number) => void; attack: (a: Observed, samples: Float32Array) => void;
    /** A stretch asked for with `listenAfter`. */
    after?: (sound: Float32Array) => void;
    fail: (message: string) => void;
  }, workletUrl: string) {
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
    await context.audioWorklet.addModule(workletUrl);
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
      if (data.attack) callbacks.attack(data.attack, data.samples);
      else if (data.after) callbacks.after?.(data.after);
      else { guard(); callbacks.meter(data, context.currentTime); }
    };
    context.createMediaStreamSource(stream).connect(node).connect(context.destination);
    if (callbacks.ready) {
      // Compare in memory only. Never serialize labels, IDs or arbitrary track fields.
      const inputChanged = lastInput !== undefined && lastInput !== track.getSettings().deviceId;
      lastInput = track.getSettings().deviceId;
      callbacks.ready(diagnostics(context, track), inputChanged);
    }
  }

  get rate() { return this.context!.sampleRate; }

  get time() { return this.context!.currentTime; }

  info() { return diagnostics(this.context!, this.stream!.getAudioTracks()[0]!); }

  /** Ask for the sound that follows each of these times. */
  listenAfter(times: number[], seconds: number) {
    const { rate } = this;
    this.node!.port.postMessage({ from: times.map(t => Math.round(t * rate)), length: Math.round(seconds * rate) });
  }

  play(clicks: number[]) {
    const context = this.context!;
    const samples = chirp(context.sampleRate);
    // Scale playback only. Detection uses the original matched-filter template.
    const peak = samples.reduce((max, sample) => Math.max(max, Math.abs(sample)), 0);
    const gain = peak ? 0.999 * activityClickSettings().clickVolume / 100 / peak : 0;
    for (let i = 0; i < samples.length; i++) samples[i] = samples[i]! * gain;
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
