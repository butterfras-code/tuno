export function beatUno(flat: boolean): {
  root: SVGSVGElement;
  nod: SVGGElement;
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
