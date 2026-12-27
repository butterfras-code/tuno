import { ollie } from '../shared/ui/ollie/index.js';
import { getBuddy, subscribeBuddy, type Buddy } from '../../shared/theme/buddy.ts';
import { percyTail } from '../shared/ui/percy-tail.ts';
import { percyIdle } from '../shared/ui/percy-pose.ts';
import { buddyTail } from './buddy-tail.ts';
import { welcome } from '../shared/ui/buddies.ts';
import { beatUno } from '../shared/ui/uno/beat.js';
import { metronome } from '../shared/ui/uno/story/metronome.js';
import { beats } from '../shared/ui/storybook/beats.ts';
import { getTheme, subscribeTheme } from '../../shared/theme/state.ts';

/** `who` picks the buddy. It follows the practice buddy unless a screen has its own; call `recast` when that changes. */
export function beatDog(who:()=>Buddy=getBuddy){
 const node=document.createElement('div');
 node.className='uno uno-animated pulse-dog';
 node.setAttribute('aria-hidden','true');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let uno:ReturnType<typeof beatUno>|undefined;
 const pats:Animation[]=[];
 let cat: ReturnType<ReturnType<typeof ollie>['animate']> | undefined;
 let buddy: ReturnType<typeof welcome> | undefined;
 let drawTail: ReturnType<typeof buddyTail> | undefined;
 let percy:ReturnType<typeof percyTail>|undefined;
 let lastBeat=0, settling=false;
 let stopIdle:(()=>void)|undefined;
 let family = getTheme()==='classic';
 function select(){
   stopPat();
   stopIdle?.();
   stopIdle=percy=cat=undefined;
   settling=false;
   uno?.dispose?.();uno?.root.remove();uno=undefined;
   buddy?.root.remove();
   buddy=undefined;
   drawTail=undefined;
   const id=who();
   node.dataset.buddy=id;
   const beat=family?undefined:beats[id];
   if(id==='Uno' || beat) {
     uno=beat ? metronome(beat) : beatUno(true);
     node.append(uno.root);
     return;
   }
   if(id==='Ollie'){
     const art=ollie(family);
     buddy=art;
     art.root.classList.add('buddy-beat');
     art.part('tail').classList.add('buddy-tail');
     art.root.setAttribute('viewBox','-41 -5 522 522');
     node.append(art.root);
     cat=art.animate(node,reduced);
     stopIdle=cat.stop;
     return;
   }
   buddy=id==='Trooper' || id==='Daisy' ? welcome(id,true) : welcome(id,family);
   const {root,part,parts}=buddy;
   root.classList.add('buddy-beat');
   root.setAttribute('viewBox','-12 -12 344 344');
   const art=document.createElementNS('http://www.w3.org/2000/svg','g');
   art.append(...root.children);
   const scale=id==='Daisy'?.9:1;
   art.setAttribute('transform',`translate(160 287) scale(${scale}) `+
     (family?'translate(-150 -286)':'scale(.31) translate(-290 -1000)'));
   root.append(art);
   if(!family && id==='Percy'){
     root.setAttribute('viewBox','-174 -22 864 864');
     art.removeAttribute('transform');
     percy=percyTail(part('tail'));
     const face=part('head');
     stopIdle=percyIdle(part,root,reduced,(_,b,t)=>{
       if(settling)percy?.(lastBeat,0,false,reduced.matches);
       face.setAttribute('transform',`translate(0 ${-4*b}) rotate(${t} 203 220)`);
     });
   }else drawTail=buddyTail(id,family,buddy);
   const nod=document.createElementNS('http://www.w3.org/2000/svg','g');
   part('head').before(nod);
   nod.append(part('head'));
   nod.style.transformOrigin='center 80%';
   nod.style.transformBox='fill-box';
   if(percy){
     nod.setAttribute('data-pivot','203 220');
     nod.style.transformBox='view-box';
     nod.style.transformOrigin='203px 220px';
   }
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
   if(uno?.tap)return uno.tap();
   if(uno?.nod){
     stopPat();
     pats.push(uno.nod.animate([{transform:'none'},{transform:'translateY(11px) scale(1.035)',offset:.4},{transform:'none'}],{duration:280,easing:'ease-in-out'}));
   }
 }
 function reset(){
   stopPat();
   node.classList.remove('uno-looking');
   uno?.reset();
   if(cat)return cat.look(0);
   if(buddy){
     buddy.part('nod').style.rotate='';
     for(const key of percy?['gaze-eye-left','gaze-eye-right']:['eyes','near-eye','far-eye']){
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
       for(const key of percy?['gaze-eye-left','gaze-eye-right']:['eyes','near-eye','far-eye']){
         const eye=buddy.parts.get(key);
         if(eye) eye.style.translate=active&&!reduced.matches?(percy?'4px ':'-4px ')+(-angle*.14)+'px':'';
       }
     }
     uno?.look(active&&!reduced.matches,angle);
   },
   accent(amount:number){
     const strength=reduced.matches?0:amount;
     if(cat)return cat.accent(strength);
     if(buddy){
       for(const key of percy?['ear-left','ear-right']:['ear-far','ear-near','ears']){
         const part=buddy.parts.get(key);
         if(part)part.style.translate=strength?'0 '+(strength*3)+'px':'';
       }
       return;
     }
     uno?.accent(strength);
   },
   tail(angle:number,playing:boolean,index:number|null,mode:'bounce'|'sides'|'edges',fraction:number){
     node.classList.toggle('uno-playing',playing);
     node.classList.toggle('uno-tail-motion',mode!=='edges');
     // The audio worklet provides beat identity and timing. Fold the curve
     // behind the chest when its visible side changes.
     const swing=Math.cos(Math.PI*((index??0)%2+fraction));
     const sides=mode==='sides'&&playing;
     if(cat)return cat.pulse(playing,mode,index??0,fraction);
     if(percy){
       settling=!playing||mode==='edges';
       if(!settling)lastBeat=(index??0)+fraction;
       return percy(lastBeat,Number(!settling),sides,settling&&reduced.matches);
     }
     if(drawTail)return drawTail(playing,mode,fraction,swing);
     uno?.pulse(angle,playing,index,mode,fraction);
   },
   dispose(){stopIdle?.();stopBuddy();stopTheme();reset();uno?.dispose?.();reduced.removeEventListener('change',reset)}
 };
}
