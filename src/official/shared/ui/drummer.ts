import { getBuddy, subscribeBuddy } from '../../../shared/theme/buddy.ts';
import { group } from '../../../shared/ui/dog-artwork.ts';
import { onUnmount } from '../../../shared/ui/unmount.ts';
import { welcome as buddyDrawing, fur } from './buddies.ts';
import drum from '../../assets/character/classic/drum.svg' with {type:'text'};
import { classicDrawing } from './classic.ts';
import { getTheme, subscribeTheme } from '../../../shared/theme/state.ts';
import { drumming } from './uno/story/drumming.js';
import { drummer as trooperDrums } from './trooper/drum.js';

// The launcher and Uno234 share a 320 × 204 drawing stage.
export function dog(source:string,x:number,y:number,width:number,height:number){
  return source.replace(/ (width|height)="[^"]+"/g,'').replace('<svg ',`<svg x="${x}" y="${y}" width="${width}" height="${height}" `);
}
export const repeat=(length:number,fn:(i:number)=>string)=>Array.from({length},(_,i)=>fn(i)).join('');
export const ink='#342528';
const snare=`<g transform="translate(160 156) rotate(-3)" stroke="${ink}" stroke-width="3">
 <path d="M-61-25V29C-54 53 56 53 61 29V-25Z" fill="#a32b27"/>
 <path d="M-45-12V30Q-11 45 32 34V-8Z" stroke="none" fill="#e84e37"/>
 <path d="M-61 21C-47 44 53 43 61 21V30C48 54-46 55-61 30Z" fill="#ffbc51"/>
 ${repeat(5,i=>`<path d="M${i*26-52} ${-13+Math.sin(i*Math.PI/4)*10}v38" stroke-width="7"/><path d="M${i*26-52} ${-13+Math.sin(i*Math.PI/4)*10}v38" stroke="#ffe7a0"/>`)}
 <path d="M-61-26C-56 1 54 1 61-26V-15C56 11-56 11-61-15Z" fill="#ffb341"/>
 <ellipse cy="-25" rx="61" ry="20" fill="#f7dbb1"/>
 <ellipse class="drumhead" cy="-26" rx="54" ry="15" fill="#fff7dc" stroke="#b98460" stroke-width="2"/>
</g>`;
const paw=(x:number,y:number,angle:number)=>`<g transform="translate(${x} ${y}) rotate(${angle})" stroke="#170f15" stroke-width="2.5">
 <path fill="url(#coat)" d="M-16-6Q-17-18-1-17Q16-17 17-3C22 9 14 14 9 13Q3 19-5 15Q-15 16-17 7Z"/>
 <path fill="#53464a" stroke="none" d="M-14 2Q-17-16 1-15L10-11Q-7-12-14 2"/>
 <path fill="none" d="M-5 14Q-9 7-6 3M8 13Q4 9 6 2"/>
</g>`;
const arms=`<g stroke="#170f15" stroke-width="3">
 <path fill="url(#coat)" d="M129 94Q106 85 83 120Q80 146 117 140L137 123M192 94Q216 84 238 120Q244 146 203 140L184 120"/>
 <path fill="#53464a" stroke="none" d="M93 110Q110 91 123 95L108 104L113 103L91 118M201 95Q218 91 231 114L213 103Z"/>
</g>`;
const beat=(x:number,y:number,angle:number)=>`<g transform="translate(${x} ${y}) rotate(${angle})" stroke="${ink}" stroke-width="2">
 <g class="shaft"><path fill="#ffcb75" d="M-22-4L60-2V2L-22 5Q-26 0-22-4"/>
 <ellipse cx="63" rx="6" ry="5" fill="#ffdf96"/></g>
</g>`;
// The row of toes follows the shaft as the wrist turns.
const grip=(x:number,y:number,angle:number)=>beat(x,y,angle)+paw(x,y,angle);
// Arms, sticks and snare for the other Storybook buddies. Uno and Trooper bring their own.
const coat = `<defs><linearGradient id="coat" x2=".4" y2="1"><stop stop-color="#3c373c"/><stop offset=".56" stop-color="#262228"/><stop offset="1" stop-color="#211c1c"/></linearGradient></defs>`;
const drawingAt = (left:number, right:number)=>`${coat}${arms}${snare}
 <g class="stick-up">${grip(91,97,left)}</g>
 <g class="stick-down">${grip(228,106,right)}</g>
 <g class="drum-strike" fill="none" stroke="#fff9c3" stroke-width="4">
 <path d="M157 124L153 117M183 125L189 119M171 119L172 111"/>
 </g>
 <path fill="#46345e" d="M243 29L271 22V52a8 6-20 1 1-4-4V33L247 38V59a8 6-20 1 1-4-4Z"/>
`;

