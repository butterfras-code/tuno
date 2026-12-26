// The snare, and a pair of arms to play it: shoulder, elbow, forearm, and a paw closed round a stick.
// Trooper and Daisy sit behind it. Each brings a coat, a body, a head and a tail. Uno has arms of his own.
// `C` needs coat, lit, shade, white and whiteShade. White is the color of the paws. `socks` carries it up over the wrist.
import {P,ink} from '../trooper/figure.js';import {limb,lerp} from '../uno/story/trot.js';import {curve} from '../uno/story/tail.js';
export function drumKit({id,mid:MID,C,socks=true,line:INK='#2a1512'}){
const X=MID,f1=v=>v.toFixed(1),B=(d,w=15)=>P(d,INK,`stroke="${INK}" stroke-width="${w}"`),pt=(L,x,y)=>[X+(L?-x:x),y];
const clip=(n,d,b)=>`<clipPath id="${id}-d-${n}"><path d="${d}"/></clipPath><g clip-path="url(#${id}-d-${n})">${b}</g>`;
const snare=`<g transform="translate(${MID} 905) rotate(-2) scale(4.3)" stroke="#342528" stroke-width="2.3" stroke-linejoin="round"><path d="M-61-25V29C-54 53 56 53 61 29V-25Z" fill="#a32b27"/><path d="M-45-12V30Q-11 45 32 34V-8Z" stroke="none" fill="#e84e37"/><path d="M-61 21C-47 44 53 43 61 21V30C48 54-46 55-61 30Z" fill="#ffbc51"/>${[0,1,2,3,4].map(i=>{const y=(-13+Math.sin(i*Math.PI/4)*10).toFixed(1);return `<path d="M${i*26-52} ${y}v38" stroke-width="6.4"/><path d="M${i*26-52} ${y}v38" stroke="#ffe7a0" stroke-width="2.6"/>`;}).join('')}<path d="M-61-26C-56 1 54 1 61-26V-15C56 11-56 11-61-15Z" fill="#ffb341"/><ellipse cy="-25" rx="61" ry="20" fill="#f7dbb1"/><ellipse class="drumhead" cy="-26" rx="54" ry="15" fill="#fff7dc" stroke="#b98460" stroke-width="1.6"/></g>`;
// k: 1 stick up, 0 stick on the drum. The shoulder barely moves, the elbow dips, the forearm does the work
const arm=(L,k)=>{const lift=Math.min(1.12,k),sh=pt(L,134,548),el=pt(L,214+34*(1-lift),728-34*(1-lift)-10*lift),wr=pt(L,...lerp([176,716],[232,592],lift)),up=lerp(sh,el,.55),
    // upper arm: rounded out of the shoulder, narrowing to the point of the elbow
    U=limb([pt(L,128,478),sh,up,lerp(sh,el,.88),lerp(sh,el,1.02+.06*lift)],[22,48,45,36,16]),
    F=limb([lerp(el,wr,-.24),lerp(el,wr,-.14),lerp(el,wr,.16),lerp(el,wr,.6),wr],[12,30,37,32,29]),side=(q,o)=>o===L?q.L:q.R;
  const uo=side(U,true),ui=side(U,false),fo=side(F,true),fi=side(F,false),mid=(a,b,i,t)=>lerp(a[i],b[i],t),n=L?'l':'r',lit=L?C.lit:C.coat;
  return {wr,el,svg:P(U.d,C.coat)+clip('u'+n,U.d,P(curve([mid(uo,ui,1,L?-.1:.6),mid(uo,ui,2,L?-.1:.55),mid(uo,ui,3,L?-.1:.6),mid(uo,ui,3,L?.2:1.1),mid(uo,ui,2,L?.26:1.1),mid(uo,ui,1,L?.3:1.1)],true),L?C.lit:C.shade)+
      P(curve([mid(uo,ui,2,.78),mid(uo,ui,3,.62),mid(uo,ui,4,.5),mid(uo,ui,4,1.4),mid(uo,ui,3,1.2),mid(uo,ui,2,1.1)],true),C.shade))+
      ink(curve([lerp(uo[0],uo[1],.55),...uo.slice(1)]),[2,9,10,9])+ink(curve([lerp(ui[1],ui[2],.35),...ui.slice(2)]),[1,8,8]),
    fore:B(F.d)+P(F.d,C.coat)+clip('f'+n,F.d,P(curve([mid(fo,fi,0,.6),mid(fo,fi,1,.66),mid(fo,fi,2,.68),mid(fo,fi,3,.68),mid(fo,fi,4,.68),mid(fo,fi,4,1.2),mid(fo,fi,2,1.2),mid(fo,fi,0,1.2)],true),C.shade)+(socks?P('M'+[mid(fo,fi,3,-.3),lerp(mid(fo,fi,3,.2),wr,.35),mid(fo,fi,3,.42),lerp(mid(fo,fi,3,.68),wr,.35),mid(fo,fi,3,1.3),[wr[0]+(L?60:-60),wr[1]-50],[wr[0]+(L?-60:60),wr[1]-50]].map(p=>p.map(f1).join(' ')).join('L')+'Z',C.white):'')+(L?P(curve([mid(fo,fi,1,-.1),mid(fo,fi,2,-.1),mid(fo,fi,4,-.1),mid(fo,fi,4,.18),mid(fo,fi,2,.22),mid(fo,fi,1,.2)],true),lit):''))};};
// His paw and the stick are one thing: the stick lies across his pads, his toes fold over it, and the whole hand turns at the wrist.
// Nothing sticks out behind. Drawn once with the stick pointing right, then turned.
const FIST='M-46 14C-56-10-48-36-26-46C-6-56 24-55 42-42C58-30 62-8 58 12C58 30 46 40 34 34C30 48 10 52 3 40C-4 53-24 50-28 38C-36 42-46 30-46 14Z';
const hand=(L,k,wr,el)=>{const a=(31-133*k)*Math.PI/180,g=Math.atan2(wr[1]-el[1],(wr[0]-el[0])*(L?1:-1)),n=L?'l':'r',s=L?1:-1,c=[wr[0]+s*24*Math.cos(g),wr[1]+24*Math.sin(g)],T=`translate(${f1(c[0])} ${f1(c[1])}) scale(${s} 1) rotate(${f1(a*180/Math.PI)})`;
  return `<g transform="${T}"><path d="M10-8L172-7V7L10 9Z" fill="#ffcb75" stroke="${INK}" stroke-width="8"/><path d="M50 4L168 3" stroke="#d9913f" stroke-width="5"/><ellipse class="stick-tip" cx="184" rx="21" ry="16" fill="#ffdf96" stroke="${INK}" stroke-width="8"/>${P(FIST,INK,`stroke="${INK}" stroke-width="14"`)+P(FIST,C.white)}</g>`+
    // light stays put while the hand turns
    `<clipPath id="${id}-d-h${n}"><path d="${FIST}" transform="${T}"/></clipPath><g clip-path="url(#${id}-d-h${n})">${P(`M${f1(c[0]+70)} ${f1(c[1]-34)}C${f1(c[0]+44)} ${f1(c[1]+22)} ${f1(c[0]+2)} ${f1(c[1]+34)} ${f1(c[0]-60)} ${f1(c[1]+26)}L${f1(c[0]-60)} ${f1(c[1]+80)}L${f1(c[0]+80)} ${f1(c[1]+80)}Z`,C.whiteShade)}</g>`+
    `<g transform="${T}">${ink('M34 35C28 18 28 0 34-18',[8,6,1])+ink('M3 41C-1 22 0 2 6-16',[8,6,1])+ink('M-28 39C-30 22-28 6-22-10',[8,6,1])}</g>`;};
return {snare,arm,hand};
}
