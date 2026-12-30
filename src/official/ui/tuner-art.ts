// Pictures for the Tuner: the street seen in Trail, home, and a buddy on a leash seen from above.
// The gauge owns every measurement and state. Classes prefixed `tuner-` are its hooks: it lights
// `tuner-glass` in tune, shows one of `tuner-tail` and `tuner-tail--happy`, and swings `tuner-paws--a` and
// `tuner-paws--b` as the buddy walks. `tuner-nose` is the tip of the needle. `scene-` classes take their
// colors from the theme in tuner.css.
import { prize } from '../shared/ui/squirrels/index.js';
import type { Buddy } from '../../shared/theme/buddy.ts';
import { getTheme } from '../../shared/theme/state.ts';

const INK = '#2b1d18';
const line = `stroke="${INK}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"`;
// The street is drawn in a softer brown than the buddy and the gauge, so it stays behind them.
const SOFT = '#6a4f3c';
const ink = (width = 2) => `stroke="${SOFT}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"`;
/** Flat planes with one outline: the shade side goes on first, inside the shape. */
const plane = (d: string, fill: string, width = 2.1) => `<path d="${d}" fill="${fill}" ${ink(width * .86)}/>`;
const tint = (d: string, fill: string) => `<path d="${d}" fill="${fill}"/>`;
/** Leaves in three planes. The theme colors them. */
type Leaf = 'hedge' | 'shrub' | 'tree';
const leaves = (kind: Leaf, dark: string, mid: string, light: string, width = 1.65) =>
  `<path class="scene-${kind} scene-dark" d="${dark}" ${ink(width)}/><path class="scene-${kind} scene-mid" d="${mid}"/><path class="scene-${kind} scene-light" d="${light}"/>`;
const pane = (x: number, y: number, w = 9.5, h = 11, lit = '#fbe9b4') =>
  `<path d="M${x} ${y + .7}L${x + w} ${y}L${x + w - .3} ${y + h}L${x + .2} ${y + h - .3}Z" fill="${lit}" ${ink(1.7)}/><path d="M${x + w / 2} ${y + .8}V${y + h - .5}M${x + .5} ${y + h * .48}H${x + w - .5}" ${ink(1)}/>`;
const door = (x: number, w: number, h: number, fill: string) =>
  `<path d="M${x} 0V${-h + 3}Q${x + w / 2} ${-h - 2.5} ${x + w} ${-h + 3}V0Z" fill="${fill}" ${ink(1.8)}/><circle cx="${x + w - 2.4}" cy="${-h * .45}" r=".9" fill="#ffe3a1"/>`;
const step = (x: number, w: number) => `<path d="M${x - 1.5} 0H${x + w + 1.5}V2.2H${x - 1.5}Z" fill="#e6d6b4" ${ink(1.3)}/>`;