/** Decorative only. Pad input and count-in remain owned by the performance view. */
export function createDrummer() {
  const holder = document.createElement('span');
  holder.className = 'rhythm-drummer';
  holder.setAttribute('aria-hidden','true');
  // Both wrists start raised so the tips can strike opposite sides of the drumhead.
  holder.innerHTML = '<svg viewBox="0 0 256 218" stroke-linejoin="round" stroke-linecap="round"><g transform="translate(-29 4)">' +
    drawingAt(-92,266).replaceAll('id="','id="drum-').replaceAll('url(#','url(#drum-') + '</g></svg>';
  const classic = classicDrawing(drum);
  classic.root.classList.add('classic-drum');
  classic.root.setAttribute('viewBox','0 25 320 272.5');
  holder.append(classic.root);
  // Keep both wrist nodes in place through a preference change. A strike
  // already in progress continues on the same timeline and the same hand.
  const friends = holder.querySelector('svg')!;
  const story = friends.querySelector('g')!;
  const arms = story.querySelector('defs')!.nextElementSibling!;
  let own: ReturnType<typeof drumming> | undefined;
  const seated = ['head','neck','chest','haunches','tail'].map(classic.part);
  let replacement: SVGElement | undefined;
  const paints = new Map<Element,string>();
  function paint(node:Element, color:string) {
    paints.set(node,node.getAttribute('fill')!);
    node.setAttribute('fill',color);
  }
  // The cat has a narrower chest. Taper both forelegs into his bib while
  // keeping the original wrists and sticks on the drum contact timeline.
  const forelegs = [classic.part('left-arm').firstElementChild!, classic.part('right-arm').firstElementChild!,
    arms.firstElementChild!, arms.lastElementChild!];
  const originalPaths = forelegs.map(node=>node.getAttribute('d')!);
  const catArm = 'M123 172 Q104 168 81 187 Q78 205 98 208 Q115 209 129 189';
  const catPaths = [catArm,catArm,
    'M132 94 C115 93 100 100 88 115 C80 130 98 140 114 130 Q126 124 136 108 M190 94 C204 90 224 101 233 120 C239 137 219 142 206 132 Q193 121 186 109',
    'M104 108 Q117 95 131 98 Q119 101 114 110Z M197 97 Q209 96 221 111 Q207 102 197 102Z'];
  function select(){
    const id=getBuddy(), flat=getTheme()==='classic';
    holder.dataset.buddy=id;
    const paths = id==='Ollie' ? catPaths : originalPaths;
    forelegs.forEach((node,i)=>node.setAttribute('d',paths[i]!));
    replacement?.remove();
    for (const [node,color] of paints) node.setAttribute('fill',color);
    paints.clear();
    const playsHimself=!flat && (id==='Uno' || id==='Trooper');
    friends.classList.toggle('drum-friends',id==='Uno' || playsHimself);
    own?.dispose();own=undefined;
    if(playsHimself){own=id==='Uno' ? drumming() : drumming(trooperDrums);holder.append(own.root)}
    for(const part of seated)part.style.display=id==='Uno'?'':'none';
    if(id==='Uno' || (id==='Trooper' && !flat))return;
    const {root,parts}=id==='Trooper' ? buddyDrawing(id,true) : buddyDrawing(id,flat);
    for(const key of ['tail','haunches','forelegs','raised-paws','near-haunch','far-haunch','leg-left','leg-right','paw-left','paw-right','contact'])
      parts.get(key)?.remove();
    if(id==='Ollie'){
      parts.get('far-foreleg')?.remove();
      root.querySelector('path[id$="-Tail"]')?.remove();
      root.querySelector('[id$="-Torso"]')?.remove();
    }
    root.querySelectorAll('g > ellipse[fill$="-shade)"]').forEach(shadow=>shadow.remove());
    const [coat,toes,light]=fur[id];
    const art=group('drummer-buddy');
    art.append(...root.children);
    replacement=art;
    if(flat){
      art.setAttribute('transform',id==='Ollie'?'translate(49 18) scale(.62)':'translate(15 13)');
      classic.part('snare').before(art);
      for(const side of ['left','right']){
        paint(classic.part(side+'-arm').firstElementChild!,coat);
        paint(classic.part(side+'-paw').firstElementChild!,toes);
      }
    }else{
      art.setAttribute('transform',id==='Percy'?'translate(102 -5) scale(.28)':id==='Ollie'?'translate(67 -6) scale(.54)':'translate(97 -16) scale(.22)');
      arms.before(art);
      paint(arms.firstElementChild!,coat);
      paint(arms.lastElementChild!,light);
      for(const shaft of story.querySelectorAll('.shaft')) {
        // The stick's grip follows the same wrist as the shaft.
        const grip=shaft.parentElement!.nextElementSibling!;
        paint(grip.firstElementChild!,toes);
        paint(grip.children[1]!,light);
      }
    }
  }
  select();
  onUnmount(holder,subscribeBuddy(select));
  onUnmount(holder,subscribeTheme(select));
  // Uno faces us. His right paw is on the viewer's left.
  const impact = holder.querySelector('.drum-strike')!;
  const hands = [
    { wrist: holder.querySelector('.stick-up')!, angle:121, x:-19 },
    { wrist: holder.querySelector('.stick-down')!, angle:-106, x:4 },
  ];
  let index = 0;
  function cancel() {
    holder.getAnimations({subtree:true}).forEach(animation => animation.cancel());
    index = 0;
    own?.cancel();
  }
  // Holding a rhythm in the palette rests both sticks on the header's drum. The others use CSS.
  const press = (event: Event) => own?.hold(event.type==='pointerdown' && !!holder.closest('.brand') &&
    event.target instanceof Element && !!event.target.closest('.plan-token-palette button'));
  const presses = ['pointerdown','pointerup','pointercancel'];
  for (const type of presses) document.addEventListener(type,press);
  onUnmount(holder,() => {
    for (const type of presses) document.removeEventListener(type,press);
    own?.dispose();
  });
  function strike() {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !holder.isConnected) return;
    if (own) return own.strike();
    if (getTheme()==='classic') {
      const hand = classic.part(index ? 'right-wrist' : 'left-wrist');
      index = 1 - index;
      hand.getAnimations({subtree:true}).forEach(animation => animation.cancel());
      // Foreshorten the stick as it swings toward the viewer past the cheek.
      hand.querySelector('.shaft')!.animate([
        {scale:'1'}, {scale:'.58',offset:.11}, {scale:'1',offset:.27},
        {scale:'.58',offset:.53}, {scale:'1',offset:.8}, {scale:'1'},
      ],185);
      hand.animate([
        {transform:'rotate(-145deg)'},
        {transform:'rotate(-2deg)', offset:.27, easing:'ease-out'},
        {transform:'rotate(-151deg)', offset:.8},
        {transform:'rotate(-145deg)'},
      ],185);
      return;
    }
    const { wrist, angle, x } = hands[index]!;
    index = 1 - index;
    // Only replace this hand's previous rebound. Never queue delayed strokes.
    wrist.getAnimations({subtree:true}).forEach(animation => animation.cancel());
    impact.getAnimations().forEach(animation => animation.cancel());
    impact.setAttribute('transform', 'translate(' + x + ' 0)');
    const duration = 185;
    wrist.querySelector('.shaft')!.animate([
      {transform:'none'}, {transform:'scaleX(.52)',offset:.14},
      {transform:'none',offset:.27}, {transform:'scaleX(.52)',offset:.43},
      {transform:'none'},
    ],duration);
    wrist.animate([
      {transform:'none'},
      {transform:`rotate(${angle}deg)`, offset:.27, easing:'ease-out'},
      {transform:`rotate(${angle*.35}deg)`, offset:.62, easing:'ease-in-out'},
      {transform:'none'},
    ],duration);
    impact.animate([{opacity:0},{opacity:1,offset:.27},{opacity:0,offset:.7},{opacity:0}],duration);
  }
  return Object.assign(holder, {strike, cancel});
}
