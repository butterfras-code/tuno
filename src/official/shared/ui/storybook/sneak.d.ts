import type { Buddy } from '../../../../shared/theme/buddy.ts';
/** `faces` is -1 for a walk drawn toward the left of the screen and 1 for the right. */
export type Sneak = { faces: -1 | 1; stride: number; at(phase: number, run: number): string };
export const sneaks: Partial<Record<Buddy, Sneak>>;