// Each house stands on y=0, about 58 wide and 50 tall. Walls lean a little and no two roofs match.
const houses = [
  // a cream cottage with a deep red roof
  `${plane('M11-37L11.5-50L18.5-49.5L18-31Z', '#b9785a', 1.8)}${plane('M-22 0L-22.5-25L22-25.5L21.5 0Z', '#f1dfb6')}${tint('M11.5-1L12-24.5L21-24.8L20.5-1Z', '#dcc492')}${tint('M-21.5-24H21V-20Q0-22-21.5-19.5Z', '#c9ad7c')}${plane('M-28.5-22.5C-19-31-10-39.5-1.5-48.5C8-39 19-31.5 28.5-23.5Q0-26-28.5-22.5Z', '#b97359')}${tint('M-1.5-46.5C7.5-38 17-31.5 25.5-25Q14-26 6-26Q3-37-1.5-46.5Z', '#a05f49')}${door(-5, 10.5, 16.5, '#7b513c')}${pane(-18.5, -17)}${pane(9.5, -17)}${step(-5, 10.5)}`,
  // a long, low house the color of brick, with a sage roof
  `${plane('M13-36V-49.5L20-50V-32Z', '#a87a5e', 1.8)}${plane('M-27 0L-26.5-22L26.5-22.5L27 0Z', '#dfa68b')}${tint('M-26-21H26V-17.5Q0-19-26-16.5Z', '#bd8069')}${tint('M17-1V-21L26-21.5L26.3-1Z', '#cb8e74')}${plane('M-32-20.5L-19.5-41.5Q0-42.5 18.5-41L32-21Q0-23-32-20.5Z', '#7f8d66')}${tint('M18-39.5L29-22.5Q18-23 11-23Z', '#67754f')}<path d="M-23-33Q-10-34.5 4-33.5M-26-27.5Q-14-29-4-28.5" fill="none" stroke="#99a67d" stroke-width="1.5" stroke-linecap="round"/>${door(8.5, 10, 15.5, '#f3e3c0')}${pane(-21.5, -15.5)}${pane(-7, -15.5)}${step(8.5, 10)}`,
  // a tall, narrow one with a plum roof and a round attic window
  `${plane('M-18.5 0L-19-31L18.5-31.5L19 0Z', '#f6ead0')}${tint('M9-1L9.5-30.5L17.5-30.8L18-1Z', '#e2cfa8')}${tint('M-18-30.5H17.5V-26Q0-28.5-18-25.5Z', '#cdb68c')}${plane('M-25-29C-16-37-8-45 .5-53.5C8.5-45 17-37.5 25-30Q0-32.5-25-29Z', '#8f7389')}${tint('M.5-51.5C8-43.5 15-37 22-31.5Q13-32 6.5-32Q4.5-43 .5-51.5Z', '#775d73')}<circle cx="-.5" cy="-38.5" r="3.4" fill="#fbe9b4" ${ink(1.5)}/>${door(-5, 10, 15.5, '#5d8a78')}${pane(-15, -26.5, 8, 9)}${pane(7, -26.5, 8, 9)}${step(-5, 10)}`,
  // a sage house with a lower wing
  `${plane('M7.5 0L8-17L27-17.5L27.5 0Z', '#b4c191')}${plane('M-26 0L-26.5-24L8-24.5L8.5 0Z', '#cbd5aa')}${tint('M-25.5-23.5H7.5V-19.5Q-9-21-25.5-18.5Z', '#a9b684')}${plane('M5-15.5L10.5-26.5Q18-27.5 25.5-26L31.5-15.5Q18-17.5 5-15.5Z', '#9c5a46')}${plane('M-31.5-22C-24-29-17-36.5-9.5-44.5C-2-37 6-30 13.5-23Q-9-25.5-31.5-22Z', '#b06650')}${tint('M-9.5-42.5C-3-36 4-30 10.5-24.5Q2-25.3-4-25.2Q-6-35-9.5-42.5Z', '#95523f')}${door(-14.5, 10, 15.5, '#f3e3c0')}${pane(-2.5, -16.5, 8, 9.5)}${pane(13.5, -12.5, 8.5, 8.5)}${step(-14.5, 10)}`,
  // a barn-roofed house in ochre
  `${plane('M-21 0L-21.5-27L21.5-27.5L21 0Z', '#e9c98a')}${tint('M11-1L11.5-27L20.5-27.3L20-1Z', '#d2ad6c')}${tint('M-20.5-26.5H20.5V-22.5Q0-24.5-20.5-21.5Z', '#bd9759')}${plane('M-26.5-25.5L-18-41Q-8-47.5 0-50Q9-47 18.5-41.5L26.5-26.5Q0-28.5-26.5-25.5Z', '#6f8288')}${tint('M0-48Q9-45 17.5-40L24-28Q14-28.7 7-28.6Q5-39 0-48Z', '#5a6c73')}${pane(-4.5, -41, 9, 8.5)}${door(-15, 10.5, 16, '#9c5a46')}${pane(2, -18, 13, 11)}${step(-15, 10.5)}`,
];
const mailbox = (flag: string, lean: number) =>
  `<g transform="rotate(${lean})">${plane('M-1.3 0L-1-12H1.5L1.2 0Z', '#a98662', 1.4)}${plane('M-8.5-11L-8.3-17.5Q-7.5-22.5-2.5-22.7L8-22.3Q9-17 8.5-11.2Z', '#d5d9cd', 1.8)}${tint('M-7.5-12L-7.3-14.5Q0-13.5 7.7-14.5L7.6-12.2Z', '#b3bab0')}<path d="M3.5-16V-27.5L9.5-26.8V-22.8L4-23" fill="${flag}" ${ink(1.5)}/></g>`;
