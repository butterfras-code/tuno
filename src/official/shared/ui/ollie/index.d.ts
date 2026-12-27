export function onStage(slot: SVGGElement): {
  play(now: { on: boolean; pose: Record<string, number>; mouth: number }): void;
};
export function sleepingOllie(flat: boolean): string;
export function ollie(flat: boolean): {
  root: SVGSVGElement;
  parts: Map<string, SVGGElement>;
  part(key: string): SVGGElement;
  id(key: string): SVGGraphicsElement;
  animate(
    stage: HTMLElement,
    reduced: MediaQueryList,
    land?: (point: { x: number; y: number }) => void,
  ): {
    draw(
      t: number,
      angle: number,
      opening: number,
      smile: number,
      gaze: number,
      phase: number,
    ): void;
    pulse(
      playing: boolean,
      mode: string,
      index: number,
      fraction: number,
    ): void;
    tap(): void;
    look(value: number): void;
    accent(value: number): void;
    lean(degrees: number): void;
    stop(): void;
  };
};
