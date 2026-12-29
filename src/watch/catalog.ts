import { companionNames, community, names } from '../shared/brand/names.ts';

/** Every demonstration, as data. The scripts live in ./journeys. The filmstrip, the playlists, the browser checks, the
 * thumbnails and docs/watch-inventory.md all read this list. See docs/watch.md#add-a-journey. */
export const areas = {
  /** `page` is the ordinary app, where checks perform a journey. `frame` is its isolated copy for Watch. */
  notes: { name: names.tunotes, page: '/notes/', frame: '/watch/notes/' },
  board: { name: names.board, page: '/board/', frame: '/watch/stage/' },
  rhythm: { name: names.rhythm, page: '/rhythm/', frame: '/watch/rhythm/' },
} as const;
export type Area = keyof typeof areas;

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
  /** In the Grand Tour. Explore and Showcase play the whole catalog. */
  tour: boolean;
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

export const catalog: readonly Journey[] = [
  {
    id: 'chromatic-tug', area: 'notes', title: 'Chromatic Tug', about: 'Pull the rope to choose the notes, then play them.',
    tour: true, sound: true, patience: 60_000, replayOnTurn: true,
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
    id: 'note-names', area: 'notes', title: 'Note names', about: 'Read the staff and name each note. Three in a row earns a treat.',
    tour: true, sound: true, patience: 45_000,
    variants: [{ id: 'treble', seed: 3, settings: { part: 'Treble clef', method: 'Note names', activity: 'Practice' } }],
    milestones: [{ id: 'first-answer' }, { id: 'miss' }, { id: 'recovered' }, { id: 'finished' }],
    thumbnail: 'first-answer', viewports: ['chromebook', 'phone', 'phone-landscape'],
  },
  {
    id: 'trumpet-warm-up', area: 'notes', title: 'B♭ trumpet', about: 'Four notes to settle the hand on the valves.',
    tour: true, sound: false, patience: 30_000, replayOnTurn: true,
    variants: [{ id: 'first-notes', seed: 1, settings: { instrument: 'B♭ Trumpet' } }],
    milestones: [{ id: 'first-valve' }, { id: 'two-valves' }, { id: 'open', caption: 'Lift everything for Open' }, { id: 'finished' }],
    thumbnail: 'two-valves', viewports: ['chromebook', 'phone', 'phone-landscape'],
  },
  {
    id: 'bass-fixed-do', area: 'notes', title: 'Bass Fixed Do', about: 'The same practice with syllables, a lower clef and a shorter range.',
    tour: false, sound: true, patience: 45_000,
    variants: [{ id: 'bass-lines', seed: 7, settings: { part: 'Bass clef', preset: 'Lines bass clef, no key signature, G 2 to A 3', method: 'Fixed do', activity: 'Practice' } }],
    milestones: [{ id: 'first-answer' }, { id: 'miss' }, { id: 'recovered' }, { id: 'finished' }],
    thumbnail: 'first-answer', viewports: ['chromebook', 'phone'],
  },
  {
    id: 'piano-challenge', area: 'notes', title: 'Piano Challenge', about: 'Ten correct on the piano keys. A miss costs the streak and nothing else.',
    tour: true, sound: true, patience: 45_000,
    variants: [{ id: 'spaces', seed: 9, settings: { part: 'Treble clef', preset: 'Spaces treble clef, no key signature, F 4 to E 5', method: 'Piano keys', activity: 'Challenge' } }],
    milestones: [{ id: 'first-answer' }, { id: 'miss' }, { id: 'recovered', caption: 'Miss one, keep going' }, { id: 'finished' }],
    thumbnail: 'first-answer', viewports: ['chromebook', 'phone', 'phone-landscape'],
  },
  {
    id: 'big-dream', area: 'board', title: community ? 'A big cheer' : `${companionNames.Ollie}’s big dream`,
    about: community ? 'The celebration a teacher can call for the whole class.' : `For a moment, ${companionNames.Ollie} is a tiger.`,
    tour: true, interstitial: true, storybook: true, sound: true, patience: 25_000,
    // Buddies take turns at this, and the seed gives him the first one.
    variants: [{ id: 'super', seed: 36, settings: {} }],
    milestones: [{ id: 'roar' }, { id: 'message' }, { id: 'finished' }],
    thumbnail: 'roar', viewports: ['chromebook', 'phone'],
  },
  {
    id: 'count-then-play', area: 'rhythm', title: 'Count, then play', about: 'Write the counts under a rhythm, then tap the same one in time.',
    tour: true, sound: true, beat: true, patience: 60_000,
    variants: [{ id: 'first-layer', seed: 2, settings: {} }, { id: 'another-rhythm', seed: 13, settings: {} }],
    milestones: [{ id: 'counted' }, { id: 'checked' }, { id: 'counting-in', caption: 'Now play the same rhythm' }, { id: 'played' }],
    thumbnail: 'checked', viewports: ['chromebook', 'phone', 'phone-landscape'],
  },
];
export const journeyById = (id: string | null) => catalog.find(journey => journey.id === id);
