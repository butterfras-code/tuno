import { companionNames } from '../../shared/brand/names.ts';
import type { Journey } from '../../watch/catalog.ts';
import type { Script } from '../../watch/journeys/stage.ts';
import { dream } from './dream.ts';
import { rehearsal } from './rehearsal.ts';

/** Demonstrations that tell a story with the characters. Community leaves them out: see src/shared/brand/artwork.json. */
export const stories: readonly Journey[] = [
  {
    id: 'rehearsal-board', area: 'board', title: 'Two minutes to get ready', about: 'A teacher starts the timer, and then the dog looks up.',
    experience: 'teach', energy: 'calm',
    underWay: true, storybook: true, sound: true, patience: 45_000, replayOnTurn: true,
    variants: [{ id: 'beginning-band', seed: 21, settings: { starter: 'Beginning Band', away: 'Metronome, Whiteboard', minutes: '2', sound: 'Chime', from: '0:13',
      friend: companionNames.Trooper } }],
    milestones: [
      { id: 'getting-ready', caption: 'The class has two minutes to get ready' }, { id: 'distracted', caption: 'So does the teacher' },
      { id: 'alarm' }, { id: 'one-more' },
    ],
    thumbnail: 'alarm', viewports: ['chromebook', 'phone', 'phone-landscape', 'narrow'],
  },
  {
    id: 'big-dream', area: 'board', title: `${companionNames.Ollie}’s big moment`,
    about: `A teacher starts a celebration, and ${companionNames.Ollie} steps up.`,
    experience: 'celebrate', energy: 'exciting',
    interstitial: true, storybook: true, sound: true, patience: 25_000,
    // Buddies take turns at this, and the seed gives him the first one.
    variants: [{ id: 'super', seed: 33, settings: {} }],
    milestones: [{ id: 'roar' }, { id: 'message' }, { id: 'finished' }],
    thumbnail: 'roar', viewports: ['chromebook', 'phone'],
  },
];
export const storyScripts: Readonly<Record<string, Script>> = { 'rehearsal-board': rehearsal, 'big-dream': dream };
