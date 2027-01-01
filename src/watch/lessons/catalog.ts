import { names } from '../../shared/brand/names.ts';
import { areas, type Area } from '../areas.ts';

export interface Lesson {
  /** Permanent: it is in links. */
  id: string;
  area: Area;
  title: string;
  /** One line for its card: what you will do. */
  about: string;
  /** The ordered step keys shown in the lower third count. */
  steps: readonly string[];
  /** Where “Keep practicing” goes if the learner's own setup cannot come along. */
  otherwise: string;
  /** Shown only while Chromatic Tug is open. */
  needsTug?: boolean;
  /** Gives the frame a simulated player with no microphone. */
  musician?: boolean;
}

/** Every lesson, as data. Someone does a lesson and nobody presses for them, so a lesson is never a journey: it is not in the
 * catalog that the Tour, Explore and the Showcase play from. What it looks for in the app is in its guide: see ./guides.ts
 * and docs/watch.md#lessons. */
export const lessons: readonly Lesson[] = [
  {
    id: 'start-practice', area: 'notes', title: `Start ${names.tunotes} practice`, about: 'Make the sentence yours, then start practicing.',
    steps: ['sentence', 'start', 'answer'], otherwise: areas.notes.page, needsTug: true,
  },
  {
    id: 'tune-one-note', area: 'tune', title: 'Tune one note', about: 'Start the tuner and bring a held note in tune.',
    steps: ['start', 'tune', 'hold'], otherwise: areas.tune.page, musician: true,
  },
  {
    id: 'set-your-beat', area: 'tune', title: 'Set your beat', about: 'Start the metronome and set the speed you need.',
    steps: ['start', 'speed', 'beat'], otherwise: '/tempo/',
  },
];
export const lessonById = (id: string | null) => lessons.find(lesson => lesson.id === id);
