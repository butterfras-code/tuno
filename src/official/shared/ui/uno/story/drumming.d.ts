import type { Drummer } from '../../storybook/contract.ts';
export function drumming(draw?: Drummer): {
  root: SVGSVGElement;
  strike(): void;
  hold(on: boolean): void;
  cancel(): void;
  dispose(): void;
};
