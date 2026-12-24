// Uno lying on his side of the blanket, seen from the side, facing screen left. For scenery.
// chin 0 = head up, 1 = asleep with his chin on his front leg. sun warms the light on his back.
import { uno, smooth, S } from './figure.js';
import { curve, whip, bendy, taper } from './tail.js';
export const LOUNGE = '-175 40 1490 1020';
const P = (d, f, x = '') => `<path d="${d}" fill="${f}" ${x}/>`,
  ink = (w = 9) => `fill="none" stroke="${S}" stroke-width="${w}"`,
  f1 = (v) => v.toFixed(1);
export function lounge({
  chin = 0,
  up = 0,
  blink = 0,
  mouth = 0.3,
  breath = 0,
  clock = 0,
  wag = 0,
  ear = 0,
  turn = 1,
  box = LOUNGE,
  extra = '',
  light = '#4a4449',
} = {}) {
  const c = smooth(chin),
    b = breath,
    m = (a, z) => a + (z - a) * c;
  // back rises a little with each breath; asleep, the shoulders settle and the neck comes down
  const body = curve(
    [
      [m(140, 150), m(520, 790)],
      [m(120, 130), m(690, 860)],
      [150, 850],
      [220, 960],
      [420, 994],
      [700, 996],
      [880, 984],
      [948, 900],
      [930, 770],
      [856, 676 - 4 * b],
      [724, 626 - 6 * b],
      [560, 622 - 9 * b],
      [m(430, 440), m(590, 650) - 7 * b],
      [m(372, 350), m(470, 664) - 5 * b],
      [m(330, 250), m(380, 700)],
      [m(210, 180), m(400, 740)],
    ],
    true,
  );
  const haunch = curve(
    [
      [640, 900],
      [652, 790],
      [728, 716 - 3 * b],
      [830, 712 - 2 * b],
      [910, 780],
      [930, 890],
      [884, 976],
      [780, 996],
      [690, 990],
    ],
    true,
  );
  const foot = curve(
    [
      [804, 946],
      [700, 934],
      [600, 944],
      [548, 960],
      [540, 986],
      [572, 1002],
      [660, 1004],
      [800, 1002],
      [850, 980],
    ],
    true,
  );
  const fore = curve(
    [
      [400, 850],
      [330, 860],
      [270, 912],
      [150, 924],
      [30, 930],
      [-52, 934],
      [-92, 958],
      [-88, 988],
      [-48, 1002],
      [60, 1002],
      [210, 998],
      [330, 996],
      [420, 960],
      [440, 890],
    ],
    true,
  );
  const farFore = curve(
    [
      [250, 880],
      [140, 892],
      [20, 896],
      [-70, 900],
      [-120, 918],
      [-124, 944],
      [-90, 960],
      [20, 962],
      [200, 960],
      [280, 930],
    ],
    true,
  );
  const tail = whip(
    bendy(
      900,
      930,
      390,
      (s) => m(24, 18) - m(56, 34) * s - 60 * s * s + wag * 14 * Math.sin(clock * 0.011) * (1 + s),
    ),
    (s) => taper(s) * 0.98,
  );
  const head = uno({
    turn,
    parts: 1,
    roll: up,
    gaze: [-7, -3],
    blink,
    mouth,
    head: m(2, -7),
    earR: ear + m(0, 6),
    earL: m(0, -4),
    browR: m(5, 0),
    browL: m(4, 0),
  }).head;
  const hx = m(-92, -176),
    hy = m(96, 552) - 2.5 * b;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" role="img"><title>Uno lying down</title>${uno({}).match(/<defs>[\s\S]*?<\/defs>/)[0]}<g stroke-linejoin="round" stroke-linecap="round"><ellipse cx="420" cy="1000" rx="560" ry="38" fill="url(#uno-shade)"/>` +
    tail +
    P(farFore, '#1b171a', `stroke="${S}" stroke-width="9"`) +
    P(body, '#28232a', `stroke="${S}" stroke-width="9"`) +
    `<clipPath id="uno-lie"><path d="${body}"/></clipPath><g clip-path="url(#uno-lie)">` +
    P(
      curve(
        [
          [m(290, 250), m(380, 690)],
          [m(390, 370), m(520, 684)],
          [470, m(630, 676)],
          [600, 660 - 8 * b],
          [720, 668 - 6 * b],
          [840, 706 - 4 * b],
          [950, 790],
          [960, 640],
          [720, 600],
          [440, m(540, 620)],
        ],
        true,
      ),
      light,
    ) +
    P(
      curve(
        [
          [150, 940],
          [320, 900],
          [480, 930],
          [620, 900],
          [700, 950],
          [700, 1040],
          [200, 1040],
        ],
        true,
      ),
      '#19151a',
    ) +
    P(
      curve(
        [
          [m(100, 110), m(560, 850)],
          [m(168, 170), m(600, 856)],
          [190, 740 + 60 * c],
          [232, 846],
          [262, 930],
          [190, 960],
          [90, 880],
        ],
        true,
      ),
      '#ead4b9',
    ) +
    P(
      curve(
        [
          [m(100, 110), m(620, 880)],
          [150, 760 + 80 * c],
          [196, 860],
          [240, 946],
          [160, 980],
          [60, 880],
        ],
        true,
      ),
      '#b99b82',
    ) +
    // ribs and shoulder, two quiet planes
    P(
      curve(
        [
          [470, 700],
          [520, 760],
          [528, 850],
          [486, 920],
          [560, 880],
          [586, 780],
          [540, 700],
        ],
        true,
      ),
      '#201b20',
    ) +
    '</g>' +
    P(haunch, '#2b2529') +
    `<clipPath id="uno-hip"><path d="${haunch}"/></clipPath><g clip-path="url(#uno-hip)">` +
    P(
      curve(
        [
          [660, 850],
          [690, 760],
          [760, 724],
          [850, 726],
          [800, 756],
          [734, 800],
          [704, 880],
        ],
        true,
      ),
      light,
    ) +
    P(
      curve(
        [
          [930, 800],
          [936, 900],
          [880, 990],
          [830, 990],
          [884, 900],
          [896, 800],
        ],
        true,
      ),
      '#5a443c',
    ) +
    '</g>' +
    `<path d="${curve([
      [648, 916],
      [652, 790],
      [728, 716 - 3 * b],
      [830, 712 - 2 * b],
      [900, 770],
    ])}" ${ink()}/>` +
    P(foot, '#2f282c', `stroke="${S}" stroke-width="9"`) +
    P('M566 962Q600 944 690 950Q620 958 572 976Z', '#4a3e40') +
    P('M572 1000Q562 986 574 974Q574 988 580 1001ZM608 1002Q600 988 610 976Q610 990 616 1003Z', S) +
    P(fore, '#2b2529') +
    `<clipPath id="uno-fore"><path d="${fore}"/></clipPath><g clip-path="url(#uno-fore)">` +
    P(
      curve(
        [
          [-70, 944],
          [40, 936],
          [180, 932],
          [290, 912],
          [350, 866],
          [330, 900],
          [280, 944],
          [160, 952],
          [20, 956],
        ],
        true,
      ),
      light,
    ) +
    P(
      curve(
        [
          [40, 1000],
          [200, 986],
          [330, 980],
          [430, 930],
          [440, 1010],
          [40, 1020],
        ],
        true,
      ),
      '#5a443c',
    ) +
    '</g>' +
    `<path d="${curve([
      [352, 846],
      [270, 912],
      [150, 924],
      [30, 930],
      [-52, 934],
      [-92, 958],
      [-88, 988],
      [-48, 1002],
      [60, 1002],
      [210, 998],
      [330, 996],
      [420, 960],
      [446, 880],
    ])}" ${ink()}/>` +
    P('M-62 1000Q-74 984-62 968Q-60 986-52 1001ZM-24 1002Q-34 986-24 970Q-22 988-14 1003Z', S) +
    (c < 0.98
      ? `<g transform="translate(${f1(m(0, -20))} ${f1(m(0, 330))}) rotate(${f1(m(0, -10))} 250 560)">` +
        P(
          'M118 610C164 650 304 604 396 470L416 498C338 652 190 706 132 654Z',
          'url(#uno-leather)',
          'stroke="#160f11" stroke-width="7"',
        ) +
        P('M130 622C200 644 316 590 398 486L402 494C320 612 206 660 136 636Z', '#ff7445') +
        `<path d="M184 660Q194 676 184 690" fill="none" stroke="#e2b792" stroke-width="7"/><ellipse cx="182" cy="720" rx="22" ry="32" fill="url(#uno-leather)" stroke="#201214" stroke-width="6"/></g>`
      : P(
          'M212 716C262 760 332 730 366 660L392 676C356 776 254 806 200 752Z',
          'url(#uno-leather)',
          'stroke="#160f11" stroke-width="7"',
        )) +
    `<g transform="translate(${f1(hx)} ${f1(hy)})">${head}</g>` +
    extra +
    '</g></svg>'
  );
}
