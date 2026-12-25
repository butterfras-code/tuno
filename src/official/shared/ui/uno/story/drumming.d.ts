export function drumming(draw?: (sticks: object) => string): {
  root: SVGSVGElement;
  strike(): void;
  hold(on: boolean): void;
  cancel(): void;
  dispose(): void;
};
