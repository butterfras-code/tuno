// Neutral pictures for the Tuner. Same sizes, anchors and hooks as the official module.
import type { Buddy } from '../../theme/buddy.ts';

const line = 'stroke="#133951" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"';
export const PLOT = 104, PLOTS = 4;
const fills = ['#ffc45c', '#b7ccdb', '#5ccbc1', '#f2a08a'];
export const plot = (i: number) =>
  `<g transform="translate(28 0)"><path d="M-24 0V-24H24V0Z" fill="#f4f7f8" ${line}/><path d="M-29-24L0-46L29-24Z" fill="${fills[i % 4]}" ${line}/></g><g transform="translate(82 0)"><path d="M0 0V-10" ${line}/><circle cy="-18" r="10" fill="#8fc6a0" ${line}/></g>`;
export const home = () =>
  `<rect x="-62" y="-60" width="124" height="60" fill="#8fb7d3" ${line}/><path d="M-75-58L0-100L75-58Z" fill="#133951" ${line}/>${
    [-44, 20].map(x => `<rect class="tuner-glass" x="${x}" y="-44" width="24" height="22" stroke="#133951" stroke-width="2.6"/>`).join('')}<rect x="-11" y="-36" width="22" height="36" fill="#f4f7f8" ${line}/>`;
/** Nothing grows on the neutral lawn but a dot of green. */
export const tuft = (_i: number) => '<circle class="scene-tuft" cy="-2" r="2.4"/>';
export const nose = (_buddy: Buddy) => 19;
export function walker(_buddy: Buddy): string {
  return `<path class="tuner-tail" d="M-18 0H-34" fill="none" stroke="#133951" stroke-width="5"/><path class="tuner-tail--happy" d="M-18 0L-32-11" fill="none" stroke="#133951" stroke-width="5"/><circle r="19" fill="#5ccbc1" ${line}/><path class="tuner-nose" d="M18-2V2" stroke="#133951" stroke-width="2"/><path d="M7-7V-6M7 6V7" stroke="#133951" stroke-width="5" stroke-linecap="round"/>`;
}
/** The leash is tied 33 along from 0,0. */
export const hand = () => `<path d="M12 0H33" stroke="#133951" stroke-width="6" stroke-linecap="round"/><circle r="13" fill="#ffc45c" ${line}/><circle r="4" fill="#133951"/>`;
export const print = () => '<circle cy="2" r="10"/>';
export const treat = (_buddy?: Buddy) => '<path fill="#ffc45c" stroke="#133951" stroke-width="5" stroke-linejoin="round" d="M0-42l13 27 30 4-22 21 5 30-26-14-26 14 5-30-22-21 30-4z"/>';
