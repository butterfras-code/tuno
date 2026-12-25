import type { UnoPose } from '../../../../../shared/ui/uno-pose.ts';
export function watchdog(
  stage: HTMLElement,
  reduced: MediaQueryList,
  /** The dog on watch. Uno unless given. */
  dog?: object,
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
