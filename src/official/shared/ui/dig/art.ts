import { strips } from './strips.ts';

export const sheet = '/rhythm/dig.webp';
/** Seconds within the approved films. The last tile of each strip is the reduced-motion still. */
export function tile(role: keyof typeof strips, seconds: number | null) {
  const { top, width, height, count, fps, columns } = strips[role];
  let time = seconds ?? 0;
  if (role === 'left' || role === 'right') {
    const period = role === 'left' ? .7 : .84, end = role === 'left' ? 2.8 : 2.52;
    time %= 3.5;
    time = time < end ? time % period : period + time - end;
  }
  const i = seconds === null ? count : Math.floor(time * fps) % count;
  return { x: i % columns * width, y: top + Math.floor(i / columns) * height, width, height };
}
