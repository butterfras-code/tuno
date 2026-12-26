// Pictures for the Tuner: the street seen in Trail, home, and a buddy on a leash seen from above.
// The gauge owns every measurement and state. Classes prefixed `tuner-` are its hooks: it lights
// `tuner-glass` in tune, and shows one of `tuner-tail` and `tuner-tail--happy`.
import type { Buddy } from '../../shared/theme/buddy.ts';
import { getTheme } from '../../shared/theme/state.ts';

const INK = '#2b1d18';
const line = `stroke="${INK}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"`;
const glass = (x: number, y: number, w = 9, h = 11) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.5" fill="#fff3c9" stroke="${INK}" stroke-width="2"/>`;

// Each house stands on y=0, about 58 wide and 50 tall.
const houses = [
  `<path d="M-22 0V-24H22V0Z" fill="#f3dfae" ${line}/><path d="M-28-23L0-47L28-23Z" fill="#c4583f" ${line}/><path d="M-5 0V-15H6V0Z" fill="#7a4a35" ${line}/>${glass(-18, -17)}${glass(10, -17)}`,
  `<path d="M12-34V-48H20V-28" fill="#a56a4c" ${line}/><path d="M-26 0V-22H26V0Z" fill="#e8a488" ${line}/><path d="M-31-21L-18-41H18L31-21Z" fill="#6f7f5a" ${line}/><path d="M9 0V-15H19V0Z" fill="#fff3d6" ${line}/>${glass(-20, -16)}${glass(-6, -16)}`,
  `<path d="M-19 0V-31H19V0Z" fill="#fbf1d3" ${line}/><path d="M-25-29L0-51L25-29Z" fill="#8a6a86" ${line}/><path d="M-5 0V-14H6V0Z" fill="#3f7d6c" ${line}/>${glass(-15, -27, 8, 9)}${glass(7, -27, 8, 9)}`,
  `<path d="M-26 0V-24H8V0Z" fill="#c9d7a4" ${line}/><path d="M8 0V-17H27V0Z" fill="#b7c890" ${line}/><path d="M-31-23L-9-43L13-23Z" fill="#a5523a" ${line}/><path d="M6-16L10-25H25L31-16Z" fill="#8f4633" ${line}/><path d="M-14 0V-15H-4V0Z" fill="#fff3d6" ${line}/>${glass(13, -12, 8, 8)}`,
];
const mailbox = (flag: string) =>
  `<path d="M0 0V-12" ${line}/><path d="M-8-11V-17Q-8-23-2-23H8V-11Z" fill="#dfe6e2" ${line}/><path d="M4-17V-28H10V-23H4" fill="${flag}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`;
const bush = (fill: string) =>
  `<path d="M-13 0Q-18-9-9-12Q-6-20 2-16Q11-17 11-9Q17-6 13 0Z" fill="${fill}" ${line}/>`;

/** One stretch of the street, PLOT wide. The street repeats after PLOTS of them. */
export const PLOT = 104, PLOTS = 4;
export const plot = (i: number) =>
  `<g transform="translate(28 0)">${houses[i % 4]}</g><g transform="translate(72 0)">${mailbox(i % 2 ? '#d64028' : '#ffce55')}</g><g transform="translate(91 0)">${bush(i % 2 ? '#5f9350' : '#79a95a')}</g>`;

/** The blue house from the Sunny Yard background. 150 wide, its doorstep centered on 0,0. */
export function home() {
  const door = (x: number) => `<g transform="translate(${x} -50)"><rect width="21" height="50" fill="#f1efdc" stroke="${INK}" stroke-width="2.6"/>${
    [0, 1].flatMap(i => [0, 1, 2].map(j => `<rect class="tuner-glass" x="${3.4 + i * 7.8}" y="${5 + j * 13}" width="6.2" height="10.5"/>`)).join('')}</g>`;
  return `<ellipse cy="2" rx="76" ry="7" fill="#2f5a35" opacity=".3"/><rect x="-64" y="-66" width="128" height="66" fill="#6f91a8" ${line}/>${
    [-55, -46, -37, -28, -19, -10].map(y => `<path d="M-63 ${y}H63" stroke="#557589" stroke-width="1.6"/>`).join('')
  }<path d="M-75-64L-46-102H46L75-64Z" fill="#4b5656" ${line}/><path d="M-42-96H34" stroke="#718080" stroke-width="3" stroke-linecap="round"/><path d="M-75-64H75V-57H-75Z" fill="#efe6cb" ${line}/>${
    [-52, -22, 1, 31].map(door).join('')}<path d="M-28 0H28V5H-28Z" fill="#efe6cb" ${line}/>`;
}

