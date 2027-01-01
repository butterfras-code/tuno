/** Everything the player and a frame say to each other. */
export type FromFrame =
  /** Playing towards the opening position. */
  | { watch: 'preparing' }
  /** Set up and waiting behind the curtain. */
  | { watch: 'ready'; sound: boolean }
  | { watch: 'reached'; milestone: string }
  | { watch: 'done' }
  | { watch: 'failed'; reason: string; steps: string[] };
export interface ToFrame { watch: 'begin' | 'pause' | 'resume' | 'sound' | 'speed'; on?: boolean; rate?: number }

/** A lesson and its page. Nobody is hurried: there is no patience here, and only the learner moves things along. */
export type FromLesson =
  | { lesson: 'ready' }
  | { lesson: 'sounding' }
  /** The learner tapped, clicked or typed inside the app. */
  | { lesson: 'touched' }
  /** Where the learner is now, in the words of the lower third. Away is anywhere that the lesson does not need. */
  | { lesson: 'at'; step: string; words: string; away?: boolean; next?: boolean; pitch?: number }
  /** It is learned. `setup` is an address of the app with the learner's own setup, if it could make one. */
  | { lesson: 'done'; words: string; setup?: string }
  | { lesson: 'failed'; reason: string };
/** `focus` puts the learner's keyboard at the step, `next` goes on without a change, `back` returns from elsewhere, `pitch` adjusts the practice player, and `sound` sets the master mute inside the frame. */
export type ToLesson =
  | { lesson: 'focus' | 'next' | 'back' }
  | { lesson: 'pitch'; cents: number }
  | { lesson: 'sound'; on: boolean };
