import { officialNames } from '../../../shared/brand/names.ts';
import { arcadeActivities } from '../../../shared/classroom/activities.ts';
import { toolPaths } from '../../../shared/ui/tuno-routes.ts';

// One silent exchange before the destination takes over. A host can advance
// these cues on its own clock, interrupt them, or choose a slower reading pace.
export const introductions = {
  tune: { title: 'Tune', href: toolPaths.tuner, steph: 'Let’s tune up!', carl: 'I’ve got both ears on it.' },
  tempo: { title: officialNames.metronome, href: toolPaths.metronome, steph: 'Keeping time!', carl: 'Someone has to.' },
  notes: { title: officialNames.tunotes, href: '/notes/', steph: 'Name that note!', carl: 'I’m listening.' },
  relay: { title: officialNames.relay, href: arcadeActivities['hot-dog'].path, steph: 'And they’re off!', carl: 'Go, dogs! …What?' },
  guard: { title: officialNames.guard, href: arcadeActivities['yard-guard'].path, steph: 'Defend the yard!', carl: 'Objection.' },
  sweeper: { title: officialNames.sweeper, href: arcadeActivities['yard-sweeper'].path, steph: 'Time to clean up!', carl: 'Those are OURS.' },
  board: { title: officialNames.board, href: '/board/', steph: 'Teachers, you’re up!', carl: 'Finally, some authority.' },
  watch: { title: 'Watch', href: '/watch/', steph: 'Let’s see them play!', carl: 'I saved us seats.' },
} as const;

export type Introduction = keyof typeof introductions;
/** What comes next, in its own name and one plain sentence. */
export interface Coming { title: string; about: string }
export type Mood = 'protest' | 'cheer' | 'dry';
/** One exchange written for a host of its own. */
export interface Exchange {
  steph: string; carl: string;
  /** How Carl takes it. With two, he catches himself halfway. */
  mood?: Mood | readonly [Mood, Mood];
  /** The banner along the bottom says plainly what this is about. */
  next?: Coming;
}
export const cueTimes = { steph: 240, banner: 600, carl: 2380, out: 4900, duration: 5230 } as const;
const CAUGHT = 3670;

// The joke is aimed at the dogs. In the relay Carl catches himself cheering.
function response(id: Introduction, time: number): Mood | undefined {
  if (time < cueTimes.carl) return;
  if (id === 'guard' || id === 'sweeper') return 'protest';
  if (id === 'relay') return time < CAUGHT ? 'cheer' : 'dry';
  if (id === 'tempo' || id === 'board') return 'dry';
  if (id === 'watch') return 'cheer';
}

function reaction({ mood }: Exchange, time: number) {
  if (time < cueTimes.carl) return;
  return mood && typeof mood !== 'string' ? mood[time < CAUGHT ? 0 : 1] : mood;
}

export function cueAt(what: Introduction | Exchange, time: number) {
  const named = typeof what === 'string', next: Exchange = named ? introductions[what] : what;
  const speaker = time < cueTimes.steph || time >= cueTimes.out ? 'none' : time < cueTimes.carl ? 'steph' : 'carl';
  const talking = speaker === 'steph' && time < 1590 || speaker === 'carl' && time < 4180;
  return {
    speaker, line: speaker === 'none' ? '' : next[speaker],
    voice: talking ? speaker : 'none', mood: named ? response(what, time) : reaction(next, time), done: time >= cueTimes.duration,
    banner: time < cueTimes.banner ? undefined : next.next,
  } as const;
}
