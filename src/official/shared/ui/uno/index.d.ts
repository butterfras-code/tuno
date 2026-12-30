import type { Companion, Lean } from '../storybook/contract.ts';
import type { NoteReward, UnoPose } from '../../../../shared/ui/uno-pose.ts';
/** Storybook. Classic portraits come from ../classic-pack. */
export function portraitUno(crop?: boolean, sleep?: boolean): string;
export function performer(
  stage: HTMLElement,
  flat: boolean,
  reduced: MediaQueryList,
  onBed: boolean,
  tuner?: boolean,
  /** The buddy who performs, in each look that has a live drawing. */
  cast?: { classic?: Companion; story?: Companion },
  /** A drawing was replaced in place. Take any part you hold again. */
  redrawn?: () => void,
): {
  touch(point: { x: number; y: number } | null, first?: boolean): boolean;
  /** Tips his head with the pitch. False when this drawing has no listening pose. */
  lean(value?: Lean): boolean;
  art: { root: SVGSVGElement; readonly head: SVGGElement; readonly tail: SVGGElement; part(name: string): SVGGElement };
  /** Milliseconds this act has left, or Infinity. */
  readonly lasts: number;
  play(
    value: UnoPose | 'idle',
    instant?: boolean,
    reward?: NoteReward,
    elapsed?: number,
    point?: DOMPoint,
  ): void;
  mouth(space?: 'head' | 'stage'): DOMPoint;
  theme(flat: boolean): void;
  dispose(): void;
};
