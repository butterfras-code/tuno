import type { Guard } from '../../storybook/contract.ts';
import type { UnoPose } from '../../../../../shared/ui/uno-pose.ts';
export function watchdog(
  stage: HTMLElement,
  reduced: MediaQueryList,
  /** The dog on watch. Uno unless given. */
  dog?: Guard,
  /** His drawing was replaced in place. Take any part you hold again. */
  redrawn?: () => void,
): {
  root: SVGSVGElement;
  head: SVGGElement;
  tail: SVGGElement;
  pose(value: UnoPose): void;
  bark(): void;
  muzzle(): DOMPoint | null;
  leave(): number;
  redraw(): void;
  dispose(): void;
};
