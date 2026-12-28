// Trooper on the snare. left and right: 1 = stick raised and ready, 0 = tip on the drumhead. Same stick timing as Uno's, on Trooper's own arms.
import {head,P,ink,C} from './figure.js';import {drumKit} from '../storybook/drum-kit.js';import {limb} from '../uno/story/trot.js';
// Framed like Uno's, for the same pad and header slots.
export const BOX='-368 -75 1300 1110',MID=278;
const INK='#2a1512',f1=v=>v.toFixed(1),B=(d,w=15)=>P(d,INK,`stroke="${INK}" stroke-width="${w}"`);
// He sits square to us behind the drum. Everything here is drawn for that view: shoulders either side of a white chest, arms that
// come out of the shoulder line, elbows wide of his ribs, and the forearm swinging from the elbow.
const X=MID;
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
  `<g transform="translate(${X} 552) rotate(${f1(9*dip)})"><circle r="13" cy="4" fill="none" stroke="${INK}" stroke-width="10"/><circle r="13" cy="4" fill="none" stroke="#d8d0c8" stroke-width="4.5"/>${P('M-2 16C20 16 32 30 30 50C27 70 10 80-6 76C-24 71-32 54-28 38C-24 23-15 16-2 16Z','#3f6aa8',`stroke="${INK}" stroke-width="6"`)}${P('M-15 34H17M1 34V65','none','stroke="#fff3dc" stroke-linecap="butt" stroke-width="7.5"')}</g>`;
const {snare,arm,hand}=drumKit({id:'trooper',mid:MID,C});
export function drummer({left=1,right=1,blink=0,look={},pose={},box=BOX}={}){const l=arm(true,left),r=arm(false,right),down=Math.max(1-left,1-right),dip=(1-left)-(1-right),at=pose.headAt||[0,0],
    q={gaze:[-5*dip-1,1+5*down],worry:.15,mouth:.24+.2*down,earN:-9*down,earF:-9*down,blink,...look},w=(pose.wag||0);
  const tail=limb([[X+214,800],[X+318,872],[X+416,862],[X+496,766]],[27,22,17,7]);
  return `<svg xmlns="http://www.w3.org/2000/svg" data-drawing="trooper/drum" viewBox="${box}" role="img"><title>Trooper drumming</title><g stroke-linejoin="round" stroke-linecap="round"><g transform="rotate(${f1(w)} ${X+230} 900)">${B(tail.d)+P(tail.d,C.shade)+clip('t',tail.d,P(`M${X+420} 840L${X+440} 872L${X+462} 850L${X+520} 880L${X+520} 740L${X+420} 740Z`,C.white))}</g>`+
    torso(dip)+l.svg+r.svg+band(dip)+
    `<g id="trooper-head" transform="translate(${f1(X+18-5*dip+at[0])} ${f1(262+14*down+at[1])}) rotate(${f1(-3.2*dip+(pose.headTurn||0))} 0 130)">${head({look:q})}</g>`+
    l.fore+r.fore+snare+hand(true,left,l.wr,l.el)+hand(false,right,r.wr,r.el)+'</g></svg>';}
