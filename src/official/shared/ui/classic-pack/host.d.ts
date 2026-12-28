import type { Beat, Companion, Guard } from '../storybook/contract.ts';
export interface Figure {
  /** Where every joint is at second t of the 14-second film. */
  channels(t: number): Record<string, number>;
  figure(channels: Record<string, number>): string;
  headPlace(channels: Record<string, number>): number[];
  LIPS: number[];
  NECK: number[];
}
export function classic(id: string, art: Figure): {
  companion: Companion;
  beat: Beat;
  guard: Guard['guard'];
  portrait(crop?: string): string;
  nap(): string;
};
