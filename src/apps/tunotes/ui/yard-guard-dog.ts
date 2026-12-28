import { animatedUno } from './notes-uno.ts';
import { getTheme, subscribeTheme } from '../../../shared/theme/state.ts';
import { animatedUno as companion } from '../../../official/shared/ui/expectant-uno.ts';
import { el } from '../../../shared/ui/components.ts';
import type { PackMember } from '../engine/yard-guard.ts';

// Percy has no Storybook guard yet and borrows his Classic figure, which fills more of its frame.
const scales = { Daisy: .8, Trooper: 1, Percy: .85 };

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
  const watch = companion('yard-', false, member, 'guard');
  const { node } = watch;
  const dress = () => {
    // Everyone is drawn at their own size in Classic. Storybook keeps the sizes it was tuned with.
    node.style.width = `${getTheme() === 'classic' ? 100 : scales[member] * 100}%`;
    node.querySelector(':scope > img')?.classList.add('yard-pack-rest');
    watch.svg.classList.toggle('yard-face-right', faceRight);
  };
  dress();
  const stopTheme = subscribeTheme(dress);
  return {
    node, muzzle: new DOMPoint(649,577), pose: watch.pose,
    get head() { return watch.head; },
    get face() { return watch.head as SVGGElement; },
    watch: () => watch.guard,
    dispose() { stopTheme(); watch.dispose(); },
  };
}

export function yardDog(member: PackMember, faceRight: boolean) {
  const drawing = packDrawing(member, faceRight);
  const { node, muzzle } = drawing;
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
      const matrix = drawing.face.getScreenCTM();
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
      bark = drawing.head.animate([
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