// One shape, colored for each dog. Ollie has his own below: a cat is not a recolored dog.
type Coat = { coat: string; ear: string; light: string; muzzle: string; tip: string; collar: string };
const coats: Record<Exclude<Buddy, 'Ollie'>, Coat> = {
  Uno: { coat: '#2f2930', ear: '#1b171b', light: '#5a5054', muzzle: '#8a6a55', tip: '#f7ead2', collar: '#d63a26' },
  Percy: { coat: '#302d34', ear: '#211f25', light: '#55515b', muzzle: '#3b3840', tip: '#302d34', collar: '#ee6d1c' },
  Trooper: { coat: '#bd7438', ear: '#8c4f25', light: '#dc9a58', muzzle: '#3a2a28', tip: '#f7ead2', collar: '#6b4636' },
  Daisy: { coat: '#dd9040', ear: '#b9692a', light: '#f3b768', muzzle: '#f7e2bd', tip: '#f7e2bd', collar: '#6d3f73' },
};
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
  <path d="M27-5.5C34-4.5 34 4.5 27 5.5Q23.5 0 27-5.5Z" fill="${light}"/><path d="M8-4.5H15M7 0H17M8 4.5H15" ${bar} stroke-width="2.3"/><path d="M33.8-1.9L31 0L33.8 1.9Z" fill="#c4685a" stroke="#c4685a" stroke-width="1.5" stroke-linejoin="round"/>`;
}
/** A small buddy from above, heading right. The collar sits on 0,0. */
export function walker(buddy: Buddy): string {
  if (buddy === 'Ollie') return cat();
  const c = coats[buddy];
  const tail = (name: string, d: string, tip: string) => `<g class="${name}"><path d="${d}" fill="none" stroke="#120d10" stroke-width="9.5" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${c.coat}" stroke-width="5" stroke-linecap="round"/><path d="${tip}" stroke="${c.tip}" stroke-width="5" stroke-linecap="round"/></g>`;
  const ear = (m: number) => `<path d="M9 ${-9 * m}C6 ${-12 * m} 2 ${-13 * m} 1 ${-16.5 * m}C5 ${-19.5 * m} 14 ${-17.5 * m} 18 ${-10.5 * m}Z" fill="${c.ear}" ${edge}/>`;
  return `<ellipse cx="-12" cy="5" rx="36" ry="13" fill="#2b1d18" opacity=".18"/>
  ${tail('tuner-tail', 'M-38 0Q-50 4-59-3', 'M-55-1L-59-3')}${tail('tuner-tail--happy', 'M-38 0Q-51 1-54-14', 'M-53.4-8L-54-14')}
  <path d="M-41 0C-41-9-33-12.5-24-11.5C-14-10.5-8-9.5 2-7.5V7.5C-8 9.5-14 10.5-24 11.5C-33 12.5-41 9-41 0Z" fill="${c.coat}" ${edge}/><path d="M-32-5Q-21-7.5-11-5" fill="none" stroke="${c.light}" stroke-width="3.6" stroke-linecap="round"/>
  <path d="M-3-8.5Q1 0-3 8.5L3 9Q7 0 3-9Z" fill="${c.collar}" ${edge}/>
  <path d="M3 0C3-10 10-14 18-13C25-12 27-7.5 33-6.5C41-5.5 41 5.5 33 6.5C27 7.5 25 12 18 13C10 14 3 10 3 0Z" fill="${c.coat}" ${edge}/>
  <path d="M29-5.6C40-6.5 40 6.5 29 5.6Q25 0 29-5.6Z" fill="${c.muzzle}"/><ellipse cx="38" rx="3.6" ry="4" fill="#0f0b0d"/>${ear(1)}${ear(-1)}`;
}
/** Holds the leash at 0,0. A glove, so it is nobody in particular. */
export const hand = () => `<path d="M4-9C17-19 34-13 34 0S17 19 4 9" fill="none" stroke="${INK}" stroke-width="8.5"/><path d="M4-9C17-19 34-13 34 0S17 19 4 9" fill="none" stroke="#d63a26" stroke-width="4.2"/><path d="M-30-10H-9V10H-30Z" fill="#356139" ${line}/><path d="M-12-11Q-5-15 4-13.5Q14-13 14-8.5Q18-6 15.5-2.5Q18 1 15 4Q16 8.5 11 10Q2 14-12 11Z" fill="#f2b84b" ${line}/><path d="M15-2.5H5M15 4H5M-3-13Q3-4-3 0" fill="none" ${line}/>`;
/** One paw print, about 34 across, toes up. */
export const print = () => '<path d="M0 0C7 0 14 6 12 12C10 17 5 14 0 14S-10 17-12 12C-14 6-7 0 0 0Z"/><ellipse cx="-12.5" cy="-2" rx="4" ry="5.6" transform="rotate(-24 -12.5 -2)"/><ellipse cx="-4.8" cy="-8.6" rx="4.2" ry="6"/><ellipse cx="4.8" cy="-8.6" rx="4.2" ry="6"/><ellipse cx="12.5" cy="-2" rx="4" ry="5.6" transform="rotate(24 12.5 -2)"/>';
/** The reward waiting at the end of the bar, about 120 across. */
export const treat = () => '<path d="M-31-11C-40-34-63-13-51 0C-63 15-40 35-31 12H31C40 35 63 15 51 0C63-13 40-34 31-11Z" fill="#e08c3a" stroke="#4b2015" stroke-width="4.5"/><path d="M-54 7C-54 22-38 25-31 9H31C38 25 54 22 54 7C52 24 40 28 31 12H-31C-40 28-52 24-54 7Z" fill="#a9571f"/><path d="M-53-9C-50-25-37-24-32-8H32C36-22 48-24 53-12C46-19 40-15 35-3H-35C-40-16-48-19-53-9Z" fill="#ffd98a"/>';
