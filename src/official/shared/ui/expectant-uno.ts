import { getBuddy, subscribeBuddy, type Buddy } from '../../../shared/theme/buddy.ts';
import { portrait } from './buddies.ts';
import { resting } from './buddy-pose.ts';
import {getTheme,subscribeTheme} from '../../../shared/theme/state.ts';
import ollieRest from '../../assets/character/ollie-rest.svg';
import classicRest from '../../assets/character/classic/rest.svg';
import {sitPretty} from './sit-pretty.ts';
import {expectantMotion} from './expectant-motion.ts';
import sitting from '../../assets/character/uno-expectant.svg' with {type:'text'};
import sleeping from '../../assets/character/uno-sleeping.svg' with {type:'text'};
import bed from '../../assets/character/bolster-bed.svg' with {type:'text'};
import type {NoteReward, UnoPose} from '../../../shared/ui/uno-pose.ts';

// Keep the bare sleeping pose available for the Christmas window scene.
export const sleepingInBed = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
 bed.replace('<g id="sleeper"/>', sleeping.replace('<svg ', '<svg x="6" y="657" '))
);

export function restPortrait(id: Buddy) {
 const classic = getTheme()==='classic';
 if (id==='Uno') return classic ? classicRest : sleepingInBed;
 if (!classic && id==='Ollie') return ollieRest;
 return classic ? resting[id] : portrait(id);
}

export function animatedUno(prefix = '', personal = true, fixed?: Buddy){
 const stage=document.createElement('div');
 stage.className='uno uno-animated pitch-dog';
 stage.setAttribute('aria-hidden','true');
 const svg=new DOMParser().parseFromString(sitting,'image/svg+xml').documentElement;
 svg.setAttribute('viewBox','505 427 540 540');
 svg.setAttribute('aria-hidden','true');
 const part=(name:string)=>svg.querySelector<SVGElement>('#expectant-'+name)!;
 sitPretty(part);
 // The pivot stays inside the haunch throughout the arc.
 const tail=part('tail');
 tail.innerHTML=`
 <path d="M809 852C878 875 921 873 952 861C964 858 968 866 958 873Q902 914 811 888Z" fill="url(#expectant-fold)" stroke="#170f12" stroke-width="3"/>
 <path fill="#605157" d="M855 867Q916 881 957 863Q928 883 877 879Z"/>
 <path fill="#fae5c7" d="M936 868Q942 866 948 868L944 874Z"/>`;
 const head=part('head');
 head.insertAdjacentHTML('beforeend',`<g class="treat">
 <g transform="translate(649 577) rotate(16)">
 <path fill="#ec9945" stroke="#542519" stroke-width="3" d="M-33-7C-44-24-60-7-49 0C-60 13-42 23-33 7H33C44 24 60 8 49 0C60-12 42-23 33-7Z"/>
 <path stroke="#ffe29b" stroke-width="3" d="M-33-3H31M-46-8l3-1"/>
 <path stroke="#a85a30" stroke-width="4" d="M-16 3h0M0 3h0M16 3h0"/>
 </g></g>`);
 head.insertAdjacentHTML('beforeend',`<g class="grin">
 <path fill="#3e1d21" stroke="#170f12" stroke-width="2.5" d="M640 571Q650 564 663 580Q686 594 707 585Q702 604 677 603Q652 599 640 571Z"/>
 <path fill="#dd7c72" stroke="#29151b" stroke-width="2" d="M651 581Q661 582 681 595C664 609 667 618 651 614Q639 611 646 597Z"/>
 <path d="M661 591L654 605" stroke="#99473f" stroke-width="2"/>
 </g>`);
 stage.append(svg);
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const animate=expectantMotion(part,stage,reduced);
 // Several tuNotes lanes can coexist. Keep each drawing's paint servers local.
 if(prefix){
   for(const item of svg.querySelectorAll('[id]')) item.id=prefix+item.id;
   for(const item of svg.querySelectorAll('[fill^="url(#"]'))
     item.setAttribute('fill',item.getAttribute('fill')!.replace('url(#','url(#'+prefix));
   svg.removeAttribute('aria-labelledby');
 }
 const nap=new Image();nap.alt='';nap.src=sleepingInBed;stage.append(nap);

 let current:UnoPose='sleep';
 stage.dataset.pose=current;
 const changed=()=>animate.play(current,true);
 let classic=getTheme()==='classic';
 function refresh(){
   const id=fixed ?? (personal?getBuddy():'Uno');
   stage.dataset.buddy=id;
   nap.src=restPortrait(id);
   animate.redraw();
 }
 const stopBuddy=personal && !fixed?subscribeBuddy(refresh):()=>{};
 if(fixed || classic || (personal && getBuddy()!=='Uno'))refresh();
 else stage.dataset.buddy='Uno';
 const unsubscribe=subscribeTheme(theme=>{
   if(classic===(theme==='classic'))return;
   classic=theme==='classic';
   refresh();
 });
 reduced.addEventListener('change',changed);
 return {
   node:stage, head, tail, svg, mouth:animate.mouth,
   pose(value:UnoPose, instant=false, reward?:NoteReward){
     if(value===current && !reward)return;
     current=value;
     stage.dataset.pose=value;
     animate.play(value,instant||value==='sleep',reward);
   },
   dispose(){stopBuddy();unsubscribe();reduced.removeEventListener('change',changed);animate.dispose()}
 };
}
