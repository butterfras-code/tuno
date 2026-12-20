import { newRelay, resumeRelay, relayCommand, relayTimeout, relayView } from '../classroom/hot-dog.js';
import { gameNotes } from '../src/apps/tunotes/arcade-sharing.ts';
import { spelling } from '../src/apps/tunotes/domain/notation.ts';
import type { Profile } from './classroom.ts';
import type { Config } from './config.ts';

type Relay = {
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
  cue(p: Profile, now: number) {
    // Worker draws with Math.random. Replace the unused draw immediately, before
    // exposing the prompt. All personal ranges here are single-clef full pools.
    const index = Math.floor(p.pitches() * p.range.pool.length);
    this.r.note.pitch = p.range.pool[index]!;
    this.send('relayCue', p.name, now);
    this.send('relaySeen', p.name, now);
    return { index, next: relayView(this.r, { role: 'projector' }).next as string };
  }
  finish(now: number, correct: boolean, timeout: boolean) {
    if (timeout) return relayTimeout(this.state, this.online, now);
    const expected = spelling(this.r.note.pitch);
    this.send('relayAnswer', this.r.active!, now, {
      elapsed: now - this.r.opens,
      answer: correct ? expected : expected === 'C' ? 'D' : 'C',
    });
  }
  resume(now: number) {
    resumeRelay(this.r, now);
    this.send('relayCue', this.r.active!, now);
    this.send('relaySeen', this.r.active!, now);
  }
  qualify(name: string, now: number) {
    this.send('relayReenter', name, now, { elimination: this.r.practicing[name] });
  }
}
