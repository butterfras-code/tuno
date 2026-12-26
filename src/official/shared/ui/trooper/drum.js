// Trooper on the snare. left and right: 1 = stick raised and ready, 0 = tip on the drumhead. Same stick timing as Uno's, on Trooper's own arms.
import {head,P,ink,C} from './figure.js';import {limb,lerp} from '../uno/story/trot.js';import {curve} from '../uno/story/tail.js';
// Framed like Uno's, for the same pad and header slots.
export const BOX='-368 -75 1300 1110',MID=278;
const INK='#2a1512',f1=v=>v.toFixed(1),B=(d,w=15)=>P(d,INK,`stroke="${INK}" stroke-width="${w}"`);
const snare=`<g transform="translate(${MID} 905) rotate(-2) scale(4.3)" stroke="#342528" stroke-width="2.3" stroke-linejoin="round"><path d="M-61-25V29C-54 53 56 53 61 29V-25Z" fill="#a32b27"/><path d="M-45-12V30Q-11 45 32 34V-8Z" stroke="none" fill="#e84e37"/><path d="M-61 21C-47 44 53 43 61 21V30C48 54-46 55-61 30Z" fill="#ffbc51"/>${[0,1,2,3,4].map(i=>{const y=(-13+Math.sin(i*Math.PI/4)*10).toFixed(1);return `<path d="M${i*26-52} ${y}v38" stroke-width="6.4"/><path d="M${i*26-52} ${y}v38" stroke="#ffe7a0" stroke-width="2.6"/>`;}).join('')}<path d="M-61-26C-56 1 54 1 61-26V-15C56 11-56 11-61-15Z" fill="#ffb341"/><ellipse cy="-25" rx="61" ry="20" fill="#f7dbb1"/><ellipse class="drumhead" cy="-26" rx="54" ry="15" fill="#fff7dc" stroke="#b98460" stroke-width="1.6"/></g>`;
// He sits square to us behind the drum. Everything here is drawn for that view: shoulders either side of a white chest, arms that
// come out of the shoulder line, elbows wide of his ribs, and the forearm swinging from the elbow.
const X=MID,pt=(L,x,y)=>[X+(L?-x:x),y];
const bodyD=`M${X-70} 300C${X-104} 350 ${X-118} 410 ${X-150} 476C${X-178} 520 ${X-182} 580 ${X-164} 650C${X-146} 720 ${X-132} 790 ${X-128} 880L${X+128} 880C${X+132} 790 ${X+146} 720 ${X+164} 650C${X+182} 580 ${X+178} 520 ${X+150} 476C${X+130} 420 ${X+122} 370 ${X+96} 300Z`;
const clip=(id,d,b)=>`<clipPath id="trooper-d-${id}"><path d="${d}"/></clipPath><g clip-path="url(#trooper-d-${id})">${b}</g>`;
const collar=`M${X-119} 384C${X-112} 470 ${X-52} 506 ${X} 506C${X+52} 506 ${X+112} 470 ${X+119} 384L${X+136} 426C${X+118} 512 ${X+56} 546 ${X} 546C${X-56} 546 ${X-118} 512 ${X-136} 426Z`;
const torso=(dip)=>`<ellipse cx="${X}" cy="1010" rx="330" ry="34" fill="#5b3a33" opacity=".16"/>`+
  // folded haunches either side of the drum
  [1,-1].map(s=>{const q=(x,y)=>`${X+s*x} ${y}`,D=`M${q(110,740)}C${q(176,716)} ${q(252,752)} ${q(286,836)}C${q(306,896)} ${q(300,950)} ${q(280,984)}L${q(110,990)}Z`,paw='M-52 0C-58-26-30-48 0-48C30-48 58-26 52 0C51 20 34 27 17 22C7 32-9 32-17 22C-34 27-51 20-52 0Z';
    return B(D)+P(D,s>0?C.shade:C.coat)+clip('h'+s,D,s>0?P(`M${q(110,700)}C${q(180,710)} ${q(236,752)} ${q(262,826)}C${q(220,790)} ${q(170,780)} ${q(110,790)}Z`,C.coat):P(`M${q(300,920)}C${q(284,830)} ${q(236,768)} ${q(180,744)}C${q(240,738)} ${q(310,800)} ${q(320,890)}Z`,C.lit))+
      `<g transform="translate(${X+s*300} 990)">${B(paw)+P(paw,C.white)+P(s>0?'M10-46C36-38 56-22 52 0C51 20 34 27 17 22C30 4 28-22 10-46Z':'M-52 0C-51 20-34 27-17 22C-9 32 7 32 17 22C34 27 51 20 52 0C40 12 24 8 14 4C4 14-10 12-18 4C-30 12-44 10-52 0Z',C.whiteShade)+ink('M-17 22C-23 11-21 0-14-8',[7,2])+ink('M17 22C11 11 13 0 19-8',[7,2])}</g>`;}).join('')+
  B(bodyD)+P(bodyD,C.coat)+clip('b',bodyD,
    P(`M${X+200} 440C${X+128} 520 ${X+128} 700 ${X+96} 880L${X+220} 880Z`,C.shade)+P(`M${X-200} 470C${X-150} 500 ${X-150} 560 ${X-160} 640L${X-200} 640Z`,C.lit)+
    // white from his throat to his belly, narrowing as it goes
    P(`M${X-86} 380L${X-92} 520L${X-80} 552L${X-88} 590L${X-66} 640L${X-68} 690L${X-44} 760L${X-40} 880L${X+44} 880L${X+46} 770L${X+66} 700L${X+62} 650L${X+84} 600L${X+76} 560L${X+90} 520L${X+86} 380Z`,C.white)+
    P(`M${X+90} 380L${X+90} 520L${X+76} 560L${X+84} 600L${X+62} 650L${X+66} 700L${X+46} 770L${X+44} 880L${X+4} 880C${X+22} 760 ${X+34} 660 ${X+30} 560L${X+20} 380Z`,C.whiteShade)+
    ink(`M${X-2} 640C${X+3} 680 ${X+3} 710 ${X-1} 744`,[1,7,1],C.whiteShade)+
    P(`M${X-170} 290L${X-150} 470C${X-110} 540 ${X-52} 572 ${X} 572C${X+56} 572 ${X+116} 540 ${X+150} 470L${X+170} 290Z`,C.deep)+P(`M${X-92} 290L${X-92} 520C${X-60} 554 ${X-30} 566 ${X} 566C${X+34} 566 ${X+64} 554 ${X+92} 520L${X+80} 290Z`,'#a88d83'))+
  '';
