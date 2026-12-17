import type { Detection } from '../../shared/audio/attacks/signal.ts';
import { exercise } from './analysis.ts';
import { scheduleClick } from '../../shared/audio/click.ts';
import { activityClickVolume } from '../../shared/audio/click-volume.ts';
import type { Expected, Figure } from './analysis.ts';

export type Mode = 'Calibration' | 'Performance' | 'Silence';
export interface Settings extends Detection {
  figures?: Figure[];
  bpm: number; measures: number; sound: string; visual: boolean;
  processing: boolean; output: string; manualMs: number; windowMs: number;
}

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
  const clickVolume = activityClickVolume(140);
  for (const pulse of plan.pulses) {
    if (pulse.countIn) scheduleClick(context, { ...pulse, time: start + pulse.time, part: 0 },
      { accent: true, clickSound: 'wood', clickVolume });
  }
  for (const event of plan.notes) {
    scheduleClick(context, { time: start + event.start, downbeat: false, beat: 0, part: 0 },
      { accent: false, clickSound: 'drum', clickVolume: 90, passageNote: true });
  }
  return { first, end: start + plan.duration };
}
