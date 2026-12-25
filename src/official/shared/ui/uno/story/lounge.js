// Uno lying down, seen from the side, facing screen left. For the home page scenery.
// One solid dog: a thick neck running straight into the withers, a back that slopes to the croup, a deep rib cage,
// a tucked flank and a heavy thigh folded over a long hind foot. His tail lies out behind him on the ground.
// Built against the maintainer's private references. None of them is in this repository.
import { uno, headPlace, S } from './figure.js';
import { curve, whip, taper } from './tail.js';
const LOUNGE = '60 60 1740 860';
const COAT = '#28232a',
  DARK = '#1d191d',
  LEG = '#2e272a',
  WARM = '#51403a';
const P = (d, f, x = '') => `<path d="${d}" fill="${f}" ${x}/>`,
  shape = (p, f, x = '') => P(curve(p, true), f, x),
  edge = `stroke="${S}" stroke-width="12"`;
// a pen line that swells in the middle and tapers away at both ends, so a muscle never ends in a hard corner
const pen = (pts, w = 9) => {
  const n = pts.length - 1,
    side = (k) =>
      pts.map(([x, y], i) => {
        const a = pts[Math.max(0, i - 1)],
          b = pts[Math.min(n, i + 1)],
          dx = b[0] - a[0],
          dy = b[1] - a[1],
          l = Math.hypot(dx, dy) || 1,
          h = (w / 2) * Math.sin(Math.PI * (0.06 + (0.88 * i) / n)) ** 0.6 * k;
        return [x + (dy / l) * h, y - (dx / l) * h];
      });
  return shape([...side(1), ...side(-1).reverse()], S);
};
const clip = (id, d, inside) =>
  `<clipPath id="uno-${id}"><path d="${d}"/></clipPath><g clip-path="url(#uno-${id})">${inside}</g>`;
// a smooth spine through any number of points
const along = (pts) => (s) => {
  const k = s * (pts.length - 1),
    i = Math.min(pts.length - 2, Math.floor(k)),
    t = k - i,
    g = (j) => pts[Math.max(0, Math.min(pts.length - 1, j))];
  return [0, 1].map((a) => {
    const [p, q, r, u] = [g(i - 1)[a], g(i)[a], g(i + 1)[a], g(i + 2)[a]];
    return (
      (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - u) * t * t + (3 * q - p - 3 * r + u) * t ** 3) / 2
    );
  });
};
// one relaxed paw, toes to the left. Origin is the wrist; the ground is 38 below it
const paw = (x, y, k, light, fur = LEG, warm = WARM) =>
  `<g transform="translate(${x} ${y}) scale(${k})">` +
  P(
    'M8-34C-24-32-50-34-76-40C-104-46-134-38-150-18C-162-6-168 14-158 28C-148 40-126 40-112 37C-96 43-74 42-62 37C-40 40-14 36 10 30Z',
    fur,
  ) +
  P('M10-34C-30-30-54-28-80-34C-108-38-134-28-150-6C-128-22-104-24-82-20C-54-16-24-14 10-16Z', light) +
  P('M10 14C-20 20-46 20-66 14L-62 37C-40 40-14 36 10 30Z', warm) +
  `<path d="M8-34C-24-32-50-34-76-40C-104-46-134-38-150-18C-162-6-168 14-158 28C-148 40-126 40-112 37C-96 43-74 42-62 37C-40 40-14 36 10 30" fill="none" stroke="${S}" stroke-width="10"/>` +
  P(
    'M-110 38C-122 24-122 6-108-8C-114 8-112 24-102 39ZM-62 38C-76 24-76 4-60-10C-68 8-66 24-54 38Z',
    S,
  ) +
  P('M-157 22Q-170 24-172 34Q-160 38-150 33ZM-112 32Q-122 34-123 41Q-112 44-104 39Z', '#6a5a55') +
  '</g>';

