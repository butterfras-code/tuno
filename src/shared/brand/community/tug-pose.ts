import pip from './pip.svg';
import { artwork, group } from '../../ui/dog-artwork.ts';
export const tugName = 'Pip';
export const animated = false;
export function tugPose(_defs: SVGDefsElement, body: SVGGElement, _head: SVGGElement) {
  const face = group('pip');
  face.innerHTML = artwork(pip).innerHTML;
  body.append(face);
  return (_t: number, tension: number, tilt: number, _phase: number, _active: number) => {
    const x = 124 + 40 * tension,
      y = 90 + tilt * 40;
    face.setAttribute('transform', `translate(${x + 250} ${y - 310}) scale(-5 5)`);
    return { x, y };
  };
}
