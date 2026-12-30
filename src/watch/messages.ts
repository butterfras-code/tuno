/** Everything the player and a frame say to each other. */
export type FromFrame =
  /** Set up and waiting behind the curtain. */
  | { watch: 'ready'; sound: boolean }
  | { watch: 'reached'; milestone: string }
  | { watch: 'done' }
  | { watch: 'failed'; reason: string; steps: string[] };
export interface ToFrame { watch: 'begin' | 'pause' | 'resume' | 'sound' | 'speed'; on?: boolean; rate?: number }
