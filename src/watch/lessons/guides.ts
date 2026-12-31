import { PREFERENCES_KEY } from '../../shared/audio/click-preferences.ts';
import type { LessonHost } from '../../shared/lesson.ts';
import type { Musician } from '../frame/musician.ts';

export interface Place {
  step: string;
  words: string;
  /** What the lesson points at. */
  show: readonly HTMLElement[];
  /** Gets the keyboard when the learner comes from the lower third. */
  focus?: HTMLElement;
  /** The learner can go on from here without doing anything. */
  next?: boolean;
  /** Simulated player offset in cents when the lower-third pitch control is shown. */
  pitch?: number;
  /** Recheck after this many ms for progress that does not mutate attributes. */
  poll?: number;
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
  pitch?(cents: number): void;
  /** Elsewhere, back to where the lesson happens. */
  back(host: LessonHost): void;
  /** Whether “Keep practicing” carries the learner's setup link. Defaults to true. */
  keepSetup?: boolean;
  /** Optional cleanup when the lesson finishes. */
  finish?(): void;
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

const TUNER_NOTE = 466.16, START_CENTS = 36, MIN_CENTS = -45, MAX_CENTS = 45;
const centsHz = (cents: number) => TUNER_NOTE * 2 ** (cents / 1200);

function tuneOneNote(player?: Musician): Guide {
  let cents = START_CENTS, moved = false, sounding = false;
  const play = (ms = 0) => { player?.glide(centsHz(cents), ms); sounding = true; };
  const hush = () => { if (!sounding) return; player?.rest(); sounding = false; };
  return {
    // Open directly on the sidewalk trail without touching the visitor's saved preferences.
    remembered: { [PREFERENCES_KEY]: JSON.stringify({ focus: 'tuner', tunerView: 'trail', showUno: true }) },
    keepSetup: false,
    words: { away: 'Look around if you like. The lesson waits here.', done: 'That’s it. You brought the note in tune.' },
    find() {
      const view = one('#view-tuner'), stage = one('.tuner-stage'), mic = one('.tuner-mic');
      if (!view || !stage || !mic) return undefined;
      if (dialogs().length || view.hidden || !view.getClientRects().length) { hush(); return 'away'; }
      const live = stage.hasAttribute('data-live') || mic.getAttribute('aria-pressed') === 'true';
      const wake = one('.wake-uno-button');
      const start = mic.getClientRects().length ? mic : wake && wake.getClientRects().length ? wake : mic;
      if (!live) { hush(); return { step: 'start', words: 'Start the tuner. No microphone is on.', show: [start], focus: start }; }
      if (!sounding) play(0);
      const tuned = stage.dataset.tuned === 'true';
      const hold = one('.hold-progress') as HTMLProgressElement | null;
      if (moved && tuned && (hold?.value ?? 0) >= 1) { hush(); return 'done'; }
      if (moved && tuned) return { step: 'hold', words: 'Hold it steady.', show: [], pitch: cents, poll: 120 };
      return { step: 'tune', words: 'Bring the note in tune.', show: [], pitch: cents };
    },
    pitch(next) {
      const clamped = Math.max(MIN_CENTS, Math.min(MAX_CENTS, Math.round(next)));
      if (clamped === cents) return;
      cents = clamped;
      moved = true;
      if (sounding) play(90);
    },
    back() {
      for (const dialog of dialogs()) dialog.close();
      for (const popup of document.querySelectorAll<HTMLElement>(':popover-open')) popup.hidePopover();
      const tuner = one('.focus-navigation a[aria-controls="view-tuner"]');
      if (tuner && tuner.getAttribute('aria-current') !== 'page') tuner.click();
    },
  };
}

const START_TEMPO = 96;

function setYourBeat(): Guide {
  let lastTempo = START_TEMPO, settledAt = 0, lastBeat = '', beats = 0;
  return {
    remembered: { [PREFERENCES_KEY]: JSON.stringify({ focus: 'metronome', tempo: START_TEMPO, meter: 'free', numbered: false, showUno: true }) },
    words: { away: 'Look around if you like. The lesson waits here.', done: 'That’s it. Your beat is set.' },
    find() {
      const view = one('#view-metronome'), play = one('.metronome-play'), controls = one('.tempo-controls'), tempoField = one('#view-metronome .tempo-input') as HTMLInputElement | null;
      if (!view || !play || !controls || !tempoField) return undefined;
      if (dialogs().length || view.hidden || !view.getClientRects().length) return 'away';
      const playing = play.getAttribute('aria-pressed') === 'true';
      const tempo = Number(tempoField.value) || START_TEMPO;
      if (!playing) { beats = 0; settledAt = 0; lastBeat = ''; return { step: 'start', words: 'Start the beat.', show: [play], focus: play }; }
      if (tempo === START_TEMPO) { lastTempo = tempo; beats = 0; settledAt = 0; lastBeat = ''; return { step: 'speed', words: 'Change the speed.', show: [controls], focus: one('.tempo-controls button') ?? tempoField }; }
      const now = performance.now();
      const beat = one('#view-metronome .pet-tempo')?.dataset.beat || one('#current-beat')?.textContent || '';
      if (tempo !== lastTempo || !settledAt) { lastTempo = tempo; settledAt = now; lastBeat = beat; beats = 0; }
      else if (beat && beat !== lastBeat) { lastBeat = beat; beats++; }
      const elapsed = now - settledAt;
      if ((beats >= 2 && elapsed >= 1200) || (beats >= 1 && elapsed >= 2200)) return 'done';
      return { step: 'beat', words: 'Hear or see the new speed.', show: [], poll: 120 };
    },
    finish() { window.dispatchEvent(new Event('class-pause')); },
    back() {
      for (const dialog of dialogs()) dialog.close();
      for (const popup of document.querySelectorAll<HTMLElement>(':popover-open')) popup.hidePopover();
      const metronome = one('.focus-navigation a[aria-controls="view-metronome"]');
      if (metronome && metronome.getAttribute('aria-current') !== 'page') metronome.click();
    },
  };
}

/** What each lesson looks for in its app. The catalog has its card. */
export const guides: Readonly<Record<string, (player?: Musician) => Guide>> = {
  'start-practice': startPractice,
  'tune-one-note': tuneOneNote,
  'set-your-beat': setYourBeat,
};