const band=dip=>  B(collar,13)+P(collar,'#3b221c')+P(`M${X-119} 384C${X-112} 470 ${X-52} 506 ${X} 506C${X+52} 506 ${X+112} 470 ${X+119} 384L${X+125} 402C${X+114} 488 ${X+54} 524 ${X} 524C${X-54} 524 ${X-114} 488 ${X-125} 402Z`,'#5a382b')+
  `<g transform="translate(${X} 552) rotate(${f1(9*dip)})"><circle r="13" cy="4" fill="none" stroke="${INK}" stroke-width="10"/><circle r="13" cy="4" fill="none" stroke="#d8d0c8" stroke-width="4.5"/>${P('M-2 16C20 16 32 30 30 50C27 70 10 80-6 76C-24 71-32 54-28 38C-24 23-15 16-2 16Z','#3f6aa8',`stroke="${INK}" stroke-width="6"`)}${P('M-17 40C-14 30-4 25 6 28C-3 34-10 42-11 55C-17 53-19 47-17 40Z','#9bbce2')}</g>`;
// k: 1 stick up, 0 stick on the drum. The shoulder barely moves, the elbow dips, the forearm does the work
const arm=(L,k)=>{const lift=Math.min(1.12,k),sh=pt(L,134,548),el=pt(L,214+34*(1-lift),728-34*(1-lift)-10*lift),wr=pt(L,...lerp([176,716],[232,592],lift)),up=lerp(sh,el,.55),
    // upper arm: rounded out of the shoulder, narrowing to the point of the elbow
    U=limb([pt(L,128,478),sh,up,lerp(sh,el,.88),lerp(sh,el,1.02+.06*lift)],[22,48,45,36,16]),
    F=limb([lerp(el,wr,-.24),lerp(el,wr,-.14),lerp(el,wr,.16),lerp(el,wr,.6),wr],[12,30,37,32,29]),side=(q,o)=>o===L?q.L:q.R;
  const uo=side(U,true),ui=side(U,false),fo=side(F,true),fi=side(F,false),mid=(a,b,i,t)=>lerp(a[i],b[i],t),n=L?'l':'r',lit=L?C.lit:C.coat;
  return {wr,el,svg:P(U.d,C.coat)+clip('u'+n,U.d,P(curve([mid(uo,ui,1,L?-.1:.6),mid(uo,ui,2,L?-.1:.55),mid(uo,ui,3,L?-.1:.6),mid(uo,ui,3,L?.2:1.1),mid(uo,ui,2,L?.26:1.1),mid(uo,ui,1,L?.3:1.1)],true),L?C.lit:C.shade)+
      P(curve([mid(uo,ui,2,.78),mid(uo,ui,3,.62),mid(uo,ui,4,.5),mid(uo,ui,4,1.4),mid(uo,ui,3,1.2),mid(uo,ui,2,1.1)],true),C.shade))+
      ink(curve([lerp(uo[0],uo[1],.55),...uo.slice(1)]),[2,9,10,9])+ink(curve([lerp(ui[1],ui[2],.35),...ui.slice(2)]),[1,8,8]),
    fore:B(F.d)+P(F.d,C.coat)+clip('f'+n,F.d,P(curve([mid(fo,fi,0,.6),mid(fo,fi,1,.66),mid(fo,fi,2,.68),mid(fo,fi,3,.68),mid(fo,fi,4,.68),mid(fo,fi,4,1.2),mid(fo,fi,2,1.2),mid(fo,fi,0,1.2)],true),C.shade)+P('M'+[mid(fo,fi,3,-.3),lerp(mid(fo,fi,3,.2),wr,.35),mid(fo,fi,3,.42),lerp(mid(fo,fi,3,.68),wr,.35),mid(fo,fi,3,1.3),[wr[0]+(L?60:-60),wr[1]-50],[wr[0]+(L?-60:60),wr[1]-50]].map(p=>p.map(f1).join(' ')).join('L')+'Z',C.white)+(L?P(curve([mid(fo,fi,1,-.1),mid(fo,fi,2,-.1),mid(fo,fi,4,-.1),mid(fo,fi,4,.18),mid(fo,fi,2,.22),mid(fo,fi,1,.2)],true),lit):''))};};
