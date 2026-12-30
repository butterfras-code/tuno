import { getBuddy, isPair, subscribeBuddy, type Buddy } from '../../../shared/theme/buddy.ts';
import { squirrelPortrait } from './squirrel-performer.ts';
import { portrait } from './buddies.ts';
import { pack as classicPack } from './classic-pack/index.ts';
import {getTheme,subscribeTheme} from '../../../shared/theme/state.ts';
import { sleepingOllie } from './ollie/index.js';
import { performer, portraitUno } from './uno/index.js';
import { watchdog } from './uno/story/watch.js';
import { companions } from './storybook/companions.ts';
import { guards } from './storybook/guards.ts';
import { can, specials, type Lean, type Special, type StockAct } from './storybook/contract.ts';
import { napping as trooperNapping } from './trooper/stills.js';
import { napping as percyNapping } from './percy/acting.js';
import { napping as daisyNapping } from './daisy/acting.js';
import {sitPretty} from './sit-pretty.ts';
import {expectantMotion} from './expectant-motion.ts';
import sitting from '../../assets/character/uno-expectant.svg' with {type:'text'};
import type {BuddySeat as Seat, NoteReward, UnoPose} from '../../../shared/ui/uno-pose.ts';

const naps:Partial<Record<Buddy,()=>string>> = {Trooper:trooperNapping,Percy:percyNapping,Daisy:daisyNapping};
const napImages:Partial<Record<Buddy,string>> = {};
export function restPortrait(id: Buddy) {
 const classic = getTheme()==='classic';
 if (classic) return classicPack[id].nap();
 if (id==='Squirrels') return napImages[id] ??= squirrelPortrait('storybook',false,true);
 if (id==='Uno') return portraitUno(false,true);
 if (id==='Ollie') return sleepingOllie(false);
 const asleep = naps[id];
 if (asleep) return napImages[id] ??= 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(asleep());
 return portrait(id);
}

// Storybook Ollie still uses this coordinate space.
function pack(stage:HTMLElement,prefix:string,reduced:MediaQueryList){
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
 stage.prepend(svg);

 const animate=expectantMotion(part,stage,reduced);
 // Several tuNotes lanes can coexist. Keep each drawing's paint servers local.
 if(prefix){
   for(const item of svg.querySelectorAll('[id]')) item.id=prefix+item.id;
   for(const attr of ['fill','clip-path']) {
     for(const item of svg.querySelectorAll(`[${attr}^="url(#"]`))
       item.setAttribute(attr,item.getAttribute(attr)!.replace('url(#','url(#'+prefix));
   }
   svg.removeAttribute('aria-labelledby');
 }
 return {head,tail,root:svg,...animate};
}

/** Whether this buddy has a live figure in the look showing now, so a result picture can be taken from it. */
export const hasFigure=(id:Buddy)=>getTheme()==='classic' || id in companions;

// How a page frames each drawing as a bust, in fractions of the drawing's own square. `head` is the middle of the
// head and `ground` is under the feet, asleep. `rise` is how far sitting pretty lifts the head. `awake` and `asleep`
// are sizes that bring every head and every nap close to Uno's.
// `reach` is how far a tail goes to the side of the head's middle, where that is far enough to leave a narrow page.
// A broad seated silhouette can also reach the cent labels below the arc.
// Keep both smiles above the hold bar. The needle ends behind the huddle
// and clears the meeting paws when they pull apart.
const pairSeat:Seat={head:[.5,.58],ground:[.5,.835],rise:.01,awake:1.32,asleep:1.15,reach:.5,labelReach:.49,needleInset:.54};
const seats:Record<Buddy,{storybook:Seat;classic:Seat}>={
 Squirrels:{storybook:pairSeat,classic:pairSeat},
 Uno:{storybook:{head:[.483,.335],ground:[.528,.8755],rise:.12,awake:2.385,asleep:1.48},classic:{head:[.453,.358],ground:[.5,.847],rise:.03,awake:2.1,asleep:1.35}},
 Percy:{storybook:{head:[.558,.237],ground:[.49,.925],rise:.01,awake:2.2,asleep:1.2,reach:.545},classic:{head:[.41,.358],ground:[.5,.847],rise:.03,awake:2,asleep:1.35,reach:.5}},
 Trooper:{storybook:{head:[.468,.33],ground:[.528,.8755],rise:.01,awake:2.5,asleep:1.48,reach:.465},classic:{head:[.482,.358],ground:[.5,.847],rise:.02,awake:2.1,asleep:1.35}},
 Daisy:{storybook:{head:[.604,.242],ground:[.506,.955],rise:.01,awake:2.2,asleep:1.3},classic:{head:[.474,.337],ground:[.5,.847],rise:.02,awake:2.05,asleep:1.35}},
 Ollie:{storybook:{head:[.385,.26],ground:[.49,.74],rise:.02,awake:1.65,asleep:1.1},classic:{head:[.426,.387],ground:[.5,.847],rise:.02,awake:2.1,asleep:1.35}},
};

