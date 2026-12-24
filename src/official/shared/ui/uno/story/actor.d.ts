/** Mounts one drawing and patches it. Every frame needs the same elements in the same order. */
export function actor(markup: string): {
  root: SVGSVGElement;
  part(name: string): SVGElement | null;
  draw(markup: string): void;
};
/** Calls `frame` while it answers true. Nothing runs while the page is hidden. */
export function ticker(
  node: Element,
  frame: (now: number) => boolean,
  gap?: number,
): { request(): void; dispose(): void };
