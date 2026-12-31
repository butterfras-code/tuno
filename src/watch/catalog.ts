import { stories } from '../official/watch/stories.ts';
import { community, names } from '../shared/brand/names.ts';
import { areas, type Area } from './areas.ts';

export { areas, type Area };

export interface Variant {
  id: string;
  /** Decides everything the app leaves to chance. */
  seed: number;
  settings: Readonly<Record<string, string>>;
}
export interface Milestone {
  id: string;
  /** Said briefly over the demonstration, only where the picture alone is not enough. */
  caption?: string;
}
export interface Journey {
  /** Permanent: it is in links. */
  id: string;
  area: Area;
  title: string;
  /** One line for the browse view. */
  about: string;
  /** What kind of thing happens here. The rotation below never shows the same kind twice in a row. */
  experience: 'play' | 'explore' | 'practice' | 'teach' | 'create' | 'celebrate';
  energy: 'calm' | 'lively' | 'exciting';
  /** The part of the app to open, as its own address says it. */
  opens?: string;
  /** The script plays a while behind the curtain, so the demonstration begins in the middle of things. */
  underWay?: boolean;
  /** Someone plays for the tuner. They are simulated: see src/watch/frame/musician.ts. No microphone is involved. */
  musician?: boolean;
  /** A moment with a character between demonstrations. The controls stay out of its way. */
  interstitial?: boolean;
  /** Drawn for the storybook themes. Classic visitors see it in Sunny. */
  storybook?: boolean;
  /** The first plays first. Later rounds take the others in turn. */
  variants: readonly [Variant, ...Variant[]];
  /** Moments the script reaches, in order. */
  milestones: readonly Milestone[];
  /** The milestone pictured in the filmstrip. */
  thumbnail: string;
  /** Profiles from scripts/viewport-profiles.mjs that the browser check must cover, beside its usual one. */
  viewports: readonly string[];
  /** The app makes a sound of its own here when the viewer turns sound on. */
  sound: boolean;
  /** Its music is planned ahead. With sound on, a new speed starts it again. */
  beat?: boolean;
  /** Turning the screen moves what the hand is holding, so the demonstration starts again. */
  replayOnTurn?: boolean;
  /** Milliseconds before the player gives up on a frame that has stopped answering. */
  patience: number;
}

/** Every demonstration, as data. The scripts live in ./journeys. The filmstrip, the playlists, the browser checks, the
 * thumbnails and docs/watch-inventory.md all read this list. See docs/watch.md#add-a-journey. */
