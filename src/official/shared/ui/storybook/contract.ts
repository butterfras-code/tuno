// What every buddy can do, and what each one needs so the shared hosts can put them on screen.
// See docs/design/buddy-contract.md. Names and gaps live here. The drawings live with each buddy.
import type { Buddy } from '../../../../shared/theme/buddy.ts';
import type { NoteReward, UnoPose } from '../../../../shared/ui/uno-pose.ts';

/** The stock set, and the scene that performs each act. Every buddy should have all of it. */
export const stock = {
  sleep: 'companion',
  /** Sitting, awake. */
  rest: 'companion',
  /** Greeting, and listening while the student plays. */
  wag: 'companion',
  beg: 'companion',
  catch: 'companion',
  happy: 'companion',
  /** Head and neck only. The page turns his head about the companion's neck. */
  nod: 'companion',
  /** Living quietly between greetings on Show & Tail. */
  minute: 'companion',
  /** Keeping the beat in UnoMet. */
  beat: 'beat',
  drum: 'drum',
  /** The seven Rhythm Craft moods. */
  moods: 'foreman',
  watch: 'guard',
  bark: 'guard',
  bonk: 'guard',
  leave: 'guard',
} as const;
export type Scene = (typeof stock)[keyof typeof stock];
export type StockAct = keyof typeof stock;
export const stockActs = Object.keys(stock) as StockAct[];

/** Acts beyond the stock set. Most belong to one buddy, and a few may share petting. A screen asks for them and is ready for a no. */
export type Special = 'biscuit' | 'wiggle' | 'petting' | 'wrestle' | 'zoomies' | 'daydream' | 'highFive' | 'chestBump';
export const specials: Record<Buddy, readonly Special[]> = {
  // Catches a biscuit on his bed, shakes it, lies down with it and finishes it.
  Uno: ['biscuit'],
  // Wrestles his pig.
  Percy: ['wrestle'],
  // Mr. Wiggle Buttz, and leaning into a hand on his head.
  Trooper: ['wiggle', 'petting'],
  // Runs flat out round the whole screen, skids, and sits down as if nothing happened. Holds out for a second under a hand, then leans in.
  Daisy: ['zoomies', 'petting'],
  // Turns into a tiger, roars, and is himself again before he has finished.
  Ollie: ['daydream'],
  Squirrels: ['highFive', 'chestBump'],
};

/** Stock acts a buddy cannot do in Storybook yet. Take an act off this list when you draw it. */
export const gaps: Partial<Record<Buddy, readonly StockAct[]>> = {
  // Percy is still his Classic sprite in Yard Guard. He naps between visits on Show & Tail, which is not yet a quiet minute.
  Percy: ['minute', 'watch', 'bark', 'bonk', 'leave'],
  Ollie: ['minute'],
};
/** Acts with no place for this buddy. The Yard Guard pack has its own fixed cast. */
export const notApplicable: Partial<Record<Buddy, readonly StockAct[]>> = {
  Ollie: ['watch', 'bark', 'bonk', 'leave'],
  Squirrels: ['watch', 'bark', 'bonk', 'leave'],
};

/** Whether a buddy has this act in Storybook. */
export const can = (id: Buddy, act: StockAct | Special) =>
  act in stock
    ? ![...(gaps[id] ?? []), ...(notApplicable[id] ?? [])].includes(act as StockAct)
    : specials[id].includes(act as Special);

/** One table for each scene lists who performs it. A host looks a buddy up there and never asks for a name. */
export type Cast<Role> = Partial<Record<Buddy, Role>>;

