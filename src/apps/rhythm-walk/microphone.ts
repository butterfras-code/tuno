import { Capture } from '../../shared/audio/attacks/capture.ts';
import type { AudioInfo } from '../../shared/audio/attacks/capture.ts';
import { createClickFilter } from '../../shared/audio/attacks/clicks.ts';
import { listenFor, measureDelay } from '../../shared/audio/attacks/delay.ts';
import { evaluate } from '../../shared/audio/attacks/matching.ts';
import { similarityThreshold } from '../../shared/audio/attacks/signal.ts';
import type { Observed } from '../../shared/audio/attacks/signal.ts';
import type { AttemptRecord, Capture as RhythmCapture, InputEvent } from './capture.ts';
import type { Plan } from './timing.ts';

const windowMs = 180;
// A fast final subdivision may be shorter than the device delay.
function endTime(plan: Plan) {
  const last = plan.notes.at(-1);
  return Math.max(plan.duration, last ? last.start + windowMs / 1000 : 0);
}
function inPassage(plan: Plan, event: Observed) {
  return !event.suppressed && !event.click && event.time >= -windowMs / 1000 && event.time < endTime(plan);
}

// Keep attack evidence independent of pad holds, rewards and input calibration.
// Students clap with the clicks they hear. Speaker and microphone make both late, so the clicks' own delay comes off.
export function microphoneReview(plan: Plan, candidates: Observed[], delay = 0) {
  const expected = plan.notes.map(n => ({ time: n.start, duration: n.end - n.start }));
  const detected = candidates.map(x => ({ ...x, time: x.time - delay })).filter(x => inPassage(plan, x));
  const raw = evaluate(expected, detected, 0, windowMs);
  // Clicks that were recognized are gone already. Warn about any that still count against the student.
  const clickLike = raw.extras.filter(i => (detected[i]!.correlation ?? 0) >= similarityThreshold).length;
  return { expected, detected, raw, clickLike };
}

export type MicEvidence = ReturnType<typeof microphoneReview> & {
  candidates: Observed[];
  /** Clicks played and heard, and their delay in seconds, taken off `detected`. */
  clicks?: { played: number; heard: number; delay: number | null };
  settings: { processing: boolean; intervalMs: number; sensitivity: number };
  audio: AudioInfo;
  windowMs: number;
  units: string;
};

// Feed every eligible onset to Tap, including unmatched sounds. The lab's
// fixed-window comparison is diagnostic only. Times share the score origin.
export function microphoneAttempt(capture: RhythmCapture, evidence: MicEvidence): AttemptRecord {
  const record = capture.advance(capture.plan.captureEnd)!;
  const events = evidence.detected.map(({ time }): InputEvent => ({
    source: 'microphone', action: 'down', accepted: true, time, timestampMs: time * 1000,
    region: time < 0 ? 'count-in' : time < record.plan.duration ? 'exercise' : 'tail',
  }));
  return { ...record, events, microphone: evidence, endedAt: endTime(record.plan) };
}

export function createMicSession(plan: Plan, metronome: boolean, sensitivity: number, ui: {
  follow: (clock: () => number, duration: number) => void;
  tick: (time: number, count: number, peak: number) => void;
  strike: () => void;
  finish: (message: string, details?: MicEvidence) => void;
}) {
  const capture = new Capture();
  // Keep the gap below a sixteenth at fast tempi.
  const intervalMs = Math.min(100, Math.floor(plan.pulseSeconds * 1000 / 5));
  const settings = { processing: false, intervalMs, sensitivity };
  const clicks = plan.pulses.filter(p => p.countIn || metronome);
  // The microphone hears these from the speaker too. They must not count as claps.
  const filter = createClickFilter(clicks, intervalMs);
  const afterClicks: Float32Array[] = [];
  let start: number | undefined;
  let heard = 0;
  let stopped = false;
  function stop() {
    if (stopped) return;
    stopped = true;
    capture.stop();
  }
  function finish(message: string, details?: MicEvidence) {
    if (stopped) return;
    stop();
    ui.finish(message, details);
  }
  function complete(audio: AudioInfo) {
    const candidates = filter.review(), delay = measureDelay(afterClicks, audio.sampleRate) ?? filter.delay();
    const heard = delay === undefined ? 0 : clicks.filter(c => candidates.some(x => x.click && Math.abs(x.time - c.time - delay) < .01)).length;
    finish(delay === undefined ? 'Mic off · Timing includes device delay.' : 'Mic off', {
      ...microphoneReview(plan, candidates, delay), candidates, clicks: { played: clicks.length, heard, delay: delay ?? null }, settings, audio, windowMs,
      units: 'Seconds from the first beat, signed raw timing errors in ms. Positive means late. Candidates keep the time they were heard.',
    });
  }
  async function begin() {
    try {
      await capture.open(settings, {
        fail: message => finish(message),
        attack(event, samples) {
          if (start === undefined) return;
          const candidate = filter.hear({ event: { ...event, time: event.time - start }, samples, rate: capture.rate });
          if (inPassage(plan, { ...candidate, time: candidate.time - (filter.delay() ?? 0) })) {
            heard++;
            ui.strike();
          }
        },
        after: sound => afterClicks.push(sound),
        meter(meter, now) {
          if (start === undefined) {
            const origin = start = now + .6 + plan.countIn;
            capture.listenAfter(clicks.map(p => origin + p.time), listenFor);
            capture.play(clicks.map(p => origin + p.time));
            ui.follow(() => capture.time - origin, plan.duration);
          }
          ui.tick(now - start, heard, meter.peak);
          // Drain pending correlation windows before reviewing the written passage.
          if (meter.time - start >= endTime(plan) + (filter.delay() ?? .2) + .04) complete(capture.info());
        },
      }, '/rhythm/attack-worklet.js');
    } catch (error) {
      finish(error instanceof Error && error.name === 'NotAllowedError'
        ? 'Microphone permission denied. Allow access in site settings or choose Tap.'
        : 'Microphone unavailable. Check your input or choose Tap.');
    }
  }
  return { begin, stop, get listening() { return start !== undefined; } };
}
