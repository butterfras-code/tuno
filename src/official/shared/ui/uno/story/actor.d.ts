export type Art = {
  root: SVGSVGElement;
  /** Looks the part up now. Keep it only until the next draw, or take it again in `mounted`. */
  part(name: string): SVGElement | null;
  draw(markup: string): void;
};
/**
 * Mounts a drawing and patches it. Every pose with the same `data-drawing` name needs the same elements,
 * order and attributes. A new name is mounted again. `mounted` runs now and after every remount.
 */
export function actor(markup: string, mounted?: (art: Art) => void): Art;
/** Told when a drawing has no name or changes shape under one. Tests replace `report` with a throw. */
export const faults: { report(message: string, drawing: string): void };
/** Calls `frame` while it answers true. Nothing runs while the page is hidden. */
export function ticker(
  node: Element,
  frame: (now: number) => boolean,
  gap?: number,
): { request(): void; dispose(): void };