// His paw and the stick are one thing: the stick lies across his pads, his toes fold over it, and the whole hand turns at the wrist.
// Nothing sticks out behind. Drawn once with the stick pointing right, then turned.
const FIST='M-46 14C-56-10-48-36-26-46C-6-56 24-55 42-42C58-30 62-8 58 12C58 30 46 40 34 34C30 48 10 52 3 40C-4 53-24 50-28 38C-36 42-46 30-46 14Z';
const hand=(L,k,wr,el)=>{const a=(31-133*k)*Math.PI/180,g=Math.atan2(wr[1]-el[1],(wr[0]-el[0])*(L?1:-1)),n=L?'l':'r',s=L?1:-1,c=[wr[0]+s*24*Math.cos(g),wr[1]+24*Math.sin(g)],T=`translate(${f1(c[0])} ${f1(c[1])}) scale(${s} 1) rotate(${f1(a*180/Math.PI)})`;
  return `<g transform="${T}"><path d="M10-8L172-7V7L10 9Z" fill="#ffcb75" stroke="${INK}" stroke-width="8"/><path d="M50 4L168 3" stroke="#d9913f" stroke-width="5"/><ellipse class="stick-tip" cx="184" rx="21" ry="16" fill="#ffdf96" stroke="${INK}" stroke-width="8"/>${P(FIST,INK,`stroke="${INK}" stroke-width="14"`)+P(FIST,C.white)}</g>`+
    // light stays put while the hand turns
    `<clipPath id="trooper-d-h${n}"><path d="${FIST}" transform="${T}"/></clipPath><g clip-path="url(#trooper-d-h${n})">${P(`M${f1(c[0]+70)} ${f1(c[1]-34)}C${f1(c[0]+44)} ${f1(c[1]+22)} ${f1(c[0]+2)} ${f1(c[1]+34)} ${f1(c[0]-60)} ${f1(c[1]+26)}L${f1(c[0]-60)} ${f1(c[1]+80)}L${f1(c[0]+80)} ${f1(c[1]+80)}Z`,C.whiteShade)}</g>`+
    `<g transform="${T}">${ink('M34 35C28 18 28 0 34-18',[8,6,1])+ink('M3 41C-1 22 0 2 6-16',[8,6,1])+ink('M-28 39C-30 22-28 6-22-10',[8,6,1])}</g>`;};
export function drummer({left=1,right=1,blink=0,look={},pose={},box=BOX}={}){const l=arm(true,left),r=arm(false,right),down=Math.max(1-left,1-right),dip=(1-left)-(1-right),at=pose.headAt||[0,0],
    q={gaze:[-5*dip-1,1+5*down],worry:.15,mouth:.24+.2*down,earN:-9*down,earF:-9*down,blink,...look},w=(pose.wag||0);
  const tail=limb([[X+214,800],[X+318,872],[X+416,862],[X+496,766]],[27,22,17,7]);
  return `<svg xmlns="http://www.w3.org/2000/svg" data-drawing="trooper/drum" viewBox="${box}" role="img"><title>Trooper drumming</title><g stroke-linejoin="round" stroke-linecap="round"><g transform="rotate(${f1(w)} ${X+230} 900)">${B(tail.d)+P(tail.d,C.shade)+clip('t',tail.d,P(`M${X+420} 840L${X+440} 872L${X+462} 850L${X+520} 880L${X+520} 740L${X+420} 740Z`,C.white))}</g>`+
    torso(dip)+l.svg+r.svg+band(dip)+
    `<g id="trooper-head" transform="translate(${f1(X+18-5*dip+at[0])} ${f1(262+14*down+at[1])}) rotate(${f1(-3.2*dip+(pose.headTurn||0))} 0 130)">${head({look:q})}</g>`+
    l.fore+r.fore+snare+hand(true,left,l.wr,l.el)+hand(false,right,r.wr,r.el)+'</g></svg>';}
