import type { Beat } from '../../storybook/contract.ts';
/** Draws any buddy keeping the beat. Uno in Storybook unless given. */
export function metronome(draw?: Beat): {
  root: SVGSVGElement;
  tap(): void;
  dispose(): void;
  look(active: boolean, angle: number): void;
  accent(amount: number): void;
  pulse(
    angle: number,
    playing: boolean,
    index: number | null,
    mode: 'bounce' | 'sides' | 'edges',
    fraction: number,
    barEdge?: 'first' | 'last',
  ): void;
  reset(): void;
};
