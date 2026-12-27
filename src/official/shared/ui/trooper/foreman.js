// Rhythm Craft's foreman. The hat sits on his crown with both ears folded out from under the brim; the tool is held
// between his lips.
import { trooper } from './figure.js';
import { wiggle } from './wiggle.js';
import { ease } from './time.js';

export const FORE = [-112, -62, 740, 808];
// A finished project earns the whole wiggle, so the picture opens out to fit it.
const WIDE = [-330, -300, 1410, 1560],
  START = 430,
  END = 7000;
const hat = (art, dx = 0, dy = 0, turn = 0) =>
  `<g id="trooper-hat" transform="translate(${(-12 + dx).toFixed(1)} ${(-92 + dy).toFixed(1)}) rotate(${(6 + turn).toFixed(2)}) scale(1.24 1.02)">${art}</g>`;
const grip = (art, turn = 0) =>
  `<g id="trooper-tool" transform="translate(-52 136) rotate(${(7 + turn).toFixed(2)}) scale(-1.22 1.22)">${art}</g>`;
const plain = { gaze: [0, 0], turn: 0, head: [0, 0], worry: 0.25, earN: 0, earF: 0, blink: 0 };
const moods = {
  focused: { gaze: [-6, 9], turn: -6, head: [-4, 14], worry: 0.5 },
  anticipate: { gaze: [-3, -7], head: [-3, -12], earN: 9, earF: 8, worry: 0.9 },
  encourage: { turn: 11, worry: 0.7, earN: 4, earF: 4 },
  happy: { head: [0, -6], turn: 3, worry: 0, earN: -4, earF: -4 },
  excited: { head: [0, -14], turn: 4, worry: 0.2, earN: 8, earF: 8 },
  celebrate: { gaze: [-5, 1], turn: 2, worry: 0.3 },
};
export const attitude = (mood) => ({ ...plain, ...moods[mood] });
export const lively = (mood) => ({ excited: 1, celebrate: 1, happy: 0.6 })[mood] ?? 0;
// How long he keeps it up, in ms.
export const lasts = (mood) => (mood === 'celebrate' ? END - START : 1676);

export function foreman({ tool, helmet, pose = plain, mood = 'idle', bounce = 0, time = 0, blink = 0 }) {
  if (mood === 'celebrate' && time > 0) {
    const t = START + time,
      joy = ease((t - 1200) / 400) * (1 - ease((t - 6000) / 400)),
      sway = Math.sin(t / 95) * joy,
      open = ease((t - 700) / 420) * (1 - ease((t - 6420) / 480));
    return wiggle(
      Math.min(END, t),
      { drawing: 'trooper/foreman', cap: hat(helmet, 0, -4 * Math.abs(sway), 2 * sway), held: grip(tool, 2 * sway) },
      { mouth: 0.2, lick: 0, teeth: 0 },
    ).replace(/viewBox="[^"]*"/, `viewBox="${FORE.map((v, i) => (v + (WIDE[i] - v) * open).toFixed(1)).join(' ')}"`);
  }
  const sway = bounce * Math.sin(time * 0.0075),
    up = Math.abs(sway);
  return trooper({
    drawing: 'trooper/foreman',
    title: 'Foreman Trooper',
    box: FORE.map((v) => v.toFixed(1)).join(' '),
    headTurn: pose.turn + 4 * sway,
    headAt: [pose.head[0] + 5 * sway, pose.head[1] - 14 * up],
    // The hat lags his skull a touch, so it sits on him.
    cap: hat(helmet, -3 * sway, 5 * up, -2.2 * sway),
    held: grip(tool, 3 * sway),
    wag: bounce * 9 * Math.sin(time / 90),
    look: {
      gaze: pose.gaze,
      worry: pose.worry,
      earN: pose.earN - 7 * up,
      earF: pose.earF - 7 * up,
      mouth: 0.2,
      blink: Math.max(pose.blink, blink),
    },
  });
}
