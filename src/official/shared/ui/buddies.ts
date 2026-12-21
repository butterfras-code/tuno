import type { Buddy } from '../../../shared/theme/buddy.ts';
import { buddyFamily } from '../../../shared/theme/buddy.ts';
import { getTheme } from '../../../shared/theme/state.ts';
import uno from '../../assets/character/uno-welcome.svg' with {type:'text'};
import classicUno from '../../assets/character/classic/happy.svg' with {type:'text'};
import percy from '../../assets/character/percy-expectant.svg' with {type:'text'};
import daisy from '../../assets/character/daisy-welcome.svg' with {type:'text'};
import trooper from '../../assets/character/trooper-welcome.svg' with {type:'text'};
import classicPercy from '../../assets/yard-pack/percy-beg.svg' with {type:'text'};
import classicDaisy from '../../assets/yard-pack/daisy-beg.svg' with {type:'text'};
import classicTrooper from '../../assets/yard-pack/trooper-beg.svg' with {type:'text'};

import ollie from '../../assets/character/ollie-welcome.svg' with {type:'text'};
import classicOllie from '../../assets/yard-pack/ollie-beg.svg' with {type:'text'};

export type Friend = Exclude<Buddy,'Uno'>;
const storybook = { Uno:uno, Percy:percy, Daisy:daisy, Trooper:trooper, Ollie:ollie };
const classic = { Uno:classicUno, Percy:classicPercy, Daisy:classicDaisy, Trooper:classicTrooper, Ollie:classicOllie };
const cache = new Map<string,string>();

// Only modify a private instance. The Yard Guard sources retain their game poses.
export function drawing(source:string) {
  const root = document.importNode(new DOMParser().parseFromString(source,'image/svg+xml').documentElement,true) as unknown as SVGSVGElement;
  const parts = new Map<string,SVGGElement>();
  const prefix = 'buddy-' + sequence++ + '-';
  for (const node of root.querySelectorAll<SVGGElement>('[id]')) {
    const part = node.id.replace(/^[a-z]+-(welcome|expectant)-/,'');
    parts.set(part,node);
    node.id = prefix+node.id;
  }
  root.removeAttribute('aria-labelledby');
  for (const paint of ['fill','stroke','clip-path']) {
    for (const node of root.querySelectorAll(`[${paint}^="url(#"]`))
      node.setAttribute(paint,node.getAttribute(paint)!.replace('url(#','url(#'+prefix));
  }
  parts.get('raised-paws')?.setAttribute('display','none');
  parts.get('forelegs')?.removeAttribute('display');
  parts.get('tail')?.classList.remove('pack-tail');
  return { root, parts, part:(key:string)=>parts.get(key)! };
}
let sequence = 0;

// These two Classic portraits share a skull, but the curled tails differ.
export function daisyMarkings(art:ReturnType<typeof drawing>) {
  art.part('skull').insertAdjacentHTML('beforeend',
    '<path class="white-forehead" fill="#fffaf0" d="M-16 -41Q-12 -37 -13 -32L-12 -33Q-14 -28 -20 -25L-19 -29L-22 -28Q-21 -37 -16 -41Z"/>');
  const tip = art.parts.has('rest-head')
    ? 'M271 233Q276 230 277 223Q282 232 274 240L274 237L271 238Z'
    : 'M273 264L277 266L276 262L282 262Q284 271 273 277Q276 271 273 264Z';
  art.part('tail').insertAdjacentHTML('beforeend',`<path class="white-tip" fill="#fffaf0" d="${tip}"/>`);
}

export function welcome(id:Buddy, flat:boolean) {
  const art = drawing((flat ? classic : storybook)[id]);
  // Ollie offers one paw in the standalone illustration. Ground it for portraits.
  if (flat && id === 'Ollie') art.part('far-foreleg').removeAttribute('display');
  if (flat && id === 'Daisy') {
    daisyMarkings(art);
    // Follow the back contour on the grounded companion, leaving Yard Guard intact.
    const strap = art.part('equipment').querySelector('path')!;
    strap.setAttribute('fill','#773d69');
    strap.setAttribute('d','M113 144Q122 152 141 164Q162 155 176 135L178 145Q166 161 146 171L147 190Q171 187 185 166L188 176Q162 202 106 197L105 190L137 190L136 171L110 152Z');
  }
  return art;
}

export function portrait(id:Buddy, crop=false) {
  const family = buddyFamily(getTheme());
  const key = family+id+crop;
  if (!cache.has(key)) {
    const flat = family==='classic';
    const {root} = welcome(id,flat);
    if (!flat && id==='Daisy' && !crop) root.setAttribute('viewBox','-264 -38 1088 1088');
    if (crop) root.setAttribute('viewBox',flat ? (id==='Uno'?'52 3 216 216':'27 -6 222 222') : id==='Percy'?'0 -2 390 390':'-13 76 570 570');
    cache.set(key,'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(root)));
  }
  return cache.get(key)!;
}

// Paint for articulated extensions, in coat, toes and highlight order.
export const fur = {
  Ollie: ['#bb8050','#c88b54','#f4c78e'],
  Percy: ['#39343c','#39343c','#625962'],
  Trooper: ['#c7763d','#ffebd8','#e5a365'],
  Daisy: ['#eda34f','#eda34f','#ffce84'],
} as const;