const bush = (kind: Leaf, k = 1) =>
  `<g transform="scale(${k} 1)">${leaves(kind, 'M-14 .5C-19-3-16.5-9.5-11.5-9.5C-11.5-15.5-4-18.5 .5-14.5C5-18.5 12-15.5 11.5-9.5C16.5-9 18-3 14 .5Q0 2-14 .5Z', 'M-13.5-4C-14-7.5-9.5-8.5-7.5-7C-8-12-2-14.5 1.5-10.5C5.5-13.5 9.5-11.5 9-7.5C11.5-7 12.5-4.5 11-3Q0-1-13.5-4Z', 'M-6.5-10.5C-5-14-1-14.5 .5-12C-1.5-12-3.5-11.2-4-9.5ZM4-12C6-14 9-13 9.2-10.5C7.5-11 5.8-11 4.5-10Z')}</g>`;

const tree = () =>
  `${plane('M-2.5 0Q-1-8-3-18L3-18Q1.5-8 3.5 0Z', '#a07c58', 1.7)}${leaves('tree', 'M-13-19C-18-25-14.5-33-9-33.5C-8-41 2-44.5 6-38.5C13-39 16.5-31 13-26C16-20 9-14.5 4-17Q-3-13.5-13-19Z', 'M-11.5-24C-13-29-9-32-6.5-31C-5.5-37.5 2-40 4.5-35.5C9-36 11.5-32 10-29C3-31-3-28-11.5-24Z', 'M-4-34C-2-38 2-38 3-35.5C0-35.5-2-35-4-34ZM-9.5-28C-9-30-7-30.5-6-29.5C-7.5-29-8.5-28.5-9.5-28Z')}`;
const fence = () => {
  const pickets = [0, 7, 14, 21, 28].map((x, i) => `M${x} ${i % 2}V${-10 - i % 3 * .6}L${x + 2.2} ${-12.6 - i % 3 * .5}L${x + 4.4} ${-10.2}V${i % 2}Z`).join('');
  return `<path d="M-1.5-8.5L34-8M-1.5-4L34-3.6" ${ink(2.8)}/><path d="M-1.5-8.5L34-8M-1.5-4L34-3.6" stroke="#efe4c8" stroke-width="1.3"/><path d="${pickets}" fill="#f6ecd2" ${ink(1.4)}/>`;
};
const put = (x: number, art: string, y = 1) => `<g transform="translate(${x} ${y})">${art}</g>`;
// What stands between one house and the next is different each time.
const between = [
  () => put(68, mailbox('#d0573f', -3)) + put(89, bush('hedge')),
  () => put(86, tree(), 0) + put(69, bush('shrub', .62)),
  () => put(62, fence(), 0) + put(102, bush('shrub', .7)),
  () => put(76, bush('hedge', 1.05)) + put(95, mailbox('#efbd4c', 3)),
  () => put(65, mailbox('#d0573f', 2)) + put(84, bush('shrub', .8)) + put(98, bush('hedge', .6)),
];
/** One stretch of the street, PLOT wide. The street repeats after PLOTS of them. */
export const PLOT = 104, PLOTS = 5;
export const plot = (i: number) =>
  `<path class="scene-ground" d="M-6 2.5Q28-3.5 62 2Q82-1.5 104 2.5Q60 6 30 5Q8 6-6 2.5Z"/>${between[i % 5]!()}<g transform="translate(28 0)">${houses[i % 5]}</g>`;
/** A few blades of grass and sometimes a flower, standing on 0,0. */
export const tuft = (i: number) => i % 4 === 3
  ? `<path d="M0 0Q-.5-5 1-8" fill="none" class="scene-stem" stroke-width="1.6" stroke-linecap="round"/><circle cx="1.2" cy="-9.5" r="2.6" fill="#fff6dc"/><circle cx="1.2" cy="-9.5" r="1" fill="#efbd4c"/>`
  : `<path class="scene-tuft" d="M-4 0Q-5-4-7-6Q-3-5-2 0ZM-1.5 0Q-1-6 1-9Q2-4 1 0ZM1.5 0Q3-4 6.5-5.5Q4.5-2.5 4 0Z" />`;

