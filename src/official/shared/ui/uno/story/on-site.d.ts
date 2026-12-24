import type { BuddyMood } from '../../../../apps/rhythm-craft/construction-buddy.ts';
export function onSite(
  tool: string,
  helmet: string,
): { root: SVGSVGElement; mood(value: BuddyMood): void; dispose(): void };
