import { beepHold } from '../music/beep.ts';
import { createTimeline } from '../music/rhythm.ts';
import type { Pulse, Rhythm } from '../music/rhythm.ts';
import type { ClickSound } from '../music/click-sounds.ts';

export type MetronomeSettings = Rhythm & Readonly<{ clickSound: ClickSound; clickVolume: number; beatAccents: readonly boolean[] }>;
export type ClickSamples = Record<ClickSound, Readonly<{ accent: Float32Array; beat: Float32Array; part: Float32Array }>>;
/** The scheduled bar boundary, independent of any accents the player edits. */
export type BarEdge = 'first' | 'last';
export type VisualPulse = Pulse & Readonly<{ duration: number; index: number; accented: boolean; barEdge?: BarEdge }>;

/** Seconds of quiet before the first click, so the audio clock can settle. */
export const METRONOME_LEAD = 0.05;

/** Seconds late a click may play after an audio skip. Must stay below the shortest
 * subdivision (about 36 ms at 240 BPM in sevens), so a skip can never hold two clicks. */
export const LATE_CLICK_LIMIT = 0.02;

/** The audio thread owns time. UI messages only change future settings or read a bounded history. */
export class MetronomeRenderer {
  private timeline: ReturnType<typeof createTimeline>;
  private voices: { data: Float32Array; offset: number; release: number }[] = [];
  private history: VisualPulse[] = [];
  private beatIndex = -1;
  private beatDuration = 0;
  private rate: number;
  private samples: ClickSamples;
  settings: MetronomeSettings;

  constructor(rate: number, start: number, samples: ClickSamples, settings: MetronomeSettings) {
    this.rate = rate;
    this.samples = samples;
    this.settings = settings;
    this.timeline = createTimeline(start);
  }

  render(output: Float32Array, start: number) {
    if (this.history.length === 0) {
      // On a busy computer the clock can jump as playback starts. Until the
      // first click there is no beat to protect, so start again from here.
      const grace = Math.min(128 / this.rate, 0.004);
      if (start > this.timeline.time + grace) this.timeline = createTimeline(start + METRONOME_LEAD);
    } else if (start > this.timeline.time + LATE_CLICK_LIMIT) {
      // A busy computer can also skip audio during playback. After a short skip
      // the late click plays on the first available sample and later beats keep
      // their times. A longer skip stops, so missed clicks never bunch up.
      throw Error('Metronome audio timeline was interrupted.');
    }
    for (let frame = 0; frame < output.length; frame++) {
      const now = start + frame / this.rate;
      if (this.timeline.time <= now + 0.5 / this.rate) {
        const pulse = this.timeline.next(this.settings);
        const accented = this.settings.beats > 0 && pulse.part === 0 && !!this.settings.beatAccents[pulse.beat];
        const bank = this.samples[this.settings.clickSound];
        const data = accented ? bank.accent : pulse.part === 0 ? bank.beat : bank.part;
        // The Beep bank holds the longest pulse. Shorten its sustain at lower
        // settings and leave a gap before the next subdivision, even at 240 BPM
        // and after a late start.
        const release = this.settings.clickSound === 'beep'
          ? Math.round(this.rate * Math.min(0.001 + beepHold(accented, pulse.part, this.settings.clickVolume),
            this.timeline.time - Math.max(pulse.time, now) - 0.008))
          : data.length;
        this.voices.push({ data, offset: 0, release });
        if (pulse.part === 0) { this.beatIndex++; this.beatDuration = 60 / this.settings.tempo; }
        const barEdge = pulse.downbeat ? 'first'
          : pulse.part === 0 && pulse.beat + 1 === this.settings.beats ? 'last' : undefined;
        this.history.push({ ...pulse, index: this.beatIndex, duration: this.beatDuration, accented, barEdge });
        // Even with the main thread frozen, memory use stays constant.
        if (this.history.length > 64) this.history.shift();
      }
      let value = 0;
      for (let index = this.voices.length - 1; index >= 0; index--) {
        const voice = this.voices[index]!;
        const fade = Math.max(0, voice.offset - voice.release) / (this.rate * 0.002);
        if (fade < 1) value += (voice.data[voice.offset++] ?? 0) * (1 - fade);
        if (fade >= 1 || voice.offset >= voice.data.length) this.voices.splice(index, 1);
      }
      output[frame] = value;
    }
  }

  snapshot() { return this.history.slice(); }
}
