export type UnoPose = 'sleep' | 'rest' | 'wag' | 'beg' | 'catch' | 'happy';

/** Optional visual timing for a catch. Preview brings its own toy instead of a score marker. */
export interface NoteReward { duration: number; marker?: HTMLElement }

/** Placement in fractions of the drawing's frame. Optional reaches keep the
 * silhouette inside a panel and away from the dial's printed cent labels. */
export interface BuddySeat {
  head: [number, number];
  ground: [number, number];
  rise: number;
  awake: number;
  asleep: number;
  reach?: number;
  labelReach?: number;
  /** Fraction of the dial radius to leave clear around the pivot, under the drawing. */
  needleInset?: number;
}