export const catalog: readonly Journey[] = [
  {
    id: 'chromatic-tug', area: 'notes', title: 'Chromatic Tug', about: 'Pull the rope to choose the notes, then play them.',
    experience: 'practice', energy: 'lively',
    sound: true, patience: 60_000, replayOnTurn: true,
    variants: [
      { id: 'g-major', seed: 11, settings: { key: 'G major', add: 'C♯' } },
      { id: 'f-major', seed: 5, settings: { key: 'F major', add: 'E♭' } },
      { id: 'd-major', seed: 23, settings: { key: 'D major', add: 'G♯' } },
    ],
    milestones: [
      { id: 'pulled', caption: 'Pull for more notes' }, { id: 'raised' }, { id: 'key' },
      { id: 'colored', caption: 'One note outside the key colors the rope' },
      { id: 'reading' }, { id: 'added-note', caption: 'There it is' }, { id: 'rope' },
    ],
    thumbnail: 'colored', viewports: ['chromebook', 'phone', 'phone-landscape'],
  },
  {
    id: 'note-names', area: 'notes', title: 'Note names', about: 'Read the staff and name each note. Ten right answers earn a treat.',
    experience: 'practice', energy: 'calm',
    sound: true, patience: 45_000,
    variants: [{ id: 'treble', seed: 3, settings: { part: 'Treble clef', method: 'Note names', activity: 'Practice' } }],
    milestones: [{ id: 'first-answer' }, { id: 'miss' }, { id: 'recovered' }, { id: 'finished' }],
    thumbnail: 'first-answer', viewports: ['chromebook', 'phone', 'phone-landscape'],
  },
  {
    id: 'trumpet-warm-up', area: 'notes', title: 'B♭ trumpet', about: 'Four notes to settle the hand on the valves.',
    experience: 'practice', energy: 'calm',
    sound: false, patience: 30_000, replayOnTurn: true,
    variants: [{ id: 'first-notes', seed: 1, settings: { instrument: 'B♭ Trumpet' } }],
    milestones: [{ id: 'hand' }, { id: 'first-valve' }, { id: 'two-valves' }, { id: 'open', caption: 'Lift everything for Open' }, { id: 'finished' }],
    thumbnail: 'two-valves', viewports: ['chromebook', 'phone', 'phone-landscape'],
  },
  {
    id: 'bass-fixed-do', area: 'notes', title: 'Bass Fixed Do', about: 'The same practice with syllables, a lower clef and a shorter range.',
    experience: 'practice', energy: 'calm',
    sound: true, patience: 45_000,
    variants: [{ id: 'bass-lines', seed: 7, settings: { part: 'Bass clef', preset: 'Lines bass clef, no key signature, G 2 to A 3', method: 'Fixed do', activity: 'Practice' } }],
    milestones: [{ id: 'first-answer' }, { id: 'miss' }, { id: 'recovered' }, { id: 'finished' }],
    thumbnail: 'first-answer', viewports: ['chromebook', 'phone'],
  },
  {
    id: 'piano-challenge', area: 'notes', title: 'Piano Challenge', about: 'Ten correct on the piano keys. A miss costs the streak and nothing else.',
    experience: 'practice', energy: 'lively',
    sound: true, patience: 45_000,
    variants: [{ id: 'spaces', seed: 9, settings: { part: 'Treble clef', preset: 'Spaces treble clef, no key signature, F 4 to E 5', method: 'Piano keys', activity: 'Challenge' } }],
    milestones: [{ id: 'first-answer' }, { id: 'miss' }, { id: 'recovered', caption: 'Miss one, keep going' }, { id: 'finished' }],
    thumbnail: 'first-answer', viewports: ['chromebook', 'phone', 'phone-landscape'],
  },
  {
    id: 'yard-guard', area: 'notes', title: names.guard,
    about: community ? 'Every note you read brings help. Hold on together.' : 'Every note you read feeds the pack. Hold the squirrels off together.',
    experience: 'play', energy: 'exciting',
    opens: 'game=yard-guard', underWay: true, sound: true, patience: 60_000,
    variants: [{ id: 'one-dog-left', seed: 4, settings: { method: 'Note names', from: '1:30' } }],
    milestones: [
      { id: 'pressure', caption: 'Every note you read earns treats' }, { id: 'recruit', caption: 'A friend joins the pack' },
      { id: 'pack' }, { id: 'blast', caption: 'Everybody bark!' }, { id: 'held' },
    ],
    thumbnail: 'pack', viewports: ['chromebook', 'phone', 'phone-landscape'],
  },
  {
    id: 'mutt-merge', area: 'notes', title: names.merge, about: 'Slide matching notes together, all the way to a double whole.',
    experience: 'play', energy: 'lively',
    opens: 'game=mutt-merge', underWay: true, sound: false, patience: 45_000,
    // Found by letting the same player finish a few hundred games. Both end with every note running into the next.
    variants: [{ id: 'long-chain', seed: 194, settings: { behind: '51' } }, { id: 'other-corner', seed: 269, settings: { behind: '53' } }],
    milestones: [{ id: 'merged', caption: 'Two the same make one twice as long' }, { id: 'chain' }, { id: 'won' }],
    thumbnail: 'chain', viewports: ['chromebook', 'phone', 'phone-landscape'],
  },
  {
    id: 'bugle-call', area: 'notes', title: 'One fingering, many notes', about: 'A whole bugle call without touching a valve, then seven notes on one slide.',
    experience: 'explore', energy: 'lively',
    opens: 'game=fingering-explorer', sound: true, patience: 45_000, replayOnTurn: true,
    variants: [{ id: 'first-call', seed: 6, settings: { first: 'B♭ Trumpet', second: 'Trombone' } }],
    milestones: [
      { id: 'call', caption: 'A whole bugle call, and no valves' }, { id: 'lowered', caption: 'Two valves down, and it all moves lower' },
      { id: 'slide', caption: 'Or let one arm do it' }, { id: 'farthest' },
    ],
    thumbnail: 'farthest', viewports: ['chromebook', 'phone', 'phone-landscape'],
  },
  {
    id: 'tuner-trail', area: 'tune', title: community ? 'Walk a steady note' : 'Walk the dog',
    about: community ? 'Hold a note steady and the trail runs straight.' : 'Hold a note steady and the tracks run straight down the sidewalk.',
    experience: 'practice', energy: 'calm',
    musician: true, sound: true, beat: true, patience: 45_000,
    variants: [{ id: 'two-notes', seed: 10, settings: { second: '349.23' } }],
    milestones: [
      { id: 'sharp', caption: 'A practice player. No microphone is on.' }, { id: 'too-far' }, { id: 'settled', caption: 'Middle of the sidewalk' },
      { id: 'treat' },
    ],
    thumbnail: 'treat', viewports: ['chromebook', 'phone', 'phone-landscape'],
  },
  ...stories,
  {
    id: 'count-then-play', area: 'rhythm', title: 'Count, then play', about: 'Pick a counting style and a level, then count and tap the rhythm.',
    experience: 'practice', energy: 'lively',
    sound: true, beat: true, patience: 60_000,
    // The second introduction calls out the one rest in the exercise.
    variants: [{ id: 'first-layer', seed: 2, settings: {} }, { id: 'another-rhythm', seed: 6, settings: {} }],
    milestones: [
      { id: 'style', caption: 'Choose Starts to count only new notes' }, { id: 'level', caption: 'Choose the first level' },
      { id: 'counted' }, { id: 'checked' }, { id: 'counting-in', caption: 'Now play the same rhythm' }, { id: 'played' },
    ],
    thumbnail: 'checked', viewports: ['chromebook', 'phone', 'phone-landscape'],
  },
  {
    id: 'rhythm-craft', area: 'rhythm', title: names.craft, about: 'Match a blueprint with real notes, then watch the crew build it.',
    experience: 'create', energy: 'lively',
    opens: 'game=rhythm-craft', underWay: true, sound: true, beat: true, patience: 60_000,
    variants: [
      { id: 'doghouse', seed: 3, settings: { build: 'House', payoff: 'Deluxe Doghouse' } },
      { id: 'toy', seed: 4, settings: { build: 'Toy', payoff: 'Tennis Ball' } },
    ],
    milestones: [
      { id: 'placed', caption: 'A block’s width is how long the note lasts' }, { id: 'solved' },
      { id: 'building', caption: 'The crew takes it from here' }, { id: 'built' },
    ],
    thumbnail: 'building', viewports: ['chromebook', 'phone', 'phone-landscape'],
  },
];

/** What the Tour and the Showcase play. The player shuffles these for every round, and two of the same kind never follow each
 * other: see `shuffled` in program.ts. The order here keeps that rule too, and the checks use it. Explore keeps the catalog's
 * order, app by app. */
export const rotation = [
  'yard-guard', 'chromatic-tug', 'bugle-call', 'rehearsal-board', 'mutt-merge', 'tuner-trail', 'rhythm-craft', 'big-dream',
  'count-then-play',
] as const;
export const journeyById = (id: string | null) => catalog.find(journey => journey.id === id);