/** The blue house from the Sunny Yard background. 150 wide, its doorstep centered on 0,0. */
export function home() {
  const door = (x: number) => `<g transform="translate(${x} -50)"><rect width="21" height="50" fill="#f1efdc" stroke="${INK}" stroke-width="2.6"/>${
    [0, 1].flatMap(i => [0, 1, 2].map(j => `<rect class="tuner-glass" x="${3.4 + i * 7.8}" y="${5 + j * 13}" width="6.2" height="10.5"/>`)).join('')}</g>`;
  return `<ellipse cy="2" rx="76" ry="7" fill="#2f5a35" opacity=".3"/><rect x="-64" y="-66" width="128" height="66" fill="#6f91a8" ${line}/>${
    [-55, -46, -37, -28, -19, -10].map(y => `<path d="M-63 ${y}H63" stroke="#557589" stroke-width="1.6"/>`).join('')
  }<path d="M-75-64L-46-102H46L75-64Z" fill="#4b5656" ${line}/><path d="M-42-96H34" stroke="#718080" stroke-width="3" stroke-linecap="round"/><path d="M-75-64H75V-57H-75Z" fill="#efe6cb" ${line}/>${
    [-52, -22, 1, 31].map(door).join('')}<path d="M-28 0H28V5H-28Z" fill="#efe6cb" ${line}/>`;
}

// One shape from above, colored for each dog. Ollie has his own below: a cat is not a recolored dog.
type Coat = {
  coat: string; lit: string; warm: string; ear: string; muzzle: string; cheek: string; eye: string; collar: string; shine: string;
  /** Where the tail is marked, from 0 at the root to 1 at the tip. */
  mark?: [from: number, to: number, color: string];
};
const coats: Record<Exclude<Buddy, 'Ollie' | 'Squirrels'>, Coat> = {
  // A graying muzzle and one ivory patch before a dark tail tip.
  Uno: { coat: '#2c2529', lit: '#4a4044', warm: '#6d5546', ear: '#1b1619', muzzle: '#8a7566', cheek: '#c9b6a0', eye: '#c98a3f', collar: '#d63a26', shine: '#ff8a6a', mark: [.6, .87, '#f7ead2'] },
  Percy: { coat: '#302d34', lit: '#4d4953', warm: '#5b5661', ear: '#211f25', muzzle: '#3d3a42', cheek: '#4a4650', eye: '#b9803f', collar: '#ee6d1c', shine: '#ffb06a' },
  Trooper: { coat: '#bd7438', lit: '#d8934f', warm: '#e8ad6c', ear: '#8c4f25', muzzle: '#3f2d2a', cheek: '#5a413a', eye: '#7a4a24', collar: '#6b4636', shine: '#a07a63', mark: [.74, 1, '#f7ead2'] },
  Daisy: { coat: '#dd9040', lit: '#f0ae60', warm: '#f8c988', ear: '#b9692a', muzzle: '#f3d9ae', cheek: '#fdf0d6', eye: '#8a5426', collar: '#6d3f73', shine: '#a877ad', mark: [.74, 1, '#f7e2bd'] },
};
const DARK = '#140f11', f = (value: number) => +value.toFixed(2);
/** Ink that swells underneath and thins toward the light: a dark shape with the color laid a little high inside it. */
const inked = (d: string, fill: string, width = 2.5, lift = .45) =>
  `<path d="${d}" fill="${DARK}" stroke="${DARK}" stroke-width="${width}" stroke-linejoin="round"/><path d="${d}" transform="translate(0 ${-lift})" fill="${fill}"/>`;
