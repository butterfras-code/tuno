import type { Act } from '../../ui/celebration.ts';
import type { Buddy } from '../../theme/buddy.ts';
import { animatedUno } from './feedback.ts';

export const signatures: readonly Buddy[] = ['Uno'];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

// Pip gathers three of the usual stars, with one small hop for each. They all stay to the end.
export function signature(id: Buddy): Act {
  const pip = animatedUno('', false, id);
  const face = pip.head;
  // Right, middle, left, in an arc that keeps clear of his eyes.
  const spots = [
    [828, 345],
    [649, 258],
    [470, 345],
  ];
  const stars = spots.map(([x, y]) => {
    const star = pip.head.querySelector('.treat')!.cloneNode(true) as SVGGElement;
    star.setAttribute('class', 'signature-star');
    star.style.display = 'inline';
    star.setAttribute('transform', `translate(${x} ${y}) scale(.7) translate(-649 -610)`);
    return star;
  });
  // Leave room above him for the stars and the hop.
  pip.svg.setAttribute('viewBox', '319 162 660 660');
  pip.svg.append(...stars);
  let plays: Animation[] = [];
  return {
    node: pip.node,
    duration: reduced.matches ? 5000 : 6500,
    start() {
      pip.pose('happy');
      if (reduced.matches) return;
      const timing = (delay: number, duration: number): KeyframeAnimationOptions => ({
        delay,
        duration,
        easing: 'ease-out',
        fill: 'backwards',
      });
      plays = stars.flatMap((star, i) => [
        star.animate({ opacity: [0, 1], translate: ['0 -120px', '0 0'] }, timing(600 + i * 1300, 450)),
        face.animate(
          { translate: ['0 0', '0 -34px', '0 0'] },
          { delay: 900 + i * 1300, duration: 520, easing: 'ease-in-out' },
        ),
      ]);
    },
    dispose() {
      plays.forEach((play) => play.cancel());
      pip.dispose();
    },
  };
}
