import { Detector } from './signal.ts';
import type { Detection } from './signal.ts';

declare const sampleRate: number, currentFrame: number;
declare class AudioWorkletProcessor { readonly port: MessagePort }
declare function registerProcessor(name: string, processor: typeof Monitor): void;

class Monitor extends AudioWorkletProcessor {
  private detector: Detector;
  private next = 0;
  private takes: { from: number; sound: Float32Array }[] = [];
  constructor(options: { processorOptions: Detection }) {
    super();
    this.detector = new Detector(sampleRate, options.processorOptions);
    this.port.onmessage = ({ data }) => { this.takes = data.from.map((from: number) => ({ from, sound: new Float32Array(data.length) })); };
  }
  private emit = (attack: unknown, samples: Float32Array) => this.port.postMessage({ attack, samples }, [samples.buffer]);
  /** Keeps what follows each asked moment, in memory, until it is whole. */
  private keep(samples: Float32Array) {
    this.takes = this.takes.filter(({ from, sound }) => {
      const at = currentFrame - from;
      for (let i = Math.max(0, -at); i < samples.length && at + i < sound.length; i++) sound[at + i] = samples[i]!;
      if (at + samples.length < sound.length) return true;
      this.port.postMessage({ after: sound }, [sound.buffer]);
      return false;
    });
  }
  process(inputs: Float32Array[][]) {
    const samples = inputs[0]?.[0];
    if (!samples) return true;
    this.keep(samples);
    this.detector.push(samples, currentFrame, this.emit);
    if (currentFrame >= this.next) {
      this.port.postMessage({ time: currentFrame / sampleRate, peak: this.detector.peak, floor: this.detector.floor });
      this.detector.peak = 0;
      this.next = currentFrame + sampleRate / 30;
    }
    return true; // Output remains zero. Never monitor mic audio through speakers.
  }
}
registerProcessor('mic-lab', Monitor);
