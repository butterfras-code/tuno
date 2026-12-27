import type { Companion, Lean } from '../storybook/contract.ts';
import type { NoteReward, UnoPose } from '../../../../shared/ui/uno-pose.ts';
export function portraitUno(flat: boolean, crop?: boolean, sleep?: boolean): string;
/** The Classic drawing. Storybook poses live in `story/`. */
export function rig(
  onBed?: boolean,
  initial?: object,
  view?: string,
): {
  root: SVGSVGElement;
  head: SVGGElement;
  tail: SVGGElement;
  part(name: string): SVGGElement;
  draw(pose: object): void;
};
export function performer(
  stage: HTMLElement,
  flat: boolean,
  reduced: MediaQueryList,
  onBed: boolean,
  tuner?: boolean,
  /** The dog who performs. Uno unless given. */
  story?: Companion,
  /** A Storybook drawing was replaced in place. Take any part you hold again. */
  redrawn?: () => void,
): {
  touch(point: { x: number; y: number } | null, first?: boolean): boolean;
  /** Tips his head with the pitch. False when this drawing has no listening pose. */
  lean(value?: Lean): boolean;
  art: ReturnType<typeof rig>;
  /** Milliseconds this act has left, or Infinity. */
  readonly lasts: number;
  play(
    value: UnoPose | 'idle',
    instant?: boolean,
    reward?: NoteReward,
    elapsed?: number,
    point?: DOMPoint,
  ): void;
  mouth(): DOMPoint;
  theme(flat: boolean): void;
  dispose(): void;
};
