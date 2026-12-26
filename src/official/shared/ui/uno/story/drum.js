// Uno234's drummer. liftL and liftR: 1 = stick raised and ready, 0 = tip on the drumhead.
import { uno, smooth, S } from './figure.js';
import { limb, lerp } from './trot.js';
import { curve } from './tail.js';
// The same proportions as the pad and header slots.
export const DRUM = '-340 -75 1300 1110';
// HIT is when the tip lands after a tap; the app's own drummer lands at 27% of 185 ms
export const HIT = 50,
  STROKE = 260;
export const stroke = (ms) =>
  ms < 0 || ms >= STROKE
    ? 1
    : ms < HIT
      ? 1 - (ms / HIT) ** 2
      : smooth((ms - HIT) / (STROKE - HIT)) * (1 + 0.16 * Math.sin((Math.PI * (ms - HIT)) / (STROKE - HIT)));
const P = (d, f, x = '') => `<path d="${d}" fill="${f}" ${x}/>`,
  ink = (w) => `stroke="${S}" stroke-width="${w}"`,
  n1 = (v) => v.toFixed(1);
const snare = `<g transform="translate(306 905) rotate(-2) scale(4.3)" stroke="#342528" stroke-width="2.3" stroke-linejoin="round"><path d="M-61-25V29C-54 53 56 53 61 29V-25Z" fill="#a32b27"/><path d="M-45-12V30Q-11 45 32 34V-8Z" stroke="none" fill="#e84e37"/><path d="M-61 21C-47 44 53 43 61 21V30C48 54-46 55-61 30Z" fill="#ffbc51"/>${[
  0, 1, 2, 3, 4,
]
  .map((i) => {
    const y = (-13 + Math.sin((i * Math.PI) / 4) * 10).toFixed(1);
    return `<path d="M${i * 26 - 52} ${y}v38" stroke-width="6.4"/><path d="M${i * 26 - 52} ${y}v38" stroke="#ffe7a0" stroke-width="2.6"/>`;
  })
  .join(
    '',
  )}<path d="M-61-26C-56 1 54 1 61-26V-15C56 11-56 11-61-15Z" fill="#ffb341"/><ellipse cy="-25" rx="61" ry="20" fill="#f7dbb1"/><ellipse class="drumhead" cy="-26" rx="54" ry="15" fill="#fff7dc" stroke="#b98460" stroke-width="1.6"/></g>`;
const arm = (side, k) => {
  const L = side < 0,
    mx = (x) => (L ? x : 612 - x),
    sh = [mx(140), 584],
    w = lerp([72, 684], [34, 586], k),
    wr = [mx(w[0]), w[1]],
    e = lerp([14, 712], [22, 744], k),
    el = [mx(e[0]), e[1]];
  const bones = [
      [mx(182), 520],
      sh,
      lerp(sh, el, 0.55),
      lerp(sh, el, 0.9),
      lerp(el, wr, 0.16),
      lerp(el, wr, 0.6),
      wr,
    ],
    l = limb(bones, [56, 62, 54, 45, 43, 39, 36]),
    R = l.R.slice().reverse(),
    id = 'uno-arm-' + (L ? 'l' : 'r');
  const outer = L ? R : l.L,
    inner = L ? l.L : R,
    mid = (i, t) => lerp(outer[i], inner[i], t),
    strip = (a, b, p, q) =>
      curve(
        [
          ...[0, 1, 2, 3, 4, 5, 6].slice(a, b + 1).map((i) => mid(i, p)),
          ...[0, 1, 2, 3, 4, 5, 6]
            .slice(a, b + 1)
            .reverse()
            .map((i) => mid(i, i === a || i === b ? p : q)),
        ],
        true,
      );
  return {
    wr,
    svg:
      `<clipPath id="${id}"><path d="${l.d}"/></clipPath>` +
      P(l.d, '#2b2529') +
      `<g clip-path="url(#${id})">` +
      P(strip(1, 6, L ? -0.05 : 0.7, L ? 0.24 : 1.05), L ? '#4a4348' : '#1c181b') +
      P(strip(1, 6, L ? 0.74 : -0.05, L ? 1.05 : 0.22), L ? '#1c181b' : '#5a443c') +
      '</g>' +
      `<path d="${curve(outer.slice(1))}" fill="none" ${ink(9)}/><path d="${curve(inner.slice(2))}" fill="none" ${ink(9)}/>`,
  };
};
// the toes wrap over the stick, so the paw turns with it
const hand = (side, k, wr) => {
  const L = side < 0,
    a = (L ? 1 : -1) * (31 - 139 * k) + (L ? 0 : 180),
    fx = L ? 1 : -1;
  return (
    `<g transform="translate(${n1(wr[0])} ${n1(wr[1] - 10)})"><g transform="rotate(${n1(a)})"><path d="M-74-9L196-7V7L-74 11Q-88 1-74-9Z" fill="#ffcb75" ${ink(8)}/><path d="M-66 4L190 3" stroke="#d9913f" stroke-width="5"/><ellipse class="stick-tip" cx="208" rx="21" ry="16" fill="#ffdf96" ${ink(8)}/></g><g transform="scale(${fx} 1) rotate(${n1(24 - 40 * k)})">` +
    P(
      'M-52 22C-62-14-44-48-6-52C34-56 58-34 58-4C70 14 58 40 38 38C30 54 6 54-2 42C-16 56-42 50-42 34Q-50 32-52 22Z',
      '#31292b',
      ink(9),
    ) +
    P('M-40-4C-38-34-12-46 14-42C-8-36-24-24-40-4Z', L ? '#4d4144' : '#463b3e') +
    P('M-2 42Q-10 22 2 10Q2 26 6 44ZM38 38Q26 22 34 6Q36 22 42 36Z', S) +
    '</g></g>'
  );
};
export function drummer({
  left = 1,
  right = 1,
  bob = 0,
  look = 0,
  mouth = 0.8,
  blink = 0,
  joy = 0,
  box = DRUM,
} = {}) {
  const l = arm(-1, left),
    r = arm(1, right),
    dip = 1 - left - (1 - right),
    down = Math.max(1 - left, 1 - right);
  return uno(
    {
      legArt: l.svg + r.svg + snare + hand(-1, left, l.wr) + hand(1, right, r.wr),
      turn: 0.0 + 0.12 * look,
      gaze: [5 * dip * -1, -1 + 4 * down * (1 - look)],
      head: 3 * bob - 3.4 * dip,
      headX: -5 * dip,
      headY: -10 + 15 * down + 6 * bob,
      mouth: mouth + 0.22 * down,
      blink,
      earL: -9 * down - 4 * bob,
      earR: 9 * down + 4 * bob,
      browL: 4 + 5 * down + 3 * joy,
      browR: 4 + 5 * down + 3 * joy,
      tag: 9 * dip,
      lean: 0.7 * dip,
    },
    'Uno drumming',
    box,
    'uno/drum',
  );
}
