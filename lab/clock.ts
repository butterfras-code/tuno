// Absolute deadlines. Stable ties: relay, then seats in layout order, then
// behavioral samples. The horizon includes events exactly on its boundary.
export class Clock {
  now = 0;
  sample = 5000;
  relay = Infinity;
  horizon: number;
  constructor(seconds: number) {
    this.horizon = seconds * 1000;
  }
  next<T extends { due: number }>(seats: T[]) {
    let at = this.relay,
      seat: T | undefined;
    for (const s of seats)
      if (s.due < at) {
        at = s.due;
        seat = s;
      }
    if (this.sample < at) {
      at = this.sample;
      seat = undefined;
    }
    if (at > this.horizon) return { at: this.horizon, kind: 'stop' } as const;
    if (at === this.relay) return { at, kind: 'relay' } as const;
    return seat ? ({ at, kind: 'practice', seat } as const) : ({ at, kind: 'sample' } as const);
  }
}
