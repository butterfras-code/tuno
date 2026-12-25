import type { BuddyMood } from '../../../../apps/rhythm-craft/construction-buddy.ts';
export function onSite(
  tool: string,
  helmet: string,
  /** The dog on site. Uno unless given. */
  dog?: object,
): { root: SVGSVGElement; mood(value: BuddyMood): void; dispose(): void };