let sequence=0;
export function animatedUno(prefix='', personal=true, fixed?:Buddy, scene:'practice'|'tuner'|'board'|'guard'='practice'){
 const stage=document.createElement('div');
 stage.className='uno uno-animated pitch-dog';
 stage.setAttribute('aria-hidden','true');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const nap=new Image();
 nap.alt='';
 let current:UnoPose|'idle'='sleep', classic=getTheme()==='classic';
 let uno:ReturnType<typeof performer>|undefined, who:Buddy|undefined, friend:ReturnType<typeof pack>|undefined;
 let guard:ReturnType<typeof watchdog>|undefined;
 const active=()=>uno??friend!;
 let redrawn=()=>{};
 // A drawing with no listening pose of its own has its head turned for it.
 const tip=document.createElementNS('http://www.w3.org/2000/svg','g');
 function tilt(degrees:number){
   const {head,root}=parts() as {head:SVGGElement;root:SVGSVGElement};
   if(!degrees && !tip.isConnected)return;
   if(!head.contains(tip)){
     tip.replaceChildren(...head.children);
     head.append(tip);
     const family=root.dataset.uno;
     tip.style.transformOrigin=root.dataset.neck ?? (family==='classic' ? '0px 70px' : '10px 60px');
   }
   // The pack turns about the middle of the skull and tucks in a little, so the top of a neck that cannot bend stays hidden.
   if(friend){
     const {x,y,width}=root.viewBox.baseVal, middle=seats[who!][getTheme()==='classic' ? 'classic' : 'storybook'].head;
     tip.style.rotate='';
     const tuck=width/1000, list=(...values:number[])=>values.map(value=>value.toFixed(1)).join(' ');
     tip.setAttribute('transform',`translate(${list(Math.max(0,-degrees)*tuck*1.1,Math.abs(degrees)*tuck*.6)}) rotate(${list(degrees,x+width*middle[0],y+width*middle[1])})`);
   }else{
     tip.style.rotate=degrees.toFixed(1)+'deg';
     tip.removeAttribute('transform');
   }
 }
 const parts=()=>uno?.art??guard??friend!;
 let launch=0, rewardInFlight:NoteReward|undefined;
 function refresh(){
   const id=fixed??(personal?getBuddy():'Uno');
   const flat=getTheme()==='classic';
   const elapsed=performance.now()-launch;
   const transfer=current==='catch' && rewardInFlight && elapsed<rewardInFlight.duration;
   const center=transfer ? stage.querySelector<SVGGElement>('.treat > g')?.getScreenCTM() : null;
   const point=center ? new DOMPoint().matrixTransform(center) : undefined;
   stage.dataset.buddy=id;
   // Everyone performs in Classic. In Storybook, Ollie still has a drawing of his own.
   const live = flat || id in companions;
   // Percy has no Storybook watch yet, so he guards the yard in Classic.
   const watch = (flat ? undefined : guards[id]) ?? classicPack[id];
   if(who!==id || classic!==flat && scene==='guard'){uno?.dispose();uno=undefined;guard?.dispose();guard=undefined}
   who=id;
   stage.dataset.pose=current;
   if(scene==='guard'){
     if (!('guard' in watch)) throw Error('Not in the Yard Guard cast');
     // They have their own watch pose, bark and way home. The game still sends the same cues.
     nap.remove();
     if(friend){friend.dispose();friend.root.remove();friend=undefined}
     guard??=watchdog(stage,reduced,watch,()=>redrawn());
     if(current!=='idle')guard.pose(current);
   }else if(live){
     // These rigs draw sleep in their SVG. Only the pack needs a separate image.
     nap.remove();
     if(friend){friend.dispose();friend.root.remove();friend=undefined}
     if(!uno){
       uno=performer(stage,flat,reduced,scene==='board',scene==='tuner',{classic:classicPack[id].companion,story:companions[id]},()=>redrawn());
       uno.play(current,!transfer,rewardInFlight,elapsed,point);
     }else if(classic!==flat)uno.theme(flat);
   }else{
     uno?.dispose(); uno=undefined;
     guard?.dispose(); guard=undefined;
     nap.src=restPortrait(id);
     if(!nap.parentNode)stage.append(nap);
     if(!friend){
       friend=pack(stage,prefix||'pack-'+(++sequence)+'-',reduced);
       friend.play(current==='idle'?'sleep':current,!transfer,rewardInFlight,elapsed,point);
     }else friend.redraw();
   }
   classic=flat;
 }
 refresh();
 const changed=()=>guard?guard.redraw():uno?uno.play(current,true):friend!.play(current as UnoPose,true);
 const stopBuddy=personal&&!fixed?subscribeBuddy(refresh):()=>{};
 const unsubscribe=subscribeTheme(theme=>{if(classic!==(theme==='classic'))refresh()});
 reduced.addEventListener('change',changed);
 return {
   node:stage,
   get head(){return parts().head},
   get tail(){return parts().tail},
   get svg(){return parts().root},
   /** Yard Guard only. */
   get guard(){return guard},
   /** Acts only this buddy has, whatever the theme. */
   get specials(){return specials[who!]},
   /** Whether the drawing showing now performs this Storybook act. Classic has its own, older set, so there it is no. */
   performs:(act:StockAct|Special)=>!classic && can(who!,act),
   /** Sleeps and wakes as one live drawing, so he gets up from where he is. The others swap to a picture of a nap. */
   get live(){return !!uno},
   /** Told when the drawing was replaced in place, so whoever holds a part can take it again. */
   onRedraw(listener:()=>void){redrawn=listener},
   /** A pair catches on the shared stage. A solo catch is local to the head. */
   mouth:()=>uno && isPair(who!) ? uno.mouth('stage') : active().mouth(),
   pose(value:UnoPose, instant=false, reward?:NoteReward){
     if(value===current && !reward)return;
     launch=performance.now();rewardInFlight=reward;
     current=value;
     stage.dataset.pose=value;
     if(guard)return guard.pose(value);
     active().play(value,instant||(!uno && value==='sleep'),reward);
   },
   /** Tuner only. Tips his head with the pitch, or lets him be with null. */
   lean(value:Lean|null){
     const own=uno?.lean(value??undefined);
     const free=value && ['rest','wag','happy'].includes(current);
     const degrees=own||!free ? 0 : value.cents*.4*value.amount;
     tilt(friend?.lean(degrees) ? 0 : degrees);
   },
   /** How to frame the drawing showing now. */
   get seat(){return seats[who!][classic ? 'classic' : 'storybook']},
   /** Between greetings Storybook Uno, Trooper and Daisy live a quiet minute. Everyone else naps, and all but Storybook Ollie go on breathing. */
   settle(instant=false){
     if(!uno){this.pose('sleep',instant);return}
     if(current==='idle')return;
     current='idle';rewardInFlight=undefined;
     stage.dataset.pose='idle';
     uno.play('idle',instant);
   },
   /** A hand on a buddy living that minute, at a point on the page, or nothing when it lifts. True while he feels it. */
   touch:(point:{x:number;y:number}|null,first=false)=>current==='idle' && !!uno && uno.touch(point,first),
   /** How long the act under way has left, in milliseconds. A quiet minute has no end. */
   get lasts(){return uno?.lasts??0},
   dispose(){stopBuddy();unsubscribe();reduced.removeEventListener('change',changed);(guard??active()).dispose()}
 };
}
