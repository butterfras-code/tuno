import type { LessonHost } from '../../shared/lesson.ts';

export interface Place {
  step: string;
  words: string;
  /** What the lesson points at. */
  show: readonly HTMLElement[];
  /** Gets the keyboard when the learner comes from the lower third. */
  focus?: HTMLElement;
  /** The learner can go on from here without doing anything. */
  next?: boolean;
}
/** A guide never presses anything and never counts presses. It looks at the app and says where the learner is, so any order,
 * any detour and any amount of time work. */
export interface Guide {
  /** What this device already knows, for things that would interrupt the lesson. The frame's own storage is empty. */
  remembered: Readonly<Record<string, string>>;
  /** Nothing until the app is there. */
  find(): Place | 'away' | 'done' | undefined;
  changed?(control: Element): void;
  next?(): void;
  /** Elsewhere, back to where the lesson happens. */
  back(host: LessonHost): void;
  words: { away: string; done: string };
}

const one = (selector: string) => document.querySelector<HTMLElement>(selector);
/** The app's own dialogs, open over everything. The hand on the pads is part of playing. */
const dialogs = () => [...document.querySelectorAll<HTMLDialogElement>('dialog:modal')];

function startPractice(): Guide {
  /** The sentence is as the learner wants it. */
  let fits = false;
  const menu = (name: string) => one(`.tug-who select[aria-label="${name}"]`);
  const resume = () => one('.practice-play:not([hidden]) .notes-pause:not([hidden]) button');
  return {
    // The warm-up is a lesson of its own. The next visit to the ordinary app still offers it.
    remembered: { 'tunotes:fingering-warm-up': 'seen' },
    words: { away: 'Look around if you like. The lesson waits here.', done: 'That’s it. You’re ready to practice.' },
    find() {
      const view = one('.practice-view'), verb = menu('Activity'), part = menu('Part'), start = one('.practice-view .start-split-main');
      if (!view || !verb || !part || !start) return undefined;
      const open = dialogs();
      if (view.hidden || view.dataset.activity !== 'practice' || !view.getClientRects().length) return 'away';
      if (view.dataset.screen === 'playing') {
        fits = true;
        if (Number(/^(\d+) correct/.exec(one('#practice-counts')?.textContent ?? '')?.[1]) > 0) return 'done';
        if (open.length) return open.every(dialog => dialog.matches('.hand-first')) ? { step: 'answer', words: 'First, place your fingers. The screen shows how.', show: [] } : 'away';
        if (resume()) return 'away';
        const method = one('.note-entry')?.dataset.inputMethod;
        return { step: 'answer', show: [one('.practice-play .staff-panel')!].filter(Boolean),
          words: method === 'names' ? 'Name this note.' : method === 'solfege' ? 'Name this note’s syllable.' : 'Play this note.' };
      }
      if (open.length || view.dataset.screen !== 'setup') return 'away';
      // Notes that cannot be answered this way keep Start waiting, and the app says why under the sentence.
      if (fits && !(start as HTMLButtonElement).disabled) return { step: 'start', words: 'Ready? Press Start Practice.', show: [start.parentElement!], focus: start };
      return { step: 'sentence', words: 'Change the sentence to match how you want to practice.', show: [verb.parentElement!], focus: verb, next: !(start as HTMLButtonElement).disabled };
    },
    // Another verb brings another menu beside it, so the sentence is not finished yet.
    changed(control) { if (control === menu('Part') || control === menu('Answer method')) fits = true; },
    next() { fits = true; },
    back(host) {
      for (const dialog of dialogs()) dialog.close();
      const practice = [...document.querySelectorAll<HTMLElement>('.focus-navigation button')][0];
      if (practice?.getAttribute('aria-pressed') === 'false') practice.click();
      if (one('.practice-view')?.dataset.screen === 'playing') resume()?.click();
      else host.back?.();
    },
  };
}

/** What each lesson looks for in its app. The catalog has its card. */
export const guides: Readonly<Record<string, () => Guide>> = { 'start-practice': startPractice };
