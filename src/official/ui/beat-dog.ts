import { ollie } from '../shared/ui/ollie/index.js';
import { getBuddy, subscribeBuddy } from '../../shared/theme/buddy.ts';
import { group } from '../../shared/ui/dog-artwork.ts';
import { percyTail } from '../shared/ui/percy-tail.ts';
import { percyIdle } from '../shared/ui/percy-pose.ts';
import { buddyTail } from './buddy-tail.ts';
import { welcome } from '../shared/ui/buddies.ts';
import { classicDrawing } from '../shared/ui/classic.ts';
import happy from '../assets/character/classic/happy.svg' with {type:'text'};
import { getTheme, subscribeTheme } from '../../shared/theme/state.ts';
import front from '../assets/character/uno-welcome.svg' with {type:'text'};

// A head-on view leaves clear space for the tail on both sides of the dog.
export function beatDog(){
 const dog=new DOMParser().parseFromString(front,'image/svg+xml').documentElement;
 dog.id='beat-dog';
 dog.setAttribute('aria-hidden','true');
 dog.setAttribute('viewBox','-310 -45 1200 1200');
 dog.querySelector('#haunches')!.insertAdjacentHTML('beforebegin',`
 <g id="beat-tail">
 <path fill="url(#coat)" stroke="#170f12" stroke-width="9" d="M287 619C440 677 545 645 632 608C659 596 664 616 644 635Q505 765 287 717C230 707 229 615 287 619Z"/>
 <path fill="#64535a" d="M441 653Q542 653 629 614Q553 663 441 653Z"/>
 <path fill="#f7dcbb" d="M592 638Q603 630 620 627L613 649L595 659Z"/>
 </g>
 <path fill="#281f23" stroke="#140f11" stroke-width="9" d="M262 732Q395 532 471 638C535 728 464 802 419 822Q447 892 404 891Q334 891 347 831Z"/>`);
 const head=dog.querySelector('#head')!;
 const pivot=document.createElementNS("http://www.w3.org/2000/svg",'g');
 pivot.id='beat-nod';
 // Drag and tap can overlap. Keep the turn outside the tap pivot so
 // releasing a drag never replaces an in-progress dip.
 const turn=document.createElementNS('http://www.w3.org/2000/svg','g');
 turn.id='beat-turn';
 head.replaceWith(turn);turn.append(pivot);pivot.append(head);
 const node=document.createElement('div');
 node.className='uno uno-animated pulse-dog';
 node.setAttribute('aria-hidden','true');
 const classic = classicDrawing(happy);
 classic.root.classList.add('classic-beat');
 classic.root.setAttribute('viewBox','-12 -12 344 344');
 // The drawing already rotates around its neck. Apply the CSS pivot on
 // a parent so it doesn't offset the authored SVG rotation a second time.
 const classicHead = classic.part('head'), gazeGroup = classic.part('eyes');
 const face = group('classic-nod');
 classicHead.replaceWith(face);
 face.append(classicHead);
 const wag = classic.part('tail'), strokes = wag.querySelectorAll('path'), tip = wag.querySelector('ellipse')!;
 node.append(dog,classic.root);
 const tail=dog.querySelector<SVGGElement>('#beat-tail')!;
 pivot.classList.add('uno-head');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 // Leave the collar and neck fixed. Turn the muzzle farther than the
 // forehead, with a smaller offset for the eyes and brows.
 const eyes=dog.querySelector<SVGGElement>('#eyes')!;
 // Keep the tap on a separate transform. Firefox can otherwise leave a
 // finishing tap's translate in place of the next tempo drag's CSS translate.
 const snout=group('tap-snout');
 const smile=head.querySelector('#smile')!;
 smile.before(snout);
 snout.append(smile,head.querySelector('#muzzle')!);
 const gaze=eyes.querySelectorAll<SVGCircleElement>('circle');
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
   buddy?.root.remove();
   buddy=undefined;
   drawTail=undefined;
   const id=getBuddy();
   node.dataset.buddy=id;
   if(id==='Uno')return;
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
   buddy=welcome(id,family);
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
 const stopBuddy=subscribeBuddy(select);
 const stopTheme=subscribeTheme(theme=>{
   if(family===(theme==='classic'))return;
   family=theme==='classic';
   if(buddy)select();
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
   // Sample only on contact. A second tap may land mid-rebound.
   const tilt=getComputedStyle(pivot).transform;
   const lids=getComputedStyle(eyes).scale;
   const muzzle=getComputedStyle(snout).transform;
   const glance=getComputedStyle(gaze[0]!).transform;
   const classicDip=getComputedStyle(face).translate;
   const classicScale=getComputedStyle(face).scale;
   const classicGaze=getComputedStyle(gazeGroup).transform;
   stopPat();
   const pat=(part:SVGElement,frames:Keyframe[],duration:number)=>{
     pats.push(part.animate(frames,{duration,easing:'ease-in-out'}));
   };
   // Both drawings share the tap phase, even across a live appearance change.
   pat(face,[
     {translate:classicDip,scale:classicScale},
     {translate:'0 10px',scale:'1.035',offset:.4},
     {translate:'0 0',scale:'1'}
   ],280);
   pat(gazeGroup,[{transform:classicGaze},{transform:'translate(3px,2px)',offset:.32},{transform:'none'}],260);
   // Move toward the hand in perspective without flattening the skull.
   // The muzzle travels a little farther as the head tips down.
   pat(pivot,[
     {transform:tilt},
     {transform:'translateY(38px) scale(1.055)',offset:.34},
     {transform:'translateY(35px) scale(1.052)',offset:.49},
     {transform:'none'}
   ],280);
   pat(snout,[
     {transform:muzzle},{transform:'translateY(9px)',offset:.43},{transform:'none'}
   ],280);
   // A quick glance away precedes the dip. The eyelids soften as the hand lands.
   pat(eyes,[{scale:lids},{scale:'1 .76',offset:.42},{scale:'1 1'}],240);
   for(const dot of gaze)pat(dot,[{transform:glance},{transform:'translate(7px,6px)',offset:.32},{transform:'none'}],260);
 }
 function reset(){
   stopPat();
   node.classList.remove('uno-looking');
   tail.style.transform='';
   if(cat)return cat.look(0);
   if(buddy){
     buddy.part('nod').style.rotate='';
     for(const key of percy?['gaze-eye-left','gaze-eye-right']:['eyes','near-eye','far-eye']){
       const eye=buddy.parts.get(key);
       if(eye)eye.style.translate='';
     }
   }
 }

 const ears=dog.querySelector<SVGGElement>('#ears')!;
 const brows=dog.querySelector<SVGGElement>('#brows')!;
 const mirror=document.createElementNS('http://www.w3.org/2000/svg','g');
 mirror.classList.add('uno-tail-side');
 tail.classList.add('uno-tail');
 tail.replaceWith(mirror);mirror.append(tail);
 reduced.addEventListener('change',reset);
 return {
   node,nod:dip,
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
     if(active)node.style.setProperty('--gaze-y',(-angle*.32)+'px');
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
     if(!strength || getTheme()==='classic'){
       gazeGroup.style.translate=strength?'0 '+(-3*strength)+'px':'';
       classic.part('folded-ears').style.translate=strength?'0 '+(2*strength)+'px':'';
       if(strength)return;
     }
     brows.style.transform=strength?'translateY('+(-12-8*strength)+'px)':'';
     ears.style.rotate=strength?4*strength+'deg':'';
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
     if(!playing || getTheme()==='classic'){
       // Fold the tip behind the haunch before changing sides. The lowest
       // point falls on the beat even when the tempo changes mid-swing.
       const reach=sides?Math.sin(Math.abs(swing)*Math.PI/2):1;
       const x=194+106*reach;
       const y=!playing||mode==='edges'?177:258-86*Math.sin(Math.PI*fraction)**2;
       const d=`M194 256 C${194+80*reach} 266 ${x} ${y+18} ${x} ${y}`;
       for(const path of strokes)path.setAttribute('d',d);
       tip.setAttribute('cx',String(x));
       tip.setAttribute('cy',String(y));
       wag.setAttribute('transform',sides&&swing>0?'translate(320 0) scale(-1 1)':'');
       if(playing)return;
     }
     mirror.style.transform=sides&&swing>0?'scaleX(-1)':'';
     const degrees=!playing||mode==='edges'?0:sides?-76+72*Math.abs(swing):-36+60*angle/25;
     tail.style.transform='rotate('+degrees+'deg)';
   },
   dispose(){stopIdle?.();stopBuddy();stopTheme();reset();reduced.removeEventListener('change',reset)}
 };
}
