export type SquirrelAct =
  | 'idle' | 'listen' | 'pitch' | 'agree' | 'highFive' | 'chestBump' | 'rest' | 'sleep' | 'expectant' | 'skeptical' | 'concern' | 'delight'
  | 'beat' | 'tap' | 'mischief' | 'startle' | 'broadcast' | 'guard' | 'throw' | 'front' | 'profile' | 'threeQuarter';
export type SquirrelMood = 'protest' | 'cheer' | 'dry' | 'asleep' | 'startled' | 'skeptical' | 'sly' | 'hopeful' | 'down';
export interface SquirrelOptions {
  family?: 'storybook' | 'classic';
  who?: 'pair' | 'steph' | 'carl';
  crop?: 'full' | 'portrait' | 'icon';
  act?: SquirrelAct;
  /** Milliseconds since the act began. */
  time?: number;
  /** One storytelling pose instead of motion. */
  still?: boolean;
  /** Blend out of a single interrupted frame. No host timers or earlier performances are retained. */
  transition?: { from: SquirrelFrame; progress: number };
  /** Keep the chest bump’s leaf layers mounted during its opening nod. */
  jumpLayers?: boolean;
  /** Keep the paws and hat rests planted while the faces act. */
  working?: 'crew' | 'drum';
  /** Follow the needle together with just the two heads in frame. */
  huddle?: boolean;
  /** Frame both players beside the tempo controls. */
  metronome?: boolean;
  /** A blink supplied by a host when holding a pose. */
  blink?: number;
  /** -50 to 50, for `pitch`. */
  cents?: number;
  /** 0 on the beat, up to 1, for `beat`. */
  fraction?: number;
  /** The first or last beat of a measured bar. Free pulse has neither. */
  barEdge?: 'first' | 'last';
  /** 0 to 1, the current strength of the accent gesture. */
  accent?: number;
  index?: number;
  mode?: 'bounce' | 'sides';
  /** 0 to 1, how strongly a tap shows on top of the act. */
  tap?: number;
  /** 0 to 1, how much they glance toward the dial on top of the act. */
  look?: number;
  dial?: number;
  speaker?: 'steph' | 'carl' | 'both' | 'none';
  /** 0 to 1, how far the speaker’s mouth is open in a `broadcast`. Left out, it talks on its own. */
  mouth?: number;
  /** How a `broadcast` feels, to both of them or to each. Left out, they are simply on the air. */
  mood?: SquirrelMood | '' | Partial<Record<'steph' | 'carl', SquirrelMood | ''>>;
  headphones?: boolean;
  construction?: boolean;
  /** Black line on white, for coloring pages. */
  ink?: boolean;
  /** Starts every id in the drawing. Default 'squirrels-'. */
  prefix?: string;
}
export type Point = [number, number];
export function grip(who: 'steph' | 'carl', center: Point, angle: number): string;
export type SquirrelFrame = Readonly<Record<'steph' | 'carl', object>>;
export function sample(options: SquirrelOptions): SquirrelFrame;
export interface SquirrelAnchors {
  mouth: Point; nose: Point; crown: Point; near: Point; far: Point; chest: Point; hip: Point; tail: Point;
}
/** A complete SVG for one moment. */
export function squirrels(options?: SquirrelOptions): string;
/** The same moment's landmarks, in the drawing's own units. `near` and `far` are palms. */
export function anchors(options?: SquirrelOptions): Partial<Record<'steph' | 'carl', SquirrelAnchors>>;
/** The drawing and its landmarks together, for a host that needs both on each frame. */
export function moment(options?: SquirrelOptions): { svg: string; anchors: Partial<Record<'steph' | 'carl', SquirrelAnchors>> };
export const prize: string;
export const durations: Readonly<Record<SquirrelAct, number>>;
export function coverPortrait(who: 'steph' | 'carl', options: SquirrelOptions, expression?: {
  gaze?: Point; brows?: Point; tilts?: Point; lids?: Point; ears?: Point;
  open?: number; smile?: number; pupil?: number;
}): string;
