// Daisy on the snare, square to us, on the shared drum kit. left and right: 1 = stick raised and ready, 0 = tip on the drumhead.
import { drumKit } from '../storybook/drum-kit.js';
import { C, INK, P, S, band, clip, curve, f1, ink, trace } from './ink.js';
import { flower, HEAD } from './figure.js';
import { head, ROLL } from './head.js';
import { limb, outline } from './run.js';

export const BOX = '-368 -75 1300 1110',
  MID = 278;
const X = MID;
const { snare, arm, hand } = drumKit({ id: 'daisy', mid: MID, C: { ...C, white: C.coat, whiteShade: C.shade }, socks: false, line: INK });
const both = (p) => [...p.map(([x, y, c]) => [X + x, y, c]), ...[...p].reverse().map(([x, y, c]) => [X - x, y, c])];
const inked = (d, fill) => P(d, INK, `stroke="${INK}" stroke-width="15"`) + P(d, fill);

// A slim neck, a deep chest and a waist that draws in behind the drum.
const BODY = curve(both([[74, 300], [84, 380], [118, 446], [154, 500], [166, 580], [152, 670], [126, 760], [118, 890]]));
const line = (p) => trace(p, false, 10);
const LOOP = line([[X - 130, 420], [X - 82, 500], [X, 536], [X + 82, 500], [X + 130, 420]]),
  GIRTH = line([[X - 190, 652], [X - 90, 690], [X, 700], [X + 90, 690], [X + 190, 652]]),
  DROP = line([[X, 530], [X, 700]]);
const strap = (q, ...lit) => band(q, 48, INK) + band(q, 34, C.strap) + lit.map(([a, b]) => band(q, 34, C.strapLit, a, b)).join('');
const haunch = (s) => {
  const q = (p) => p.map(([x, y, c]) => [X + s * x, y, c]),
    d = curve(q([[104, 740], [180, 728], [250, 768], [290, 850], [300, 930], [280, 986], [104, 992, 1]])),
    paw = curve([[-52, 0], [-44, -30], [-14, -46], [22, -44], [48, -24], [53, 2], [36, 22], [0, 26], [-36, 22]]);
  const light =
    s > 0
      ? S(q([[96, 700], [180, 716], [240, 760], [268, 830], [220, 800], [150, 784], [96, 790]]), C.coat)
      : S(q([[180, 744], [250, 776], [292, 850], [300, 920], [272, 860], [230, 796]]), C.lit);
  return (
    inked(d, s > 0 ? C.shade : C.coat) +
    clip('drum-h' + (s > 0 ? 'r' : 'l'), d, light) +
    `<g transform="translate(${X + s * 300} 990)">${inked(paw, s > 0 ? C.shade : C.coat)}${[-22, 1, 24].map((x) => ink([[x + 3, -10], [x, 6], [x + 1, 25]], [1, 6, 8])).join('')}</g>`
  );
};
const BACK =
  `<ellipse cx="${X}" cy="1010" rx="330" ry="34" fill="${INK}" opacity=".16"/>` +
  haunch(1) +
  haunch(-1) +
  inked(BODY, C.coat) +
  clip(
    'drum-body',
    BODY,
    S([[X + 220, 420], [X + 118, 520], [X + 104, 660], [X + 78, 900], [X + 220, 900]], C.shade) +
      S([[X - 150, 470], [X - 122, 520], [X - 124, 600], [X - 146, 660], [X - 190, 600]], C.lit) +
      // Her pale throat, and the shadow of her chin on it.
      S([[X - 60, 300], [X - 52, 440], [X - 20, 560], [X + 10, 570], [X + 34, 460], [X + 44, 300]], C.cream) +
      S([[X - 100, 290], [X - 88, 420], [X - 30, 462], [X + 40, 462], [X + 92, 420], [X + 110, 290]], C.deep) +
      strap(DROP) +
      strap(GIRTH, [0.2, 0.42]) +
      strap(LOOP, [0.12, 0.4]),
  );
const tag = (turn) =>
  `<g transform="translate(${X} 566) rotate(${f1(turn)})"><circle r="14" fill="none" stroke="${INK}" stroke-width="13"/><circle r="14" fill="none" stroke="${C.metal}" stroke-width="6"/>${flower('translate(0 60)')}</g>`;
// Up behind her in a sickle, white at the tip.
const T = limb([[X + 190, 850], [X + 320, 878], [X + 420, 838], [X + 470, 748], [X + 468, 650]], [58, 56, 48, 36, 10], 60),
  TD = outline(T),
  n = T.c.length - 1;
const TAIL =
  inked(TD, C.shade) +
  clip('drum-tail', TD, S([...T.L.slice(n - 2), ...T.R.slice(n - 2).reverse()].map((p, i) => (i === 0 || i === 5 ? [...p, 1] : p)), C.white));

export function drummer({ left = 1, right = 1, blink = 0 } = {}) {
  const l = arm(true, left),
    r = arm(false, right),
    down = Math.max(1 - left, 1 - right),
    dip = 1 - left - (1 - right);
  // Her eyes are on the drum and her ears dip on the beat.
  const face = head({
    k: 1,
    lid: blink,
    ears: [ROLL * 0.45 - 7 * down, 6 * down],
    gaze: [-3 - 3 * dip, 2 + 4 * down],
    brow: 3,
    mouth: 0.34 + 0.2 * down,
    tongue: 0.5,
  });
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" data-drawing="daisy/drum" viewBox="${BOX}" role="img"><title>Daisy drumming</title><g stroke-linejoin="round" stroke-linecap="round">` +
    TAIL +
    BACK +
    l.svg +
    r.svg +
    tag(9 * dip) +
    `<g id="daisy-head" transform="translate(${f1(X + 4 - 5 * dip)} ${f1(246 + 14 * down)}) rotate(${f1(3 - 3 * dip)}) scale(${HEAD.scale * 0.94}) translate(-400 -740)">${face}</g>` +
    l.fore +
    r.fore +
    snare +
    hand(true, left, l.wr, l.el) +
    hand(false, right, r.wr, r.el) +
    '</g></svg>'
  );
}
