import type { NoteReward, UnoPose } from '../../../../shared/ui/uno-pose.ts';
export function portraitUno(flat: boolean, crop?: boolean, sleep?: boolean): string;
export function rig(
  flat: boolean,
  onBed?: boolean,
  initial?: object,
  area?: string,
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
): {
  art: ReturnType<typeof rig>;
  play(value: UnoPose, instant?: boolean, reward?: NoteReward, elapsed?: number, point?: DOMPoint): void;
  mouth(): DOMPoint;
  theme(flat: boolean): void;
  dispose(): void;
};
