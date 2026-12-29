export type SquirrelAct =
  | 'idle' | 'listen' | 'pitch' | 'agree' | 'highFive' | 'chestBump' | 'rest' | 'sleep' | 'expectant' | 'skeptical' | 'concern' | 'delight'
  | 'beat' | 'tap' | 'mischief' | 'startle' | 'broadcast' | 'guard' | 'throw' | 'front' | 'profile' | 'threeQuarter';
export interface SquirrelOptions {
  family?: 'storybook' | 'classic';
  who?: 'pair' | 'steph' | 'carl';
  crop?: 'full' | 'portrait' | 'icon';
  act?: SquirrelAct;
  /** Milliseconds since the act began. */
  time?: number;
  /** One storytelling pose instead of motion. */
  still?: boolean;
  /** -50 to 50, for `pitch`. */
  cents?: number;
  /** 0 on the beat, up to 1, for `beat`. */
  fraction?: number;
  /** 0 to 1, where 1 is the downbeat. */
  accent?: number;
  index?: number;
  mode?: 'bounce' | 'sides';
  /** 0 to 1, how strongly a tap shows on top of the act. */
  tap?: number;
  /** 0 to 1, how much they glance at each other on top of the act. */
  look?: number;
  speaker?: 'steph' | 'carl' | 'both' | 'none';
  /** How a `broadcast` feels. Left out, they are simply on the air. */
  mood?: 'protest' | 'cheer' | 'dry';
  headphones?: boolean;
  construction?: boolean;
  /** Black line on white, for coloring pages. */
  ink?: boolean;
  /** Starts every id in the drawing. Default 'squirrels-'. */
  prefix?: string;
}
export type Point = [number, number];
export interface SquirrelAnchors {
  mouth: Point; nose: Point; crown: Point; near: Point; far: Point; chest: Point; hip: Point; tail: Point;
}
/** A complete SVG for one moment. */
export function squirrels(options?: SquirrelOptions): string;
/** The same moment's landmarks, in the drawing's own units. `near` and `far` are palms. */
export function anchors(options?: SquirrelOptions): Partial<Record<'steph' | 'carl', SquirrelAnchors>>;
/** The drawing and its landmarks together, for a host that needs both on each frame. */
export function moment(options?: SquirrelOptions): { svg: string; anchors: Partial<Record<'steph' | 'carl', SquirrelAnchors>> };
export const durations: Readonly<Record<SquirrelAct, number>>;