/** A buddy's own joints at one moment. Only his own drawing can read it. */
export type Pose = { down: number; beg: number; blink: number; treat: number[]; flying?: boolean };
/** What the host asks for. Every time is in milliseconds. */
export interface Call {
  value: UnoPose | 'idle';
  /** Where he is now. A new act starts here, so nothing jumps. */
  from: Pose;
  duration: number;
  /** Set when the treat comes from the page, on the page's timing. */
  reward?: NoteReward;
  /** How long the treat flies, after `lead`, before it reaches his mouth. */
  contact: number;
  /** Time to get his paws up before a treat with no other warning. */
  lead: number;
  raised: number;
  /** No greeting on top of the pose. */
  quiet: boolean;
  /** There is time for the longer catch. */
  long?: boolean;
  tuner?: boolean;
  /** The last live tuner cue, so an interruption can start at the visible pose. */
  lean?: Lean;
  /** A treat he has already caught and may finish before he smiles. */
  carry?: { at: Performance['at']; end: number; offset: number };
}
/** One performance. It depends only on the time and where he started, so it can be asked again at any moment. */
export interface Performance {
  /** When the clock may stop. The host always draws this last moment. */
  end: number;
  /** When the treat reaches his mouth. */
  contact?: number;
  /** `flight` runs 0 to 1 while a treat is in the air, otherwise -1. */
  at(time: number): { pose: Pose; flight: number };
  /** A hand on him, at a point in the drawing, or null when it lifts. Answers whether he feels it. */
  touch?(point: DOMPoint | null, first?: boolean): boolean;
}
/** How the pitch leans, for a buddy facing the player. */
export interface Lean {
  /** From -50 to 50. Sharp tips his head to the right of the screen. */
  cents: number;
  /** Distinguishes a quiet microphone from a pitch exactly on target. */
  hearing?: boolean;
  /** 0 to 1: how pleased he is that it is in tune. */
  glad: number;
  /** 0 to 1: how much of this pose to show over what he is doing. */
  amount: number;
}
/** Tuner, tuNotes and Show & Tail. */
export interface Companion {
  /** Minimum interval between visual frames for a more expensive drawing. */
  frameGap?: number;
  FRAME: { practice: string; bed: string };
  /** Where a nod turns his head, in the head's own space. */
  NECK?: string;
  /** His own bed, when he does not use Uno's. */
  cushion?(opacity: number | string): string;
  /** He needs his bed to lie down. Where the page has none, as in tuNotes, he sits instead. */
  bedOnly?: boolean;
  /** The same buddy drawn for a page with no bed, when that is a different view: Daisy turns to face the music. */
  seated?: Companion;
  asleep: Pose;
  state(value: UnoPose | 'idle'): Pose;
  /** The still pose for reduced motion and result pictures. */
  shown(value: UnoPose | 'idle'): Pose;
  perform(call: Call): Performance;
  picture(pose: Pose, frame: string, cushion?: string): string;
  /** Listening in the Tuner, with his head tipped the way the pitch leans. Without it, the host tips his head as in a nod. */
  listen?(pose: Pose, lean: Lean): Pose;
  headMatrix(pose: Pose, root?: SVGSVGElement): DOMMatrix;
  biteMatrix(pose: Pose): DOMMatrix;
  /** Puts a flying treat between where it was thrown and his mouth. */
  aim(pose: Pose, flight: number, source?: DOMPoint): Pose;
  /** The starting point that would have the treat at `center` now. */
  origin(pose: Pose, flight: number, center: DOMPoint): DOMPoint;
}
/** UnoMet. The sound owns the time: fraction 0 is the beat and index counts beats. */
export type Beat = ((pulse?: {
  playing?: boolean;
  still?: boolean;
  index?: number;
  fraction?: number;
  mode?: 'bounce' | 'sides' | 'edges';
  /** Omitted in the middle of a bar and throughout free pulse. */
  barEdge?: 'first' | 'last';
  accent?: number;
  tap?: number;
  look?: number;
  dial?: number;
  blink?: number;
}) => string) & { frameGap?: number };
/** Uno234. Each stick is 1 when raised and 0 on the drum. */
export type Drummer = ((sticks?: { left?: number; right?: number; blink?: number }) => string) & { frameGap?: number };
/** Rhythm Craft. */
export interface Foreman {
  frameGap?: number;
  attitude(mood: string): Record<string, number | number[]>;
  /** How much he bounces in this mood, or 0. */
  lively(mood: string): number;
  /** How long a lively mood lasts, when it is not the usual two sways. */
  lasts?(mood: string): number;
  foreman(scene: {
    tool: string;
    helmet: string;
    pose?: object;
    mood?: string;
    bounce?: number;
    time?: number;
    blink?: number;
  }): string;
}
/** Yard Guard. The game says what happened and when. */
export interface Guard {
  guard(state?: {
    /** Milliseconds since each began, or -1. */
    bark?: number;
    bonk?: number;
    glad?: number;
    tired?: number;
    dizzy?: number;
    joy?: number;
    clock?: number;
    still?: boolean;
  }): string;
  /** Going home takes this long, and `leaves` draws it: one drawing hands over to the other. Without them he slides away. */
  GONE?: number;
  leaves?(ms: number, clock?: number): { seated: string; moving: string; over: number; under: number };
}
