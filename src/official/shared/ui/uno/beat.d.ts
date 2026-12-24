export function beatUno(flat: boolean): {
  root: SVGSVGElement;
  /** Classic nods a wrapper. Storybook bends his neck itself. */
  nod?: SVGGElement;
  tap?(): void;
  dispose?(): void;
  look(active: boolean, angle: number): void;
  accent(amount: number): void;
  pulse(
    angle: number,
    playing: boolean,
    index: number | null,
    mode: 'bounce' | 'sides' | 'edges',
    fraction: number,
  ): void;
  reset(): void;
};