const awake = {
  body: [
    [640, 330],
    [606, 430],
    [588, 510],
    [580, 590],
    [592, 664],
    [660, 722],
    [780, 748],
    [940, 776],
    [1120, 812],
    [1290, 812],
    [1384, 766],
    [1416, 680],
    [1402, 590],
    [1352, 514],
    [1276, 460],
    [1180, 426],
    [1084, 398],
    [1004, 360],
    [938, 316],
    [870, 256],
    [780, 220],
    [690, 240],
  ],
  light:
    'M800 200L850 292C890 340 930 366 972 384C944 432 904 480 872 540C850 584 838 630 834 676C858 612 900 556 948 508C984 470 1010 440 1024 408C1100 430 1190 444 1262 484C1322 516 1364 566 1398 640L1440 560L1300 400L960 260Z',
  strap: [
    [592, 446],
    [640, 486],
    [724, 496],
    [816, 456],
    [892, 382],
    [946, 294],
  ],
  tag: [668, 526],
  head: [646, 296, 0.91],
};
// asleep: his chin is propped on a pillow, so the neck rises to it and the back still falls away behind
const asleep = {
  body: [
    [540, 380],
    [500, 480],
    [500, 600],
    [540, 680],
    [592, 716],
    [660, 740],
    [780, 752],
    [940, 776],
    [1120, 812],
    [1290, 812],
    [1384, 766],
    [1416, 684],
    [1402, 596],
    [1354, 522],
    [1276, 468],
    [1180, 434],
    [1090, 410],
    [1000, 390],
    [910, 366],
    [820, 336],
    [730, 306],
    [620, 300],
  ],
  light:
    'M600 240L640 334C720 334 800 352 880 380C868 430 846 476 836 530C828 580 826 630 832 680C848 616 878 556 916 506C944 468 960 436 966 406C1060 432 1180 446 1262 486C1322 518 1364 568 1398 644L1440 560L1300 380L900 240Z',
  strap: [
    [752, 280],
    [760, 370],
    [742, 460],
    [700, 550],
    [640, 620],
    [560, 680],
  ],
  tag: null,
  head: [462, 392, 0.91],
};
// a plump velvet pillow with a corded edge. It gives a little under his chin
const EDGE =
  'M196 566C210 556 236 566 262 572C330 560 400 566 470 568C540 566 600 552 648 548C672 540 694 552 684 572C672 640 676 720 692 774C696 796 676 804 654 796C540 808 350 808 226 798C202 804 182 794 190 772C206 710 208 640 196 566Z';
const pillow =
  P(EDGE, '#3d6650', 'stroke="#1a1413" stroke-width="20"') +
  clip(
    'pillow',
    EDGE,
    P('M180 560L230 660C320 612 560 610 640 640L700 540Z', '#5b8a69') +
      P('M300 560C360 604 520 604 590 556Z', '#2c4b3b') +
      P('M180 740C330 772 540 772 700 726V820H180Z', '#294536') +
      P('M206 572C240 590 262 616 274 650C246 628 222 604 206 572ZM676 556C640 576 616 604 604 640C634 616 660 590 676 556Z', '#2c4b3b'),
  ) +
  `<path d="${EDGE}" fill="none" stroke="#ecd09a" stroke-width="8"/>`;
const thigh = [
  [894, 654],
  [908, 586],
  [956, 530],
  [1040, 500],
  [1160, 490],
  [1290, 530],
  [1388, 610],
  [1412, 690],
  [1386, 766],
  [1300, 814],
  [1170, 830],
  [1050, 822],
  [958, 794],
  [908, 736],
];
const foot = [
  [1230, 800],
  [1120, 792],
  [1010, 794],
  [930, 800],
  [930, 850],
  [1010, 852],
  [1110, 850],
  [1190, 838],
  [1262, 816],
];
const fore = [
  [700, 600],
  [626, 626],
  [572, 660],
  [490, 680],
  [400, 694],
  [320, 702],
  [276, 706],
  [276, 766],
  [330, 764],
  [420, 760],
  [530, 764],
  [640, 776],
  [716, 768],
  [750, 726],
  [752, 660],
  [740, 610],
];
const farFore = [
  [650, 590],
  [550, 620],
  [450, 640],
  [390, 650],
  [390, 700],
  [470, 706],
  [560, 712],
  [660, 700],
];
const tail = [
  [1376, 742],
  [1430, 784],
  [1500, 812],
  [1580, 822],
  [1650, 812],
  [1716, 784],
];

const collar = ({ strap, tag }, body) => {
  const line = along(strap),
    I = [...Array(13).keys()].map((i) => i / 12),
    off = (s, k) => {
      const a = line(Math.max(0, s - 0.02)),
        b = line(Math.min(1, s + 0.02)),
        l = Math.hypot(b[0] - a[0], b[1] - a[1]),
        p = line(s);
      return [p[0] - ((b[1] - a[1]) / l) * k, p[1] + ((b[0] - a[0]) / l) * k];
    },
    band = (a, b) => curve([...I.map((s) => off(s, a)), ...[...I].reverse().map((s) => off(s, b))], true);
  // the strap wraps around him, so it stops where his neck does
  return (
    clip(
      'neck',
      body,
      P(band(-30, 34), '#171315') +
        P(band(-21, 21), 'url(#uno-leather)', 'stroke="#160f11" stroke-width="7"') +
        P(band(-15, -5), '#ff7445'),
    ) +
    (!tag ? '' : `<path d="M${tag[0] - 2} ${tag[1] - 14}q14 14 2 30" fill="none" stroke="#e2b792" stroke-width="7"/><ellipse cx="${tag[0]}" cy="${tag[1] + 42}" rx="21" ry="29" fill="url(#uno-leather)" stroke="#201214" stroke-width="6"/><path d="M${tag[0] + 8} ${tag[1] + 22}q12 12 5 32q-1-18-5-32Z" fill="#ffb480"/>`)
  );
};

