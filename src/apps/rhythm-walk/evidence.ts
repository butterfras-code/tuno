import { inputKind } from './offset.ts';
import type { TimingOffset } from './offset.ts';
import type { AttemptRecord, InputEvent } from './capture.ts';
import type { TimingPolicy } from './timing.ts';
// Live input and replay agree about calibrated presses near the first note.
export function isCountIn(event: InputEvent, policy: TimingPolicy, offset?: TimingOffset | null) {
  if (offset?.input === inputKind(event.source)) return event.time - offset.seconds < -policy.attackWindow;
  return event.region === 'count-in' && event.time < -(policy.earlyStart ?? 0);
}
export interface Hold { down: number; up: number | null; eventIndex: number; countIn: boolean; correction: number }
/** Input-specific fixed correction only; raw events and durations remain untouched. */
export function capturedHolds(record: AttemptRecord, timingOffset: TimingOffset | null | undefined = record.timingOffset): Hold[] {
  const holds: Hold[] = [];
  let active: Hold | undefined;
  record.events.forEach((e, eventIndex) => {
    if (!e.accepted || e.region === 'outside') return;
    // A clap is a point, with no sustained input across a rest or pad correction.
    if (e.source === 'microphone') {
      holds.push({ down: e.time, up: e.time, eventIndex, countIn: e.time < -record.policy.attackWindow, correction: 0 });
      return;
    }
    const correction = timingOffset?.input === inputKind(e.source) ? timingOffset.seconds : 0;
    const time = e.time - correction;
    if (e.action === 'down') {
      // A measured offset can move an early first attack into its matching window.
      const countIn = isCountIn(e, record.policy, timingOffset);
      active = { down: time, up: null, eventIndex, countIn, correction }; holds.push(active);
    } else if (active) { active.up = time; active = undefined; }
  });
  return holds;
}
