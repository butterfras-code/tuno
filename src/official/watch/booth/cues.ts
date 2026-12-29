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
export const cueTimes = { steph: 240, carl: 2380, out: 4900, duration: 5230 } as const;

export function cueAt(id: Introduction, time: number) {
  const next = introductions[id];
  const speaker = time < cueTimes.steph || time >= cueTimes.out ? 'none' : time < cueTimes.carl ? 'steph' : 'carl';
  return { speaker, line: speaker === 'none' ? '' : next[speaker], done: time >= cueTimes.duration } as const;
}