// chin: asleep with his chin propped. up: degrees he lifts his nose. light: what catches the top of him.
export function lounge({
  chin = false,
  extra = '',
  up = 0,
  blink = 0,
  mouth = 0.3,
  ear = 0,
  box = LOUNGE,
  light = '#4a4449',
} = {}) {
  const A = chin ? asleep : awake,
    [hx, hy, hk] = A.head,
    body = curve(A.body, true),
    thighD = curve(thigh, true),
    foreD = curve(fore, true);
  const pose = {
      turn: 1,
      parts: 1,
      size: 1,
      roll: up,
      gaze: [-7, -3],
      blink,
      mouth,
      head: chin ? 0 : 4,
      earR: ear,
      browR: 5,
      browL: 4,
    },
    at = headPlace(pose),
    head = `<g transform="translate(${hx} ${hy}) scale(${hk}) translate(${-at.x} ${-at.y})">${uno(pose).head}</g>`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" role="img"><title>Uno lying down</title>${uno({}).match(/<defs>[\s\S]*?<\/defs>/)[0]}<g stroke-linejoin="round" stroke-linecap="round"><ellipse cx="800" cy="806" rx="720" ry="70" fill="url(#uno-shade)"/>` +
    (chin ? '' : P(curve(farFore, true), DARK, edge) + paw(400, 676, 0.84, '#2a2428', DARK, DARK)) +
    whip(along(tail), (s) => taper(s) * (1.12 - 0.2 * s)) +
    P(body, COAT, edge) +
    clip(
      'lie',
      body,
      P(A.light, light) +
        // the ribs turn under and the flank hollows in front of the thigh
        shape(
          [
            [1090, 470],
            [980, 500],
            [896, 566],
            [862, 650],
            [820, 706],
            [720, 740],
            [740, 820],
            [1000, 830],
            [1000, 620],
          ],
          DARK,
        ) +
        // white at the throat, then a narrow uneven stripe down the breastbone
        (chin ? '' : shape(
          [
            [600, 380],
            [668, 420],
            [676, 476],
            [650, 520],
            [662, 560],
            [648, 606],
            [632, 654],
            [614, 610],
            [570, 580],
            [560, 440],
          ],
          '#ead4b9',
        ) +
        shape(
          [
            [570, 500],
            [606, 530],
            [608, 590],
            [628, 652],
            [560, 640],
            [540, 500],
          ],
          '#b99b82',
        )),
    ) +
    P(curve(foot, true), LEG, edge) +
    paw(960, 822, 0.8, '#4a4044') +
    P(thighD, COAT) +
    clip(
      'hip',
      thighD,
      // light catches the front of the thigh and slides back over the hip
      shape(
        [
          [880, 730],
          [890, 580],
          [960, 516],
          [1050, 486],
          [1150, 480],
          [1120, 516],
          [1040, 546],
          [980, 600],
          [956, 680],
          [936, 770],
        ],
        light,
      ) +
        // the shin folds back under the thigh
        shape(
          [
            [930, 790],
            [1010, 760],
            [1110, 748],
            [1210, 764],
            [1300, 772],
            [1360, 740],
            [1400, 780],
            [1300, 850],
            [1100, 860],
          ],
          DARK,
        ) +
        shape(
          [
            [1424, 640],
            [1404, 740],
            [1330, 806],
            [1200, 836],
            [1080, 834],
            [1190, 806],
            [1290, 780],
            [1360, 720],
          ],
          WARM,
        ),
    ) +
    pen(
      [
        [1120, 492],
        [1040, 500],
        [956, 530],
        [908, 586],
        [894, 654],
        [908, 736],
        [958, 794],
        [1050, 822],
        [1170, 830],
        [1290, 818],
      ],
      12,
    ) +
    pen(
      [
        [1290, 772],
        [1210, 764],
        [1110, 748],
        [1020, 754],
      ],
      8,
    ) +
    (chin ? collar(A, body) + pillow + head : '') +
    paw(282, 736, 0.94, light) +
    P(foreD, LEG) +
    clip(
      'fore',
      foreD,
      shape(
        [
          [580, 560],
          [622, 660],
          [660, 694],
          [710, 704],
          [780, 690],
          [780, 540],
        ],
        COAT,
      ) +
        shape(
          [
            [270, 700],
            [400, 690],
            [500, 674],
            [572, 654],
            [620, 622],
            [624, 664],
            [560, 692],
            [440, 714],
            [330, 722],
            [270, 722],
          ],
          light,
        ) +
        shape(
          [
            [270, 756],
            [400, 746],
            [540, 740],
            [660, 744],
            [740, 700],
            [770, 760],
            [700, 800],
            [270, 790],
          ],
          WARM,
        ),
    ) +
    pen(
      [
        [676, 602],
        [626, 630],
        [566, 662],
        [490, 680],
        [400, 694],
        [320, 702],
        [226, 703],
      ],
      11,
    ) +
    pen(
      [
        [226, 771],
        [330, 765],
        [420, 760],
        [530, 764],
        [640, 776],
        [716, 768],
        [750, 726],
        [758, 670],
        [744, 610],
      ],
      11,
    ) +

    (chin ? '' : collar(A, body) + head) +
    extra +
    '</g></svg>'
  );
}