type Point = [x: number, y: number];
/** A tapering tail along a curve, with a round tip. */
function tail(name: string, curve: [Point, Point, Point, Point], coat: string, mark: Coat['mark']) {
  const [a, b, c, d] = curve;
  const at = (t: number, axis: 0 | 1) => (1 - t) ** 3 * a[axis] + 3 * (1 - t) ** 2 * t * b[axis] + 3 * (1 - t) * t * t * c[axis] + t ** 3 * d[axis];
  const width = (t: number) => 3.6 - 2 * t;
  const strip = (from: number, to: number) => {
    const near: string[] = [], far: string[] = [];
    for (let i = 0; i <= 12; i++) {
      const t = from + (to - from) * i / 12, before = Math.max(0, t - .01), after = Math.min(1, t + .01);
      const dx = at(after, 0) - at(before, 0), dy = at(after, 1) - at(before, 1), k = width(t) / Math.hypot(dx, dy);
      near.push(`${f(at(t, 0) - dy * k)} ${f(at(t, 1) + dx * k)}`);
      far.unshift(`${f(at(t, 0) + dy * k)} ${f(at(t, 1) - dx * k)}`);
    }
    return `M${near.join('L')}${to === 1 ? `A${width(1)} ${width(1)} 0 0 0 ${far.shift()}` : ''}${far.length ? `L${far.join('L')}` : ''}Z`;
  };
  const whole = strip(0, 1);
  return `<g class="${name}"><path d="${whole}" fill="${DARK}" stroke="${DARK}" stroke-width="2.4" stroke-linejoin="round"/><path d="${whole}" fill="${coat}"/>${mark ? `<path d="${strip(mark[0], mark[1])}" fill="${mark[2]}"/>` : ''}</g>`;
}
function dog(c: Coat) {
  const paw = (x: number, y: number, m: number) => `<g transform="translate(${x} ${y}) scale(1 ${m})">${inked('M-5.5-3C-6 2-3.5 5.2 1 5.4C5.5 5.5 8 3 7.4-.3C7-2.5 5-3.5 3-3.6Z', c.coat, 2.2, .3)}<path d="M3.6 3.6L5.2 2.2" stroke="${c.lit}" stroke-width="1.1" stroke-linecap="round"/></g>`;
  const ear = (m: number) => `<g transform="scale(1 ${m}) translate(2.7 1.6) scale(.86 .84)">${inked('M18.5 8.5C13 6.8 6.5 8.5 3.2 12.5C.6 15.7.8 19.6 4.2 19.7C9 19.8 17.5 16.8 20 12.2C20.8 10.6 20.2 9.1 18.5 8.5Z', c.ear, 2.2, m > 0 ? .4 : -.2)}<path d="M5.6 16.8C9 16.3 13 14.6 16 12.2" fill="none" stroke="${c.lit}" stroke-width="1.5" stroke-linecap="round"/></g>`;
  const eye = (m: number) => `<g transform="translate(24.8 ${6.3 * m}) rotate(${-20 * m})"><ellipse rx="2.5" ry="1.7" fill="${DARK}"/><ellipse cx=".3" rx="1.8" ry="1.15" fill="${c.eye}"/><circle cx=".6" r=".9" fill="${DARK}"/></g>`;
  return `<path d="M-42 6C-38 15-12 17 10 16.5C30 16 42 10 41 5C38-2-38-4-42 6Z" fill="#2b1d18" opacity=".17"/>
  <g class="tuner-haunches">${tail('tuner-tail', [[-34, 0], [-44, 3], [-50, 5], [-57.5, -4]], c.coat, c.mark)}${tail('tuner-tail--happy', [[-34, 0], [-45, 2], [-55, -1], [-54, -15]], c.coat, c.mark)}
  <g class="tuner-paws--a">${paw(-28, 9.8, 1)}${paw(-7, -10.6, -1)}</g><g class="tuner-paws--b">${paw(-28, -9.8, -1)}${paw(-7, 10.6, 1)}</g>
  ${inked('M-38.5 0C-38.5-7.5-33-11.3-26.5-10.9C-21.5-10.6-19-8.7-15.5-9C-10.5-9.5-6-12.3 1-9V9C-6 12.3-10.5 9.5-15.5 9C-19 8.7-21.5 10.6-26.5 10.9C-33 11.3-38.5 7.5-38.5 0Z', c.coat)}
  <path d="M-35-4.2C-33-8.2-29-9.3-25.5-8.9C-21-8.3-18.5-6.8-15-7.1C-11-7.5-8-9.2-4.5-8.8C-8-5.8-12.5-4.9-17-5.1C-23-5.4-29-6.2-35-4.2Z" fill="${c.lit}"/><path d="M-31.5-7.2C-28-8.7-24.5-7.9-21-6.8C-25-6.2-29-6.4-31.5-7.2Z" fill="${c.warm}"/>
  </g>${inked('M-5.5-10Q-1 0-5.5 10Q-2 11.3 2 9.3Q6 0 2-9.3Q-2-11.3-5.5-10Z', c.collar, 2)}<path d="M-1.8-8.3Q.8-4.5 .9-.5" fill="none" stroke="${c.shine}" stroke-width="1.4" stroke-linecap="round"/>
  ${inked('M3 0C3-9.5 8.5-14.2 16-14.2C23-14.2 26.5-10.8 29.5-8.2C36-7.3 40.3-4.8 40.3 0C40.3 4.8 36 7.3 29.5 8.2C26.5 10.8 23 14.2 16 14.2C8.5 14.2 3 9.5 3 0Z', c.coat)}
  <path d="M7.5-4C9-8.8 13.5-11.2 18-10.9C21.5-10.6 23.5-9.2 25-7.8C19-7.9 12.5-7.2 7.5-4Z" fill="${c.lit}"/>
  <path d="M29.5-7.3C35-6.5 39.2-4.3 39.2-.4C39.2 3.5 35 5.7 29.5 6.7C26.3 4 26.3-4.5 29.5-7.3Z" fill="${c.muzzle}"/><path d="M29.5-7.3C34-6.7 37.5-5.2 38.7-2.7C35.5-3.7 32-4.3 28-4.2ZM29.5 6.7C34 5.9 37.5 4.3 38.7 1.9C35.5 2.9 32 3.5 28 3.4Z" fill="${c.cheek}"/>
  ${eye(1)}${eye(-1)}
  <path class="tuner-nose" d="M34.8 0C34.8-3.2 37.2-4.3 39.2-3.8C41.9-3 41.9 3 39.2 3.8C37.2 4.3 34.8 3.2 34.8 0Z" fill="#0d090b"/><path d="M37.4-1.9Q38.6-2.6 39.5-1.6" fill="none" stroke="#a09394" stroke-width="1" stroke-linecap="round"/>
  ${ear(1)}${ear(-1)}`;
}
const edge = 'stroke="#120d10" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"';
// Slim, with a small round head, upright ears, whiskers and a long ringed tail. In tune the tail goes straight up,
// which from above is a hook. His harness is the only thing the leash needs, and it is the leash's red.
function cat() {
  // Classic Ollie is orange.
  const [coat, dark, light] = getTheme() === 'classic' ? ['#e5964b', '#8f4420', '#fde0b0'] : ['#bb8150', '#5e3b2b', '#e0b181'], bar = `fill="none" stroke="${dark}" stroke-linecap="round"`;
  const tail = (name: string, d: string, tip: string) => `<g class="${name}"><path d="${d}" fill="none" stroke="#120d10" stroke-width="8.6" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${coat}" stroke-width="4.4" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${dark}" stroke-width="4.4" stroke-dasharray="3.4 5.6" stroke-dashoffset="-5"/><path d="${tip}" ${bar} stroke-width="4.4"/></g>`;
  const ear = (m: number) => `<path d="M9 ${-9.5 * m}L11.5 ${-18.5 * m}Q18 ${-16 * m} 21 ${-9.5 * m}Z" fill="${coat}" ${edge}/><path d="M12.4 ${-10.8 * m}L13.4 ${-15 * m}L17.4 ${-10.8 * m}Z" fill="#e39c86"/>`;
  const whiskers = (m: number) => `<path d="M28 ${-6 * m}L31 ${-15 * m}M30 ${-5 * m}L37 ${-13 * m}" fill="none" stroke="#fff6e2" stroke-width="1.5" stroke-linecap="round"/>`;
  return `<ellipse cx="-12" cy="5" rx="34" ry="11" fill="#2b1d18" opacity=".18"/>
  ${tail('tuner-tail', 'M-36 0C-46 2-50-8-60-6S-70 3-76 0', 'M-73 1.2L-76 0')}${tail('tuner-tail--happy', 'M-36 0C-46 1-56 1-60-6S-54-17-49-13', 'M-52-14.2L-49-13')}
  <path d="M-39 0C-39-8-32-10.5-24-9.5C-15-8.5-9-8-1-6.5V6.5C-9 8-15 8.5-24 9.5C-32 10.5-39 8-39 0Z" fill="${coat}" ${edge}/>
  <path d="M-31-7.6Q-28-4-30-1.6M-31 7.6Q-28 4-30 1.6M-23-7.4Q-20-4-22-1.6M-23 7.4Q-20 4-22 1.6M-15-6.6Q-12-4-14-1.6M-15 6.6Q-12 4-14 1.6" ${bar} stroke-width="2.7"/><path d="M-34 0H-10" ${bar} stroke-width="2"/>
  <path d="M-5-7Q-1.5 0-5 7L1 7.5Q4.5 0 1-7.5Z" fill="#d63a26" ${edge}/>
  ${ear(1)}${ear(-1)}${whiskers(1)}${whiskers(-1)}
  <path d="M2 0C2-9 9-12.5 17-12C25-11.5 28-7 31.5-4.5C34-2.5 34 2.5 31.5 4.5C28 7 25 11.5 17 12C9 12.5 2 9 2 0Z" fill="${coat}" ${edge}/>
  <path d="M27-5.5C34-4.5 34 4.5 27 5.5Q23.5 0 27-5.5Z" fill="${light}"/><path d="M20-6L11-3L17 0L11 3L20 6" ${bar} stroke-width="2.3"/><path class="tuner-nose" d="M33.8-1.9L31 0L33.8 1.9Z" fill="#c4685a" stroke="#c4685a" stroke-width="1.5" stroke-linejoin="round"/>`;
}
// Seen from above on the trail. Steph leads by one head. Her nose, at (41.2, 0),
// is the needle. The trail's own stride and tuning state move both sets of feet and tails.
function squirrelWalk() {
  const classic = getTheme() === 'classic';
  const red = '#cb632c', gray = '#827b86', cream = '#ffebc9';
  const outline = 'stroke="#29191c" stroke-width="2.3" stroke-linejoin="round"';
  const plume = (up: boolean) => `<g class="tuner-tail${up ? '--happy' : ''}">
    <g transform="rotate(${up ? 29 : 0} -18 -3)">
      <path d="M-14-4C-28 1-27-22-46-15L-42-18Q-54-18-61-9L-56-10C-61-6-58 2-54 6Q-53-1-42 1L-45 3Q-22 13-14-4Z" fill="#f6ad61" ${outline}/>
      <path d="M-18-3Q-33-17-46-11L-42-10Q-50-10-55-3Q-47-6-41-3L-44-2Q-28 5-18-3Z" fill="${red}"/>
    </g>
    <g transform="rotate(${up ? -26 : 0} -26 20)">
      <path d="M-21 19Q-34 21-41 11L-40 15Q-58 6-65 19L-60 17Q-65 23-59 31L-59 27C-52 37-29 33-21 19Z" fill="#e3dbcc" ${outline}/>
      <path d="M-25 21Q-37 23-47 16L-45 19Q-53 15-59 21Q-52 20-49 24L-54 24Q-42 34-25 21Z" fill="${gray}"/>
    </g></g>`;
  const feet = (side: number) => `<g fill="#623a29" ${outline}>
    <ellipse cx="-14" cy="${side * 8 - 3}" rx="7" ry="3.6"/><ellipse cx="6" cy="${-side * 10}" rx="5" ry="3.4"/>
    <ellipse cx="-23" cy="${-side * 9 + 21}" rx="7" ry="3.9" fill="#534952"/><ellipse cx="-1" cy="${side * 10 + 22}" rx="5" ry="3.5" fill="#534952"/>
  </g>`;
  function runner(steph: boolean) {
    const coat = steph ? red : gray;
    const ear = (side: number) => `<g transform="scale(1 ${side})">
      <path d="${steph ? 'M10 10L3 18L9 16L10 18L19 11Z' : 'M9 9C-3 25 18 22 20 10Z'}" fill="${coat}" ${outline}/>
      <path d="M10 11Q6 19 17 12Z" fill="#eaa284"/>
      <path d="M24 9L29 14M26 7L33 11" stroke="${cream}" stroke-width="1.5"/>
    </g>`;
    return `<g transform="${steph ? 'translate(0 0)' : 'translate(-14 23) scale(.94 1.06)'}">
      <path d="M-23-3C-23-15-7-15 7-7L10 6Q-22 15-23-3Z" fill="${coat}" ${outline}/>
      ${classic ? '' : `<path d="M-20-4Q-19-13 0-7Q-14-8-20-4Z" fill="${steph ? '#f49a55' : '#b4adb0'}"/>`}
      <path d="M-3-8Q1 0-3 8H3Q8 0 3-8Z" fill="#d63a26" ${outline}/>
      ${ear(1)}${ear(-1)}
      <path d="M4 0C4-14 19-16 26-10Q30-12 33-5L39 0L33 5Q30 12 26 10C19 16 4 14 4 0Z" fill="${coat}" ${outline}/>
      <path d="M24-9Q32-7 37 0Q32 7 24 9Q30 4 32 0Q30-4 24-9Z" fill="${cream}"/>
      <g fill="#29191c"><circle cx="26" cy="-6" r="2.5"/><circle cx="26" cy="6" r="2.5"/>
        <ellipse${steph ? ' class="tuner-nose"' : ''} cx="38.2" rx="3" ry="3.7"/></g>
    </g>`;
  }
  return `<g class="tuner-haunches">${plume(false)}${plume(true)}</g>
    <g class="tuner-paws--a">${feet(1)}</g><g class="tuner-paws--b">${feet(-1)}</g>
    ${runner(false)}${runner(true)}`;
}
/** A small buddy from above, heading right, with the collar on 0,0. */
export function walker(buddy: Buddy) {
  if (buddy === 'Ollie') return cat();
  if (buddy === 'Squirrels') return squirrelWalk();
  return dog(coats[buddy]);
}
/** How far along the nose is. It is the tip of the needle, so the walker turns about it. */
export const nose = (buddy: Buddy) => buddy === 'Ollie' ? 33.8 : 41.2;
/** Holds the leash at 0,0. A glove, so it is nobody in particular. */
export const hand = () => `<path d="M4-9C17-19 34-13 34 0S17 19 4 9" fill="none" stroke="${INK}" stroke-width="8.5"/><path d="M4-9C17-19 34-13 34 0S17 19 4 9" fill="none" stroke="#d63a26" stroke-width="4.2"/><path d="M-30-10H-9V10H-30Z" fill="#356139" ${line}/><path d="M-12-11Q-5-15 4-13.5Q14-13 14-8.5Q18-6 15.5-2.5Q18 1 15 4Q16 8.5 11 10Q2 14-12 11Z" fill="#f2b84b" ${line}/><path d="M15-2.5H5M15 4H5M-3-13Q3-4-3 0" fill="none" ${line}/>`;
/** One paw print, about 34 across, toes up. */
export const print = () => '<path d="M0 0C7 0 14 6 12 12C10 17 5 14 0 14S-10 17-12 12C-14 6-7 0 0 0Z"/><ellipse cx="-12.5" cy="-2" rx="4" ry="5.6" transform="rotate(-24 -12.5 -2)"/><ellipse cx="-4.8" cy="-8.6" rx="4.2" ry="6"/><ellipse cx="4.8" cy="-8.6" rx="4.2" ry="6"/><ellipse cx="12.5" cy="-2" rx="4" ry="5.6" transform="rotate(24 12.5 -2)"/>';
/** The reward waiting at the end of the bar, about 120 across. */
export const treat = (buddy?: Buddy) => buddy === 'Squirrels' ? prize : '<path d="M-31-11C-40-34-63-13-51 0C-63 15-40 35-31 12H31C40 35 63 15 51 0C63-13 40-34 31-11Z" fill="#e08c3a" stroke="#4b2015" stroke-width="4.5"/><path d="M-54 7C-54 22-38 25-31 9H31C38 25 54 22 54 7C52 24 40 28 31 12H-31C-40 28-52 24-54 7Z" fill="#a9571f"/><path d="M-53-9C-50-25-37-24-32-8H32C36-22 48-24 53-12C46-19 40-15 35-3H-35C-40-16-48-19-53-9Z" fill="#ffd98a"/>';
