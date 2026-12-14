import { community } from '../../../shared/brand/names.ts';
import { createThemeControl } from '../../../shared/theme/control.ts';
import { getBuddy,subscribeBuddy } from '../../../shared/theme/buddy.ts';
import { portrait } from '../../../official/shared/ui/buddies.ts';
import { getTheme, subscribeTheme } from '../../../shared/theme/state.ts';
import classicSit from '../../../official/assets/character/classic/sit.svg';
import { animatedUno as poseDog, restPortrait } from '../../../official/shared/ui/expectant-uno.ts';
import { group } from '../../../shared/ui/dog-artwork.ts';
import type { UnoPose } from '../../../shared/ui/uno-pose.ts';
import resting from '../../../official/assets/character/uno-resting.svg';

let sequence = 0;

const rewardMs = 450;

export function animatedUno(personal = true) {
  const dog = poseDog('notes-' + sequence++ + '-',personal);
  const { node, head, tail } = dog;
  node.classList.add('notes-dog');
  if (personal && !community) {
    node.removeAttribute('aria-hidden');
    node.append(createThemeControl(true));
  }
  const refresh = () => {
    const id = personal ? getBuddy() : 'Uno';
    node.querySelector('img')!.src = id !== 'Uno' ? portrait(id) : getTheme()==='classic' ? classicSit : resting;
  };
  const stopBuddy = personal ? subscribeBuddy(refresh) : () => {};
  refresh();
  const unsubscribe = subscribeTheme(refresh);
  tail?.classList.add('uno-tail');
  // A CSS pivot on the head itself would also move the tuner's SVG rotation.
  const gesture = group('notes-gesture');
  gesture.append(...head.children);
  head.append(gesture);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let nod: Animation | undefined;
  let recovery: ReturnType<typeof setTimeout> | undefined;
  const stopNod = () => nod?.cancel();
  reduced.addEventListener('change', stopNod);
  function pose(value: UnoPose) {
    clearTimeout(recovery);
    recovery = undefined;
    // Preview supplies its own toy. It measures the raised muzzle after beg.
    dog.pose(value, false, value === 'catch' ? { duration: 750 } : undefined);
  }
  return {
    node, gesture,
    mouth() {
      // The preview hides the SVG bone, so measure its visible parent instead.
      const matrix = gesture.getScreenCTM();
      return matrix && dog.mouth().matrixTransform(matrix);
    },
    pose,
    look(holding: boolean, angle = 0) {
      gesture.style.rotate = holding ? angle + 'deg' : '';
      node.classList.toggle('uno-looking', holding);
    },
    nod() {
      if (reduced.matches || nod?.playState === 'running' || recovery !== undefined) return;
      nod = gesture.animate(
        [{transform:'rotate(0deg)'}, {transform:'rotate(-7deg)', offset:.38}, {transform:'rotate(0deg)'}],
        {duration:260, easing:'ease-in-out'});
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
  if (id!=='Uno' && pose==='happy') return portrait(id);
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
    if (value !== 'happy') svg.querySelector('.grin')!.remove();
    image = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
    dog.dispose();
    portraits.set(key,image);
  }
  return image;
}
