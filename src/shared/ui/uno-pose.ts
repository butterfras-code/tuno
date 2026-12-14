export type UnoPose = 'sleep' | 'rest' | 'wag' | 'beg' | 'catch' | 'happy';

/** Optional visual timing for a catch. Preview brings its own toy instead of a score marker. */
export interface NoteReward { duration: number; marker?: HTMLElement }
