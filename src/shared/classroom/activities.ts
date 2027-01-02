import { names as brandNames } from '../brand/names.ts';
import { toolPaths } from '../ui/tuno-routes.ts';

const notesArcadeActivities = {
  'memory': { name: brandNames.memory, path: '/notes/?game=memory', kind: 'arcade', personalRanges: true },
  'hot-dog': { name: brandNames.relay, path: '/notes/?game=hot-dog', kind: 'arcade', personalRanges: true },
  'mutt-merge': { name: brandNames.merge, path: '/notes/?game=mutt-merge', kind: 'arcade', personalRanges: false },
  'yard-sweeper': { name: brandNames.sweeper, path: '/notes/?game=yard-sweeper', kind: 'arcade', personalRanges: false },
  'yard-guard': { name: brandNames.guard, path: '/notes/?game=yard-guard', kind: 'yard', personalRanges: true },
} as const;
const rhythmCraftActivity = {
  'rhythm-craft': { name: brandNames.craft, path: '/rhythm/?game=rhythm-craft', kind: 'rhythmCraft', personalRanges: false },
} as const;
export const arcadeActivities = {
  zoomies: { name: brandNames.zoomies, path: '/notes/?game=zoomies', kind: 'solo', personalRanges: true },
  // Free play is an Arcade destination without a class round or a game adapter.
  'fingering-explorer': { name: brandNames.explorer, path: '/notes/?game=fingering-explorer', kind: 'sandbox', personalRanges: false },
  ...notesArcadeActivities,
  ...rhythmCraftActivity,
} as const;
export type ArcadeActivity = keyof typeof arcadeActivities;
export function isNotesArcadeActivity(id: string | null): id is keyof typeof notesArcadeActivities {
  return id !== null && Object.hasOwn(notesArcadeActivities, id);
}

export const classActivities = {
  practice: { name: `${brandNames.tunotes} Practice`, path: '/notes/', kind: 'notes', personalRanges: true },
  challenge: { name: `${brandNames.tunotes} Challenge`, path: '/notes/', kind: 'notes', personalRanges: true },
  ...notesArcadeActivities,
  ...rhythmCraftActivity,
  'rhythm-practice': { name: brandNames.rhythm, path: '/rhythm/', kind: 'independentRhythm', personalRanges: false },
  rhythm: { name: brandNames.rhythm, path: '/rhythm/', kind: 'live', personalRanges: false },
  tuner: { name: 'Tuner', path: toolPaths.tuner, kind: 'tools', personalRanges: false },
  tone: { name: 'Reference tone', path: toolPaths.tone, kind: 'tools', personalRanges: false },
  metronome: { name: 'Metronome', path: toolPaths.metronome, kind: 'tools', personalRanges: false },
} as const;
export type ClassActivity = keyof typeof classActivities;
