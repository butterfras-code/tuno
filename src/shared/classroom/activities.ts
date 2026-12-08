import { toolPaths } from '../ui/tuno-routes.ts';

export const classActivities = {
  practice: { name: 'tuNotes Practice', path: '/notes/', kind: 'notes', personalRanges: true },
  challenge: { name: 'tuNotes Challenge', path: '/notes/', kind: 'notes', personalRanges: true },
  'memory': { name: 'Uno Says', path: '/notes/?game=memory', kind: 'arcade', personalRanges: true },
  'hot-dog': { name: 'Hot Dog', path: '/notes/?game=hot-dog', kind: 'arcade', personalRanges: true },
  'mutt-merge': { name: 'Mutt Merge', path: '/notes/?game=mutt-merge', kind: 'arcade', personalRanges: false },
  'yard-sweeper': { name: 'Yard Sweeper', path: '/notes/?game=yard-sweeper', kind: 'arcade', personalRanges: false },
  'yard-guard': { name: 'Yard Guard', path: '/notes/?game=yard-guard', kind: 'yard', personalRanges: true },
  rhythm: { name: 'Uno234', path: '/rhythm/', kind: 'live', personalRanges: false },
  tuner: { name: 'Tuner', path: toolPaths.tuner, kind: 'tools', personalRanges: false },
  tone: { name: 'Reference tone', path: toolPaths.tone, kind: 'tools', personalRanges: false },
  metronome: { name: 'Metronome', path: toolPaths.metronome, kind: 'tools', personalRanges: false },
} as const;
export type ClassActivity = keyof typeof classActivities;
