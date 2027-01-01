import type { Buddy } from '../../../shared/theme/buddy.ts';
import { getTheme } from '../../../shared/theme/state.ts';
import { sneaks } from './storybook/sneak.js';
import { actor } from './uno/story/actor.js';

export type Walker = {
  node: Element;
  /** The way the drawing faces: -1 is the left of the screen. */
  faces: -1 | 1;
  /** Floor covered by one stride, in widths of the drawing. */
  stride: number;
  draw: (phase: number, run: number) => void;
};
/** A buddy on tiptoe, or nothing for one with no walk of his own in the look showing now. He fades in and out instead. */
export function sneak(id: Buddy): Walker | undefined {
  const walk = getTheme() === 'classic' ? undefined : sneaks[id];
  if (!walk) return;
  const art = actor(walk.at(0, 0));
  return { node: art.root, faces: walk.faces, stride: walk.stride, draw: (phase, run) => art.draw(walk.at(phase, run)) };
}
