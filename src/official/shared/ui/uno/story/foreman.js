// Rhythm Craft's foreman. Hard hat over both ears, tool held between jaw and lip.
import { uno, smooth } from './figure.js';
export const FORE = '-60 -120 760 830';
export const hat = (art, u, dx = 0, dy = 0, rot = 0) =>
  `<g id="uno-hat" transform="translate(${(-2 + 20 * u + dx).toFixed(1)} ${(-122 + dy).toFixed(1)}) rotate(${(2 + rot).toFixed(2)}) scale(1.36 1.1)">${art}</g>`;
export const held = (art, u, dx = 0, dy = 0, rot = 0) =>
  `<g id="uno-tool" transform="translate(${(18 - 150 * u + dx).toFixed(1)} ${(158 + 30 * u + dy).toFixed(1)}) rotate(${(5 + rot).toFixed(2)}) scale(1.3)">${art}</g>`;
const M = {
  idle: {},
  focused: { turn: 0.2, head: 5, gaze: [2, 9], headY: 12, browL: -2, browR: -1 },
  anticipate: { headY: -12, browL: 7, browR: 9, gaze: [0, -7], earL: -6, earR: -6, headX: 4 },
  encourage: { head: -9, browL: 8, browR: 3, turn: 0.1 },
  happy: { headY: -6, browL: 6, browR: 7, blink: 0, head: 3 },
  excited: { headY: -16, browL: 9, browR: 10, earL: 7, earR: -7 },
  celebrate: { headY: -18, blink: 1, browL: 8, browR: 9, earL: 8, earR: -8, head: -6 },
};
const LIVELY = { excited: 1, celebrate: 1.2, happy: 0.6 };
const plain = {
  turn: 0,
  head: 0,
  gaze: [0, 0],
  headX: 0,
  headY: 0,
  earL: 0,
  earR: 0,
  browL: 0,
  browR: 0,
  blink: 0,
};
export const attitude = (mood) => ({ ...plain, ...M[mood] });
export const lively = (mood) => LIVELY[mood] ?? 0;
// `bounce` is how lively he is and `time` where he is in the bounce. The blink belongs to the caller.
export function foreman({
  tool,
  helmet,
  pose = attitude('idle'),
  bounce = 0,
  time = 0,
  blink = 0,
  box = FORE,
}) {
  const sway = bounce * Math.sin(time * 0.0075),
    hop = Math.abs(sway),
    u = smooth(pose.turn);
  return uno(
    {
      ...pose,
      headY: pose.headY - 14 * hop,
      head: pose.head + 4 * sway,
      headX: pose.headX + 5 * sway,
      earL: pose.earL - 10 * hop,
      earR: pose.earR + 10 * hop,
      tag: 12 * sway,
      blink: Math.max(pose.blink, blink),
      mouth: 0.5,
      // The hat lags the skull a touch, so it feels like it sits on him.
      hat: hat(helmet, u, -3 * sway, 5 * hop, -2.2 * sway),
      prop: held(tool, u, 0, -2 * hop, 3 * sway),
    },
    '',
    box,
    'uno/foreman',
  );
}
