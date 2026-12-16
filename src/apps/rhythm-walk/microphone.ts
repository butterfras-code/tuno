import { Capture } from '../../shared/audio/attacks/capture.ts';
import type { AudioInfo } from '../../shared/audio/attacks/capture.ts';
import { evaluate } from '../../shared/audio/attacks/matching.ts';
import { similarityThreshold } from '../../shared/audio/attacks/signal.ts';
import type { Observed } from '../../shared/audio/attacks/signal.ts';
import { button, el } from '../../shared/ui/components.ts';
import type { Plan } from './timing.ts';

const windowMs = 180;
// A fast final subdivision may be shorter than the device delay.
function endTime(plan: Plan) {
  const last = plan.notes.at(-1);
  return Math.max(plan.duration, last ? last.start + windowMs / 1000 : 0);
}
function inPassage(plan: Plan, event: Observed) {
  return !event.suppressed && event.time >= -windowMs / 1000 && event.time < endTime(plan);
}

// Keep attack evidence independent of pad holds, rewards and input calibration.
export function microphoneReview(plan: Plan, candidates: Observed[]) {
  const expected = plan.notes.map(n => ({ time: n.start, duration: n.end - n.start }));
  const detected = candidates.filter(x => inPassage(plan, x));
  const raw = evaluate(expected, detected, 0, windowMs);
  const clickLike = detected.filter(x => (x.correlation ?? 0) >= similarityThreshold).length;
  return { expected, detected, raw, clickLike };
}

export function createMicSession(plan: Plan, bpm: number, metronome: boolean, sensitivity: number, ui: {
  follow: (clock: () => number, duration: number) => void;
  tick: (time: number, count: number, peak: number) => void;
  strike: () => void;
  finish: (message: string, details?: HTMLElement) => void;
}) {
  const capture = new Capture();
  // Keep the gap below a sixteenth at fast tempi.
  const intervalMs = Math.min(100, Math.floor(plan.pulseSeconds * 1000 / 5));
  const settings = { processing: false, intervalMs, sensitivity };
  const candidates: Observed[] = [];
  let start: number | undefined;
  let heard = 0;
  let stopped = false;
  function stop() {
    if (stopped) return;
    stopped = true;
    capture.stop();
  }
  function finish(message: string, details?: HTMLElement) {
    if (stopped) return;
    stop();
    ui.finish(message, details);
  }
  function complete(audio: AudioInfo) {
    const { expected, detected, raw, clickLike } = microphoneReview(plan, candidates);
    const details = el('details', 'mic-details');
    details.append(el('summary', '', 'Review detected claps'));
    if (clickLike) details.append(el('p', '', `${clickLike} sound(s) resemble the click. Try turning off Metronome or using headphones.`));
    details.append(el('p', '', 'Times include device delay. The mic can miss quiet claps or pick up other sounds. No grade or hold check.'));
    const list = el('ol');
    raw.beats.forEach((hit, i) => {
      const first = plan.notes[i]!.sources[0]!;
      const label = hit ? `${Math.round(hit.errorMs)} ms` : 'No matching sound';
      list.append(el('li', '', `Bar ${first.measure + 1}, symbol ${first.event + 1} · ${label}`));
    });
    details.append(list);
    const download = button('Download mic evidence', () => {
      const data = { bpm, metronome, windowMs, settings, audio, plan, candidates, expected, detected, raw, clickLike,
        units: 'Seconds from the first beat, signed timing errors in ms. Positive means late.' };
      const link = el('a');
      link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      link.download = 'rhythm-mic-beta.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    });
    details.append(download);
    const warning = clickLike ? ' Possible metronome bleed. Try turning off Metronome.' : '';
    finish(`Mic Beta · ${raw.matched} of ${raw.expected} attacks matched · ${raw.extra} extra sounds.${warning}`, details);
  }
  async function begin() {
    try {
      await capture.open(settings, {
        fail: message => finish(message),
        attack(event) {
          if (start === undefined) return;
          const candidate = { ...event, time: event.time - start };
          candidates.push(candidate);
          if (inPassage(plan, candidate)) {
            heard++;
            ui.strike();
          }
        },
        meter(meter, now) {
          if (start === undefined) {
            const origin = start = now + .6 + plan.countIn;
            capture.play(plan.pulses.filter(p => p.countIn || metronome).map(p => origin + p.time));
            ui.follow(() => capture.time - origin, plan.duration);
          }
          ui.tick(now - start, heard, meter.peak);
          // Drain pending correlation windows before reviewing the written passage.
          if (meter.time - start >= endTime(plan) + .04) complete(capture.info());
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
