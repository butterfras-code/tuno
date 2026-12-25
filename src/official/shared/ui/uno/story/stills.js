// Still pictures built from the same Uno. Each returns a complete SVG in his own coordinates.
import { uno } from './figure.js';
import { lap, throat } from './props.js';
import { drummer } from './drum.js';
import { guard } from './guard.js';
import { hat } from './foreman.js';
import { lounge } from './lounge.js';
import { whip, bendy, taper, fallen, TAIL } from './tail.js';
const tail = (up = 20, curl = 30) =>
  whip(
    bendy(...TAIL, 350, (s) => fallen(s) - up * s * s - curl * s * s * s),
    taper,
  );
const FULL = '-385 -210 1430 1430';
// home page cards
export const cardTune = () =>
  uno(
    {
      turn: 0.86,
      tailArt: tail(16, 26),
      gaze: [-8, 3],
      head: 9,
      earR: -15,
      earL: 5,
      browR: 8,
      browL: 4,
      mouth: 0.42,
    },
    'Uno listening to the tuner',
    '-215 -40 1090 1130',
  );
export const cardNotes = () =>
  uno(
    {
      turn: 1,
      throat,
      tailArt: tail(24, 34),
      roll: 9,
      gaze: [-8, -6],
      head: 0,
      earR: -6,
      browR: 7,
      browL: 5,
      mouth: 0.55,
    },
    'Uno reading the music',
    '-215 -50 1090 1140',
  );
export const cardDrum = () =>
  drummer({ left: 0.95, right: 0, mouth: 0.9, joy: 1, box: '-300 -80 1220 1220' });
export const cardGames = (pad) =>
  uno(
    {
      turn: 0,
      tailArt: tail(40, 40),
      head: -3,
      headY: -16,
      gaze: [1, -6],
      browL: 10,
      browR: 11,
      earL: 5,
      earR: -5,
      mouth: 0.7,
      prop: `<g id="uno-pad" transform="translate(14 262) scale(3.9)">${pad}</g>`,
    },
    'Uno bringing you a game controller',
    '-240 -60 1130 1140',
  );
// Resources: he brings you the page
export const resources = (score) =>
  uno(
    {
      turn: 0,
      tailArt: tail(30, 34),
      head: -2,
      gaze: [0, -3],
      browL: 6,
      browR: 7,
      mouth: 0.55,
      prop: `<g id="uno-page" transform="translate(-6 150) rotate(14) scale(2.7)">${score}</g>`,
    },
    'Uno bringing you sheet music',
    '-270 -60 1160 1160',
  );
// badge portraits: same coordinates as his full drawing
export const badge = {
  listen: () =>
    uno(
      { turn: 0.3, head: -14, gaze: [8, -4], earR: -20, earL: 8, browR: 9, browL: 3, mouth: 0.3 },
      '',
      FULL,
    ),
  hurry: () =>
    uno(
      {
        turn: 0,
        head: 9,
        gaze: [9, 6],
        earL: 12,
        earR: -12,
        browL: 6,
        browR: 7,
        mouth: 1.05,
        prop: lap(0, 0.72, 18),
      },
      '',
      FULL,
    ),
  sniff: () =>
    uno(
      {
        turn: 0.35,
        head: 14,
        headY: 18,
        gaze: [-12, 11],
        earL: -4,
        earR: 6,
        browL: 1,
        browR: 3,
        mouth: 0.12,
      },
      '',
      FULL,
    ),
  inspect: () =>
    uno({ turn: 0, head: 0, gaze: [9, 9], earL: -3, earR: 3, browL: 5, browR: 7, mouth: 0.45 }, '', FULL),
  craft: (helmet) =>
    uno({ turn: 0, head: 0, gaze: [8, 8], browL: 5, browR: 7, mouth: 0.5, hat: hat(helmet, 0) }, '', FULL),
  bark: () => guard({ bark: 90, box: FULL }),
};
export const picker = () =>
  uno({ turn: 1, throat, gaze: [-7, -4], mouth: 0.35, earR: -5, browR: 5 }, 'Uno', '-70 -45 700 700');
// home page backgrounds. Sun catches his back; under the shed it is lamplight; at Christmas he sleeps with his ball in reach
const gild = (s, m) => {
  for (const [a, b] of Object.entries(m)) s = s.replaceAll(a, b);
  return s;
};
export const basking = () =>
  gild(lounge({ up: 13, blink: 1, mouth: 0.36, ear: -4, light: '#8d6d38' }), {
    '#514a51': '#a8823d',
    '#51484a': '#94713a',
    '#484146': '#7c6137',
  });
export const underShed = () =>
  gild(lounge({ up: 3, mouth: 0.3, light: '#5d5044' }), { '#514a51': '#7a6448', '#51484a': '#6b5947' });
const ball =
  '<g id="uno-ball" transform="translate(74 742)"><circle r="50" fill="#d9d13f" stroke="#140f11" stroke-width="10"/><path d="M-28-35A50 50 0 0 1 37-30C19-41-9-43-28-35Z" fill="#f4ef8a"/><path d="M-41-22C-13-9 7 20-20 44M41-26C17-7 13 20 26 41" fill="none" stroke="#fffbe0" stroke-width="8"/></g>';
export const asleep = () =>
  lounge({ chin: true, blink: 1, mouth: 0, light: '#57494a', extra: ball, box: '0 150 1740 760' });
