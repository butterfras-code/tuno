import { community } from '../../../shared/brand/names.ts';
import { createThemeControl } from '../../../shared/theme/control.ts';
import { getBuddy, isPair, subscribeBuddy } from '../../../shared/theme/buddy.ts';
import { portrait } from '../../../official/shared/ui/buddies.ts';
import { getTheme, subscribeTheme } from '../../../shared/theme/state.ts';
import classicSit from '../../../official/assets/character/classic/sit.svg';
import { animatedUno as poseDog, hasFigure, restPortrait } from '../../../official/shared/ui/expectant-uno.ts';
import { group } from '../../../shared/ui/dog-artwork.ts';
import type { UnoPose } from '../../../shared/ui/uno-pose.ts';

let sequence = 0;

const rewardMs = 450;

export function animatedUno(personal = true, guard = false) {
  const dog = poseDog('notes-' + sequence++ + '-',personal,undefined,guard ? 'guard' : 'practice');
  const { node } = dog;
  const gesture = group('notes-gesture');
  const gestures = [gesture];
  let nods: Animation[] = [];
  const stopNod = () => { for (const nod of nods) nod.cancel(); nods = []; };
  const nodHead = (face: SVGGElement) => face.animate(
    [{transform:'rotate(0deg)'}, {transform:'rotate(-7deg)', offset:.38}, {transform:'rotate(0deg)'}],
    {duration:260, easing:'ease-in-out'});
  node.classList.add('notes-dog');
  if (personal && !community) {
    node.removeAttribute('aria-hidden');
    node.append(createThemeControl(true));
  }
  const refresh = () => {
    const {head,tail,svg}=dog;
    const id = personal ? getBuddy() : 'Uno';
    const heads = isPair(id) ? [...svg.querySelectorAll<SVGGElement>('[data-part="head"]')] : [head];
    const family = svg.getAttribute('data-uno');
    // Reuse the same wrappers when changing theme, even in the middle of a look or nod.
    if (heads.length < gestures.length) {
      gestures.pop()!.remove();
      if (nods.length > heads.length) nods.pop()!.cancel();
    }
    heads.forEach((part, i) => {
      if (!gestures[i]) {
        const partner = group('notes-gesture');
        partner.style.rotate = gesture.style.rotate;
        gestures.push(partner);
      }
      const face = gestures[i]!;
      if (part.contains(face)) return;
      face.replaceChildren(...part.children);
      part.append(face);
      face.style.transformOrigin = svg.dataset.neck ?? (family === 'classic' ? '0px 70px' : family ? '10px 60px' : '');
      if (!family) tail?.classList.add('uno-tail');
      if (i && !nods[i] && nods[0]?.playState === 'running') {
        const nod = nodHead(face);
        nod.currentTime = nods[0].currentTime;
        nods.push(nod);
      }
    });
    // Only legacy actors and Yard Guard mount a separate resting image.
    const sleep = node.querySelector<HTMLImageElement>(':scope > img');
    if (sleep) sleep.src = id !== 'Uno' ? portrait(id) : classicSit;
  };
  const stopBuddy = personal ? subscribeBuddy(refresh) : () => {};
  refresh();
  // If he changes drawing in the middle of a gesture, the gesture moves to his new head.
  dog.onRedraw(refresh);
  const unsubscribe = subscribeTheme(refresh);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let recovery: ReturnType<typeof setTimeout> | undefined;
  reduced.addEventListener('change', stopNod);
  function pose(value: UnoPose) {
    clearTimeout(recovery);
    recovery = undefined;
    // Preview supplies its own toy. It measures the raised muzzle after beg.
    dog.pose(value, false, value === 'catch' ? { duration: 750 } : undefined);
  }
  return {
    node, gesture,
    /** Storybook Uno on watch in Yard Guard. Other drawings have no such part. */
    get guard() { return dog.guard; },
    mouth() {
      // The preview hides the bone. Its landing point follows the solo gesture or the shared stage.
      const matrix = (gestures.length > 1 ? gesture.ownerSVGElement : gesture)?.getScreenCTM();
      return matrix && dog.mouth().matrixTransform(matrix);
    },
    pose,
    look(holding: boolean, angle = 0) {
      for (const face of gestures) face.style.rotate = holding ? angle + 'deg' : '';
      node.classList.toggle('uno-looking', holding);
    },
    nod() {
      if (reduced.matches || nods.some(nod => nod.playState === 'running') || recovery !== undefined) return;
      nods = gestures.map(nodHead);
    },
    catch(marker: HTMLElement) {
      clearTimeout(recovery);
      dog.pose('catch', false, { marker, duration: rewardMs });
      recovery = setTimeout(() => pose('happy'), rewardMs);
    },
    dispose() {
      clearTimeout(recovery);
      stopNod();
      reduced.removeEventListener('change', stopNod);
      stopBuddy();
      unsubscribe();
      dog.dispose();
    },
  };
}

const portraits = new Map<string,string>();
export function resultPortrait(pose: 'rest' | 'treat' | 'happy') {
  const classic = getTheme()==='classic';
  const id = getBuddy();
  if (id!=='Uno' && !isPair(id) && (classic || !hasFigure(id)) && pose==='happy') return portrait(id);
  if (pose === 'rest') return restPortrait(id);
  const value = pose === 'treat' ? 'catch' : 'happy';
  const key = id + (classic ? 'classic-'+value : value);
  let image = portraits.get(key);
  if (!image) {
    const dog = poseDog();
    dog.pose(value,true);
    const svg = dog.svg;
    svg.setAttribute('width','540');
    svg.setAttribute('height','540');
    if (value !== 'happy') svg.querySelector('.grin')?.remove();
    image = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
    dog.dispose();
    portraits.set(key,image);
  }
  return image;
}
