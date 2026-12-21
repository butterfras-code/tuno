import { newRelay, resumeRelay, relayCommand, relayTimeout, relayView } from '../lab/original-relay.js';
import { gameNotes } from '../src/apps/tunotes/arcade-sharing.ts';
import { spelling } from '../src/apps/tunotes/domain/notation.ts';
import type { Profile } from './classroom.ts';
import type { Config } from './config.ts';

type Relay = {
  confirmed: boolean;
  phase: string;
  queue: string[];
  active: string | null;
  remaining: string[];
  pending: string[];
  championship: boolean;
  turn: number;
  cycle: number;
  bpm: number;
  opens: number;
  wake: number;
  practicing: Record<string, number>;
  note: { pitch: Profile['range']['pool'][number] };
};
export class WorkerRelay {
  r = newRelay() as unknown as Relay;
  online = new Set<string>();
  secondUpcoming?: string;
  state;
  constructor(c: Config, roster: Profile[]) {
    const { start, increase, rounds, maximum, speed, doghouse } = c;
    const settings = {
      speed,
      doghouse,
      pace: speed === 'Custom' ? { start, increase, rounds, maximum } : undefined,
    };
    this.state = { relay: this.r, rangePolicy: 'personal', settings };
    for (const seat of roster.toSorted((a, b) => a.ready - b.ready)) {
      this.online.add(seat.name);
      this.send('relayReady', seat.name, 0, { range: gameNotes(seat.range, 'names') });
    }
    this.send('relayStart', '', 0);
  }
  private send(action: string, name: string, now: number, data = {}) {
    relayCommand(
      this.state,
      { role: name ? 'student' : 'teacher', name },
      { turn: this.r.turn, action, ...data },
      this.online,
      now,
    );
  }
  cue(p: Profile, now: number, device = false) {
    // Worker draws with Math.random. Replace the unused draw immediately, before
    // exposing the prompt. All personal ranges here are single-clef full pools.
    const index = Math.floor(p.pitches() * p.range.pool.length);
    this.r.note.pitch = p.range.pool[index]!;
    if (!device) this.acknowledge(now);
    const view = relayView(this.r, { role: 'projector' });
    this.secondUpcoming = view.upcoming?.[1];
    return { index, next: view.next as string };
  }
  acknowledge(now: number, action?: 'relayCue' | 'relaySeen') {
    if (!action || action === 'relayCue') this.send('relayCue', this.r.active!, now);
    if (!action || action === 'relaySeen') this.send('relaySeen', this.r.active!, now);
  }
  student(name: string) {
    return relayView(this.r, { role: 'student', name });
  }
  finish(now: number, correct: boolean, timeout: boolean, submission?: string) {
    if (timeout) return relayTimeout(this.state, this.online, now);
    const expected = spelling(this.r.note.pitch);
    this.send('relayAnswer', this.r.active!, now, {
      elapsed: now - this.r.opens,
      answer: submission ?? (correct ? expected : expected === 'C' ? 'D' : 'C'),
    });
  }
  resume(now: number, device = false) {
    resumeRelay(this.r, now);
    if (!device) this.acknowledge(now);
  }
  qualify(name: string, now: number) {
    this.send('relayReenter', name, now, { elimination: this.r.practicing[name] });
  }
}
