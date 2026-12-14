import type { Buddy } from '../../../shared/theme/buddy.ts';
import { buddyFamily } from '../../../shared/theme/buddy.ts';
import { getTheme } from '../../../shared/theme/state.ts';
import uno from '../../assets/character/uno-welcome.svg' with {type:'text'};
import classicUno from '../../assets/character/classic/happy.svg' with {type:'text'};
import percy from '../../assets/character/percy-welcome.svg' with {type:'text'};
import daisy from '../../assets/character/daisy-welcome.svg' with {type:'text'};
import trooper from '../../assets/character/trooper-welcome.svg' with {type:'text'};
import classicPercy from '../../assets/yard-pack/percy-beg.svg' with {type:'text'};
import classicDaisy from '../../assets/yard-pack/daisy-beg.svg' with {type:'text'};
import classicTrooper from '../../assets/yard-pack/trooper-beg.svg' with {type:'text'};

export type Friend = Exclude<Buddy,'Uno'>;
const storybook = { Uno:uno, Percy:percy, Daisy:daisy, Trooper:trooper };
const classic = { Uno:classicUno, Percy:classicPercy, Daisy:classicDaisy, Trooper:classicTrooper };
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
  for (const node of root.querySelectorAll('[fill^="url(#"]'))
    node.setAttribute('fill',node.getAttribute('fill')!.replace('url(#','url(#'+prefix));
  parts.get('raised-paws')?.setAttribute('display','none');
  parts.get('forelegs')?.removeAttribute('display');
  parts.get('tail')?.classList.remove('pack-tail');
  return { root, parts, part:(key:string)=>parts.get(key)! };
}
let sequence = 0;
export function welcome(id:Buddy, flat:boolean) {
  return drawing((flat ? classic : storybook)[id]);
}

export function portrait(id:Buddy, crop=false) {
  const family = buddyFamily(getTheme());
  const key = family+id+crop;
  if (!cache.has(key)) {
    const flat = family==='classic';
    const {root} = welcome(id,flat);
    if (!flat && id==='Daisy' && !crop) root.setAttribute('viewBox','-264 -38 1088 1088');
    if (crop) root.setAttribute('viewBox',flat ? (id==='Uno'?'52 3 216 216':'27 -6 222 222') : '-13 76 570 570');
    cache.set(key,'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(root)));
  }
  return cache.get(key)!;
}

// Paint for articulated extensions, in coat, toes and highlight order.
export const fur = {
  Percy: ['#39343c','#39343c','#625962'],
  Trooper: ['#c7763d','#ffebd8','#e5a365'],
  Daisy: ['#eda34f','#eda34f','#ffce84'],
} as const;
