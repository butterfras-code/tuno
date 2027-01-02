import { Detector } from './signal.ts';
import type { Detection } from './signal.ts';

declare const sampleRate: number, currentFrame: number;
declare class AudioWorkletProcessor { readonly port: MessagePort }
declare function registerProcessor(name: string, processor: typeof Monitor): void;

class Monitor extends AudioWorkletProcessor {
  private detector: Detector;
  private next = 0;
  constructor(options: { processorOptions: Detection }) {
    super();
    this.detector = new Detector(sampleRate, options.processorOptions);
  }
  private emit = (attack: unknown, samples: Float32Array) => this.port.postMessage({ attack, samples }, [samples.buffer]);
  process(inputs: Float32Array[][]) {
    const samples = inputs[0]?.[0];
    if (!samples) return true;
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
