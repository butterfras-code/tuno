// This entry runs only inside the lab's same-origin, offline student frame.
import '../src/shared/ui/controls.css';
import '../src/apps/tunotes/styles.css';
import '../src/apps/tunotes/workspace.css';
import '../src/apps/tunotes/appearance.css';
import '../src/shared/input/hand-editor.css';
import '../src/apps/tunotes/music-stand.css';
import '../src/apps/tunotes/ui/hot-dog.css';
import '../src/shared/classroom/suite.css';
import { mountLandscape } from '../src/official/site/landscape.ts';
import { classHotDog } from '../src/apps/tunotes/ui/class-hot-dog.ts';
import { chooseBuddy, type Buddy } from '../src/shared/theme/buddy.ts';
import { setTheme, type ThemeId } from '../src/shared/theme/state.ts';
import { decodeInput } from '../src/apps/tunotes/domain/input.ts';
import type { NoteAnswer } from '../src/apps/tunotes/domain/fingering.ts';
import type { Session } from './session.ts';

export type Settings = { buddy: Buddy; theme: ThemeId; input: string };
type Room = Parameters<typeof classHotDog>[1];
export function mount(session: Session, settings: Settings, sync: () => boolean, refresh: () => void) {
  const m = session.sim,
    s = session.seat,
    name = s.p.name;
  const round = crypto.randomUUID();
  const method = decodeInput(settings.input);
  setTheme(settings.theme, false);
  chooseBuddy(settings.buddy);
  try {
    localStorage.setItem('tunotes:input-method', method.mode);
    if (method.instrument) localStorage.setItem('tunotes:input-instrument', method.instrument);
    if (method.system) localStorage.setItem('tunotes:do-system', method.system);
  } catch {
    /* use note names when storage is disabled */
  }
  let epoch = 0,
    paused = false,
    listener: Parameters<Room['subscribe']>[0] | undefined;
  function state() {
    const relay = m.relay.student(name);
    // A resumed display needs a fresh monotonic anchor. Worker turn IDs never change.
    relay.turn += epoch;
    return {
      name,
      round,
      now: m.now,
      classMode: { paused: paused || m.paused, rangePolicy: 'personal', relay },
    };
  }
  const room = {
    state: state(),
    receivedAtMonotonic: performance.now(),
    role: 'student',
    connected: true,
    subscribe(fn: typeof listener) {
      listener = fn;
      return () => {
        listener = undefined;
      };
    },
    send(kind: string, data: { turn: number; answer: string }) {
      if (paused || !sync()) return false;
      const turn = data.turn - epoch;
      if (kind === 'relayReenter') return m.r.pending.includes(name);
      if (kind !== 'relayCue' && kind !== 'relaySeen' && kind !== 'relayAnswer') return false;
      const accepted = session.act(
        kind === 'relayAnswer' ? { kind: 'answer', turn, answer: data.answer } : { kind, turn },
      );
      queueMicrotask(refresh);
      return accepted;
    },
  };
  // The production practice renderer constructs a device-local game. Bind just
  // that constructor to this session's seeded instance for replayable draws.
  Object.assign(window, {
    practiceGame() {
      const game = s.game!;
      return {
        get pitch() {
          return game.pitch;
        },
        get prompt() {
          return game.prompt;
        },
        get correct() {
          return game.correct;
        },
        set correct(_value: number) {
          /* engine owns progress */
        },
        answer(answer: NoteAnswer) {
          if (paused || !sync() || s.game !== game) return false;
          const ok = session.act({ kind: 'practice', answer });
          queueMicrotask(refresh);
          return ok;
        },
      };
    },
  });
  const home = document.querySelector('main')!;
  if (!document.querySelector('.landscape')) mountLandscape(home);
  const dispose = classHotDog(home, room as unknown as Room);
  let last = '';
  return {
    update(frozen: boolean) {
      if (paused && !frozen) epoch += 1_000_000;
      paused = frozen;
      const r = m.r;
      const key = [r.turn, r.phase, r.confirmed, r.pending.length, m.paused, paused, epoch].join('/');
      if (key === last) return;
      last = key;
      room.state = state();
      room.receivedAtMonotonic = performance.now();
      listener?.({ kind: 'state', state: room.state } as unknown as Parameters<
        NonNullable<typeof listener>
      >[0]);
    },
    dispose() {
      dispose();
      try {
        for (const k of Object.keys(sessionStorage))
          if (k.startsWith('tuno:doghouse:' + round + '/')) sessionStorage.removeItem(k);
      } catch {
        /* unavailable */
      }
    },
  };
}
Object.assign(window, { mount });

import { mountGroup } from './group-student.ts';
Object.assign(window, { mountGroup });

import { mountStudio } from './studio-views.ts';
Object.assign(window, { mountStudio });
