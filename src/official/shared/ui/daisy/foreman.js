// Rhythm Craft's foreman. The hat sits between her ears, and the tool goes through her lips.
import { full } from '../storybook/napper.js';
import { f1 } from './ink.js';
import { daisy } from './figure.js';

export const FORE = [-196, 4, 800, 874];
// Both are placed in her head's own space.
const hat = (art, dy = 0, turn = 0) => `<g transform="translate(${f1(392 + 0.2 * dy)} ${f1(528 + dy)}) rotate(${(9 + turn).toFixed(2)}) scale(1.92 1.6)">${art}</g>`;
const grip = (art, turn = 0) => `<g id="daisy-tool" transform="translate(196 1094) rotate(${(9 + turn).toFixed(2)}) scale(-2.15 2.15)">${art}</g>`;
const plain = { gaze: [-3, 0], head: [0, 0, 0], ear: 0, brow: 2, blink: 0 };
const moods = {
  focused: { gaze: [-4, 6], head: [-4, 14, -5], ear: -3, brow: 0 },
  anticipate: { gaze: [-3, -5], head: [-3, -10, 2], ear: 8, brow: 6 },
  encourage: { gaze: [-1, 0], head: [0, 0, 9], ear: 4, brow: 4 },
  happy: { gaze: [-1, 0], head: [0, -5, 3], ear: -6, brow: 3 },
  excited: { gaze: [-2, -1], head: [0, -12, 4], ear: 7, brow: 5 },
  celebrate: { gaze: [-1, 0], head: [0, -10, 5], ear: -4, brow: 4 },
};
export const attitude = (mood) => ({ ...plain, ...moods[mood] });
export const lively = (mood) => ({ excited: 1, celebrate: 1.3, happy: 0.6 })[mood] ?? 0;

export function foreman({ tool, helmet, pose = plain, bounce = 0, time = 0, blink = 0 }) {
  const sway = bounce * Math.sin(time * 0.0075),
    up = Math.abs(sway),
    [x, y, turn] = pose.head;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" data-drawing="daisy/foreman" viewBox="${FORE.join(' ')}" role="img"><title>Foreman Daisy</title><g stroke-linejoin="round" stroke-linecap="round">` +
    daisy(
      full({
        gaze: pose.gaze,
        head: [x + 5 * sway, y - 14 * up, turn + 4 * sway],
        ear: pose.ear - 6 * up,
        brow: pose.brow,
        blink: Math.max(pose.blink, blink),
        mouth: 0.3,
        swing: 9 * sway,
        breath: 0.4 * up,
      }),
      // The hat lags her skull a touch, so it sits on her.
      { left: true, hat: hat(helmet, 10 * up, -2 * sway), held: grip(tool, 3 * sway) },
    ) +
    '</g></svg>'
  );
}
