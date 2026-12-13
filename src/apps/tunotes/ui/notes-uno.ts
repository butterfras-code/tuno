import { getTheme, subscribeTheme } from '../../../shared/theme/state.ts';
import classicRest from '../../../official/assets/character/classic/rest.svg';
import classicSit from '../../../official/assets/character/classic/sit.svg';
import { animatedUno as poseDog, sleepingInBed } from '../../../official/shared/ui/expectant-uno.ts';
import { group } from '../../../shared/ui/dog-artwork.ts';
import type { UnoPose } from '../../../shared/ui/uno-pose.ts';
import resting from '../../../official/assets/character/uno-resting.svg';

let sequence = 0;

/** A note reward lasts 450ms. Use the settled catch drawing and fly the
 * treat from the score independently of the tuner's longer pitch sequence. */
export function animatedUno() {
  const dog = poseDog('notes-' + sequence++ + '-');
  const { node, head, tail } = dog;
  node.classList.add('notes-dog');
  const refresh = () => { node.querySelector('img')!.src = getTheme()==='classic' ? classicSit : resting; };
  refresh();
  const unsubscribe = subscribeTheme(refresh);
  tail?.classList.add('uno-tail');
  // A CSS pivot on the head itself would also move the tuner's SVG rotation.
  const gesture = group('notes-gesture');
  gesture.append(...head.children);
  head.append(gesture);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const jaw = head.querySelector<SVGGElement>('.treat')!;
  const treat = jaw.querySelector('g')!;
  let nod: Animation | undefined;
  let flight: Animation | undefined;
  function cancel() { nod?.cancel(); flight?.cancel(); }
  reduced.addEventListener('change', cancel);
  return {
    node, gesture,
    mouth() {
      // The preview hides the SVG bone, so measure its visible parent instead.
      const matrix = gesture.getScreenCTM();
      return matrix && new DOMPoint(649,585).matrixTransform(matrix);
    },
    pose(value: UnoPose) {
      if (value !== 'catch') flight?.cancel();
      dog.pose(value, value === 'catch' || value === 'rest');
    },
    look(holding: boolean, angle = 0) {
      gesture.style.rotate = holding ? angle + 'deg' : '';
      node.classList.toggle('uno-looking', holding);
    },
    nod() {
      nod?.cancel();
      if (!reduced.matches) nod = gesture.animate(
        [{rotate:'0deg'}, {rotate:'-9deg', offset:.35}, {rotate:'0deg'}],
        {duration:260, easing:'ease-out'});
    },
    catch(marker: HTMLElement) {
      flight?.cancel();
      if (reduced.matches || !node.checkVisibility()) return;
      const matrix = jaw.getScreenCTM();
      if (!matrix) return;
      const start = marker.getBoundingClientRect();
      const point = new DOMPoint(start.left + start.width/2, start.top + start.height/2).matrixTransform(matrix.inverse());
      // Animate inside the rotated muzzle so the bone lands in the jaw.
      const x = point.x - 649, y = point.y - 577;
      flight = treat.animate([
        {translate:x+'px '+y+'px'}, {translate:x/2+'px '+(Math.min(y,0)-100)+'px'},
        {translate:'0px 0px'},
      ], {duration:450, easing:'ease-in-out'});
    },
    dispose() {
      cancel();
      reduced.removeEventListener('change', cancel);
      unsubscribe();
      dog.dispose();
    },
  };
}

const portraits = new Map<string,string>();
export function resultPortrait(pose: 'rest' | 'treat' | 'happy') {
  const classic = getTheme()==='classic';
  if (pose === 'rest') return classic ? classicRest : sleepingInBed;
  const value = pose === 'treat' ? 'catch' : 'happy';
  const key = classic ? 'classic-'+value : value;
  let image = portraits.get(key);
  if (!image) {
    const dog = poseDog();
    dog.pose(value,true);
    const svg = dog.svg;
    svg.setAttribute('width','540');
    svg.setAttribute('height','540');
    if (value !== 'happy') svg.querySelector('.grin')!.remove();
    image = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
    dog.dispose();
    portraits.set(key,image);
  }
  return image;
}
