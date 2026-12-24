export function drumming(): {
  root: SVGSVGElement;
  strike(): void;
  hold(on: boolean): void;
  cancel(): void;
  dispose(): void;
};
