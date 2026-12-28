import { strips } from './strips.ts';

export const sheet = '/rhythm/dig.webp';
/** Seconds within the approved films. Null selects the seated still. The next tile leaves Percy alone. */
export function tile(role: keyof typeof strips, seconds: number | null, away = false) {
  const { top, width, height, count, fps, columns } = strips[role];
  let time = seconds ?? 0;
  if (role === 'left' || role === 'right') {
    const period = role === 'left' ? .7 : .84, end = role === 'left' ? 2.8 : 2.52;
    time %= 3.5;
    time = time < end ? time % period : period + time - end;
  }
  const i = seconds === null ? count + Number(away && role === 'pair') : Math.floor(time * fps) % count;
  return { x: i % columns * width, y: top + Math.floor(i / columns) * height, width, height };
}
