import { group } from '../../../shared/ui/dog-artwork.ts';
import { ollie } from './ollie/index.js';

// Storybook Ollie still borrows the older drawing's stage and clock. Everyone else is a Companion.
export function buddyPose(flat:boolean, head:SVGElement, treat:SVGElement, target:DOMPoint, reduced:MediaQueryList) {

  const svg = head.ownerSVGElement!;
  const view = svg.getAttribute('viewBox')!;

  const body = group('buddy-body'), portrait = group('buddy-face');
  const layer = treat.parentElement!;
  const hidden = [...head.parentElement!.children,...layer.children]
    .filter(child=>child!==head && child!==treat && child.localName!=='defs') as SVGElement[];
  const previous = hidden.map(child=>child.style.display);
  hidden.forEach(child=>child.style.display='none');
  const reward = treat.firstElementChild!;
  const grip = reward.getAttribute('transform')!;
  const cat=ollie(flat);
  svg.setAttribute('viewBox','-30 0 500 500');
  body.append(...cat.root.children);
  head.before(body);
  portrait.append(cat.part('head'));
  treat.before(portrait);
  reward.setAttribute('transform','translate(649 577) rotate(10) scale(.72)');
  const stage=svg.parentElement!;
  const controller=cat.animate(stage,reduced,({x,y})=>{
    // Keep the reward pivot at the current mouth, cancelling that translation
    // only for the illustration inside the existing gesture wrapper.
    head.setAttribute('transform','translate('+(x-target.x)+' '+(y-target.y)+')');
    portrait.setAttribute('transform','translate('+(target.x-x)+' '+(target.y-y)+')');
  });
  return {id:'Ollie' as const,flat,lean:controller.lean,draw:controller.draw,remove(){controller.stop();remove()}};
  function remove() {
    body.remove(); portrait.remove();
    hidden.forEach((child,i)=>child.style.display=previous[i]!);
    reward.setAttribute('transform',grip);
    svg.setAttribute('viewBox',view);
  }
}
