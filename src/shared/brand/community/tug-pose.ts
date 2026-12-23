import pip from './pip.svg';
import { artwork } from '../../ui/dog-artwork.ts';

export const tugName = 'Pip';
const face = artwork(pip).innerHTML;
export function tugPose(_prefix: string, tension: number, tilt: number, _moving: boolean) {
  const x = 124 + 40 * tension,
    y = 90 + tilt * 40;
  return { defs: '', body: `<g transform="translate(${x + 250} ${y - 310}) scale(-5 5)">${face}</g>`, head: '', x, y };
}
