import { portraitUno } from './uno/index.js';
import * as daisyStills from './daisy/stills.js';
import * as trooperStills from './trooper/stills.js';
import { pack } from './classic-pack/index.ts';
import type { Buddy } from '../../../shared/theme/buddy.ts';
import { buddyFamily } from '../../../shared/theme/buddy.ts';
import { getTheme } from '../../../shared/theme/state.ts';
import percy from '../../assets/character/percy-expectant.svg' with {type:'text'};
import classicPercy from '../../assets/yard-pack/percy-beg.svg' with {type:'text'};
import classicDaisy from '../../assets/yard-pack/daisy-beg.svg' with {type:'text'};
import classicTrooper from '../../assets/yard-pack/trooper-beg.svg' with {type:'text'};

import { squirrelPortrait } from './squirrel-performer.ts';
import { ollie } from './ollie/index.js';

export type Friend = Exclude<Buddy,'Uno'|'Squirrels'>;
type Drawing = ReturnType<typeof drawing>;
const storybook = { Percy:percy };
// These two have a live figure, and their portraits are taken from it.
const stills = { Trooper:trooperStills, Daisy:daisyStills };
type Lent = Exclude<Friend, keyof typeof stills>;
const classic = { Percy:classicPercy, Daisy:classicDaisy, Trooper:classicTrooper };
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

// Uno has his own rig, and so do Storybook Trooper and Daisy. These are the friends' seated drawings.
export function welcome(id:Friend, flat:true):Drawing;
export function welcome(id:Lent, flat:boolean):Drawing;
export function welcome(id:Friend, flat:boolean):Drawing {
  if (id === 'Ollie') return ollie(flat);
  const art = drawing(flat ? classic[id] : storybook[id as keyof typeof storybook]);
  if (flat && id === 'Daisy') {
    daisyMarkings(art);
    // Follow the back contour on the grounded companion, leaving Yard Guard intact.
    const strap = art.part('equipment').querySelector('path')!;
    strap.setAttribute('fill','#773d69');
    strap.setAttribute('d','M113 144Q122 152 141 164Q162 155 176 135L178 145Q166 161 146 171L147 190Q171 187 185 166L188 176Q162 202 106 197L105 190L137 190L136 171L110 152Z');
  }
  return art;
}

// Head and shoulders of each Classic buddy, for the picker.
const busts:Record<Exclude<Buddy,'Squirrels'>,string> = {
  Uno:'36 14 220 220', Percy:'4 6 248 248', Trooper:'44 14 212 212', Daisy:'42 0 228 228', Ollie:'24 10 208 208',
};
export function portrait(id:Buddy, framing:boolean | 'icon'=false) {
  const family = buddyFamily(getTheme());
  // The two heads need a tighter composition on a tap button than in the picker.
  const crop = !!framing;
  const key = family+id+(id === 'Squirrels' ? framing : crop);
  if (!cache.has(key)) {
    if(id==='Squirrels'){
      const image=squirrelPortrait(family,framing); cache.set(key,image); return image;
    }
    if(family==='classic'){
      const image=pack[id].portrait(crop?busts[id]:undefined); cache.set(key,image); return image;
    }
    if(id==='Uno'){
      const image=portraitUno(crop); cache.set(key,image); return image;
    }
    if(id==='Trooper' || id==='Daisy'){
      const image='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(crop?stills[id].picker():stills[id].welcome());
      cache.set(key,image); return image;
    }
    const {root} = welcome(id,false);
    if (crop) root.setAttribute('viewBox',id==='Ollie' ? '25 -7 285 285' : '0 -2 390 390');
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
