import { animatedUno } from './notes-uno.ts';
import { getTheme, subscribeTheme } from '../../../shared/theme/state.ts';
import { animatedUno as companion, standsWatch } from '../../../official/shared/ui/expectant-uno.ts';
import daisy from '../../../official/assets/yard-pack/daisy-beg.svg';
import daisyRest from '../../../official/assets/yard-pack/daisy-rest.svg';
import trooper from '../../../official/assets/yard-pack/trooper-beg.svg';
import trooperRest from '../../../official/assets/yard-pack/trooper-rest.svg';
import percy from '../../../official/assets/yard-pack/percy-beg.svg';
import percyRest from '../../../official/assets/yard-pack/percy-rest.svg';
import { el } from '../../../shared/ui/components.ts';
import { artwork, group } from '../../../shared/ui/dog-artwork.ts';
import type { UnoPose } from '../../../shared/ui/uno-pose.ts';
import type { PackMember } from '../engine/yard-guard.ts';

const sprites = {
  Daisy: { active: daisy, rest: daisyRest, scale: .8 },
  Trooper: { active: trooper, rest: trooperRest, scale: 1 },
  Percy: { active: percy, rest: percyRest, scale: 1.15 },
};

function packDrawing(member: PackMember, faceRight: boolean) {
  if (member === 'Uno') {
    const dog = animatedUno(false,true);
    // A theme change can replace his drawing in the middle of a round.
    const dress = () => {
      dog.node.querySelector(':scope > img')?.classList.add('yard-pack-rest');
      for (const svg of dog.node.querySelectorAll(':scope > svg')) svg.classList.toggle('yard-face-right', faceRight);
    };
    dress();
    const stopTheme = subscribeTheme(dress);
    return {
      node: dog.node, pose: dog.pose, head: dog.gesture, face: dog.gesture, muzzle: new DOMPoint(649,577),
      watch: () => dog.guard,
      dispose() { stopTheme(); dog.dispose(); },
    };
  }
  const node = el('div', 'uno');
  node.setAttribute('aria-hidden', 'true');
  const sprite = sprites[member];
  node.style.width = `${sprite.scale * 100}%`;
  const active = artwork(sprite.active);
  if (faceRight) active.classList.add('yard-face-right');
  const rest = artwork(sprite.rest);
  rest.style.removeProperty('display');
  rest.classList.add('yard-pack-rest');
  const head = group('yard-bark-head');
  const face = active.querySelector<SVGGElement>('.pack-head-art')!;
  face.replaceWith(head);
  head.append(face);
  // Some recruits stand watch themselves in Storybook, like Uno. These sprites are for Classic and everyone else.
  const watches = standsWatch(member);
  let watch: ReturnType<typeof companion> | undefined;
  function dress() {
    watch?.dispose();
    watch?.node.remove();
    watch = undefined;
    if (!watches || getTheme() === 'classic') return node.prepend(active, rest);
    active.remove();
    rest.remove();
    watch = companion('yard-', false, member, 'guard');
    watch.svg.classList.toggle('yard-face-right', faceRight);
    node.prepend(watch.node);
    watch.pose(pose);
  }
  let pose: UnoPose = 'happy';
  dress();
  const stopTheme = watches ? subscribeTheme(dress) : () => {};
  return {
    node, head, face, muzzle: new DOMPoint(member === 'Daisy' ? 99 : 92,120),
    pose(value: UnoPose) {
      if (node.dataset.pose !== value) node.dataset.pose = value;
      pose = value;
      watch?.pose(value);
    },
    watch: () => watch?.guard,
    dispose() { stopTheme(); watch?.dispose(); },
  };
}

export function yardDog(member: PackMember, faceRight: boolean) {
  const drawing = packDrawing(member, faceRight);
  const { node, head, face, muzzle } = drawing;
  node.classList.add('yard-pack-dog');
  node.dataset.member = member;
  const callout = el('span', 'yard-bark-callout');
  callout.hidden = true;
  node.append(callout);
  let bark: Animation | undefined;
  let jawTimer = 0;
  let calloutTimer = 0;
  function clearBark() {
    bark?.cancel();
    clearTimeout(jawTimer);
    clearTimeout(calloutTimer);
    node.classList.remove('is-barking');
    callout.hidden = true;
  }
  return {
    member, node,
    pose: drawing.pose,
    muzzlePosition() {
      const watch = drawing.watch();
      if (watch) return watch.muzzle();
      const matrix = face.getScreenCTM();
      return matrix && muzzle.matrixTransform(matrix);
    },
    bark(label?: string) {
      node.classList.add('is-barking');
      clearTimeout(jawTimer);
      jawTimer = window.setTimeout(() => node.classList.remove('is-barking'), 220);
      if (label) {
        callout.textContent = label;
        callout.hidden = false;
        clearTimeout(calloutTimer);
        calloutTimer = window.setTimeout(() => { callout.hidden = true; }, 550);
      }
      bark?.cancel();
      const watch = drawing.watch();
      if (watch) return watch.bark();
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      bark = head.animate([
        { transform: 'rotate(0)' }, { transform: 'rotate(12deg)', offset: .35 }, { transform: 'rotate(0)' },
      ], { duration: 240, easing: 'ease-out' });
    },
    clearBark,
    setPaused(paused: boolean) {
      const watch = drawing.watch() as ({ setPaused?: (flag: boolean) => void } | undefined);
      watch?.setPaused?.(paused);
    },
    /** Sent home. Returns how long his place stays his while he goes, or nothing for the usual slide. */
    leave: () => drawing.watch()?.leave(),
    dispose() { clearBark(); drawing.dispose(); },
  };
}
