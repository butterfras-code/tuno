import { ollie } from '../shared/ui/ollie/index.js';
import { getBuddy, subscribeBuddy, type Buddy } from '../../shared/theme/buddy.ts';
import { percyTail } from '../shared/ui/percy-tail.ts';
import { percyIdle } from '../shared/ui/percy-pose.ts';
import { welcome } from '../shared/ui/buddies.ts';
import { pack } from '../shared/ui/classic-pack/index.ts';
import { metronome } from '../shared/ui/uno/story/metronome.js';
import { beats } from '../shared/ui/storybook/beats.ts';
import { getTheme, subscribeTheme } from '../../shared/theme/state.ts';

/** `who` picks the buddy. It follows the practice buddy unless a screen has its own; call `recast` when that changes. */
export function beatDog(who:()=>Buddy=getBuddy){
 const node=document.createElement('div');
 node.className='uno uno-animated pulse-dog';
 node.setAttribute('aria-hidden','true');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let uno:ReturnType<typeof metronome>|undefined;
 const pats:Animation[]=[];
 let cat: ReturnType<ReturnType<typeof ollie>['animate']> | undefined;
 let buddy: ReturnType<typeof welcome> | undefined;
 let percy:ReturnType<typeof percyTail>|undefined;
 let lastBeat=0, settling=false;
 let stopIdle:(()=>void)|undefined;
 let family = getTheme()==='classic';
 function select(){
   stopPat();
   stopIdle?.();
   stopIdle=percy=cat=undefined;
   settling=false;
   uno?.dispose();uno?.root.remove();uno=undefined;
   buddy?.root.remove();
   buddy=undefined;
   const id=who();
   node.dataset.buddy=id;
   const beat=family?pack[id].beat:beats[id];
   if(beat) {
     uno=metronome(beat);
     node.append(uno.root);
     return;
   }
   if(id==='Ollie'){
     const art=ollie(false);
     buddy=art;
     art.root.classList.add('buddy-beat');
     art.part('tail').classList.add('buddy-tail');
     art.root.setAttribute('viewBox','-41 -5 522 522');
     node.append(art.root);
     cat=art.animate(node,reduced);
     stopIdle=cat.stop;
     return;
   }
   // Only Storybook Percy is left. Everyone else keeps the beat from one drawing.
   buddy=welcome('Percy',false);
   const {root,part,parts}=buddy;
   root.classList.add('buddy-beat');
   root.setAttribute('viewBox','-174 -22 864 864');
   const art=document.createElementNS('http://www.w3.org/2000/svg','g');
   art.append(...root.children);
   root.append(art);
   percy=percyTail(part('tail'));
   const face=part('head');
   stopIdle=percyIdle(part,root,reduced,(_,b,t)=>{
     if(settling)percy?.(lastBeat,0,false,reduced.matches);
     face.setAttribute('transform',`translate(0 ${-4*b}) rotate(${t} 203 220)`);
   });
   const nod=document.createElementNS('http://www.w3.org/2000/svg','g');
   part('head').before(nod);
   nod.append(part('head'));
   nod.setAttribute('data-pivot','203 220');
   nod.style.transformBox='view-box';
   nod.style.transformOrigin='203px 220px';
   parts.set('nod',nod);
   node.append(root);
 }
 select();
 const stopBuddy=subscribeBuddy(()=>{if(who()!==node.dataset.buddy)select()});
 const stopTheme=subscribeTheme(theme=>{
   if(family===(theme==='classic'))return;
   family=theme==='classic';
   select();
 });
 function stopPat(){
   for(const animation of pats.splice(0)) animation.cancel();
 }
 function dip(){
   if(reduced.matches)return;
   if(cat)return cat.tap();
   if(buddy){
     const nod=buddy.part('nod');
     const translate=getComputedStyle(nod).translate;
     stopPat();
     pats.push(nod.animate([{translate},{translate:'0 10px',offset:.4},{translate:'0 0'}],{duration:280,easing:'ease-in-out'}));
     return;
   }
   uno?.tap();
 }
 function reset(){
   stopPat();
   node.classList.remove('uno-looking');
   uno?.reset();
   if(cat)return cat.look(0);
   if(buddy){
     buddy.part('nod').style.rotate='';
     for(const key of ['gaze-eye-left','gaze-eye-right']){
       const eye=buddy.parts.get(key);
       if(eye)eye.style.translate='';
     }
   }
 }

 reduced.addEventListener('change',reset);
 return {
   node,nod:dip,
   recast(){if(who()!==node.dataset.buddy)select()},
   look(active:boolean,angle=0){
     node.classList.toggle('uno-looking',active&&!reduced.matches);
     // Tempo drags only change the vertical gaze, never the neck position.
     if(cat)return cat.look(active&&!reduced.matches?-angle*.03:0);
     if(buddy) {
       buddy.part('nod').style.rotate=active&&!reduced.matches?'6deg':'';
       for(const key of ['gaze-eye-left','gaze-eye-right']){
         const eye=buddy.parts.get(key);
         if(eye) eye.style.translate=active&&!reduced.matches?'4px '+(-angle*.14)+'px':'';
       }
     }
     uno?.look(active&&!reduced.matches,angle);
   },
   accent(amount:number){
     const strength=reduced.matches?0:amount;
     if(cat)return cat.accent(strength);
     if(buddy){
       for(const key of ['ear-left','ear-right']){
         const part=buddy.parts.get(key);
         if(part)part.style.translate=strength?'0 '+(strength*3)+'px':'';
       }
       return;
     }
     uno?.accent(strength);
   },
   tail(angle:number,playing:boolean,index:number|null,mode:'bounce'|'sides'|'edges',fraction:number,barEdge?:'first'|'last'){
     node.classList.toggle('uno-playing',playing);
     node.classList.toggle('uno-tail-motion',mode!=='edges');
     const sides=mode==='sides'&&playing;
     if(cat)return cat.pulse(playing,mode,index??0,fraction);
     if(percy){
       settling=!playing||mode==='edges';
       if(!settling)lastBeat=(index??0)+fraction;
       return percy(lastBeat,Number(!settling),sides,settling&&reduced.matches);
     }
     uno?.pulse(angle,playing,index,mode,fraction,barEdge);
   },
   dispose(){stopIdle?.();stopBuddy();stopTheme();reset();uno?.dispose();reduced.removeEventListener('change',reset)}
 };
}
