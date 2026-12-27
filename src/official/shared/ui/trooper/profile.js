// Trooper's head from the side, facing screen left. Origin is the middle of his skull; level when rot = 0.
// A high round forehead, a hard stop, a short deep muzzle, the ear hanging from the back corner of the skull.
import {curve} from '../uno/story/tail.js';
import {ink,P,C} from './figure.js';import {clamp} from './time.js';
const INK='#2a1512',B=d=>P(d,INK,`stroke="${INK}" stroke-width="15"`);
export const POLL=[104,-68],THROAT=[44,112],CROWN=[4,-112],BROW=[-88,-52],NOSE=[-196,14];
const skull=curve([[-100,6],[-107,-20],[-101,-52],[-78,-82],[-32,-101],[24,-104],[74,-92],[112,-62],[126,-8],[112,60],[60,108],[-20,114],[-74,92],[-98,44]],true);
const muz=curve([[-60,-14],[-100,2],[-132,8],[-166,4],[-192,-4],[-207,8],[-207,30],[-202,52],[-198,76],[-184,97],[-152,106],[-112,106],[-76,100],[-50,84],[-38,36]],true);
const jawAt=m=>{const a=-m*17*Math.PI/180,h=[10,50],r=([x,y,w=1])=>{const c=Math.cos(a*w),s=Math.sin(a*w),X=x-h[0],Y=y-h[1];return [h[0]+X*c-Y*s,h[1]+X*s+Y*c];};
  return {r,d:curve([[-56,78,.2],[-110,92,.9],[-160,92],[-188,84],[-198,96],[-192,114],[-168,122],[-110,126,.9],[-50,126,.5],[20,122,.2],[60,90,0],[0,50,0]].map(r),true)};};
const EAR=(sw)=>{// sw degrees: + swings the tip forward toward his eye
  return `rotate(${(sw).toFixed(1)} 58 -78)`;};
const ear=curve([[16,-74],[38,-100],[72,-102],[98,-78],[107,-40],[101,2],[86,38],[74,43],[62,30],[52,2],[40,-28],[24,-54]],true);
const farEar=curve([[4,-96],[18,-122],[46,-128],[70,-112],[78,-92],[40,-84]],true);
export const outline=({mouth=0,ear:e=0,earF=0}={})=>`<g transform="translate(0 ${(-earF*.5).toFixed(1)}) rotate(${(earF*.5).toFixed(1)} 40 -96)">${B(farEar)}</g>`+B(jawAt(mouth).d)+B(skull)+B(muz);
// look: blink 0..1, gaze [x,y], worry 0..1, mouth 0..1, ear, earF, squash 0..1 bunches the brow when it is pressed on something
// Every piece is always in the drawing and hidden when it is not wanted, so his head is one drawing in every pose.
const when=(on,b)=>`<g display="${on?'inline':'none'}">${b}</g>`;
export function prohead({blink=0,gaze=[0,0],worry=0,mouth=0,ear:e=0,earF=0,press=0,uid='p'}={}){
  const J=jawAt(mouth),clip=(n,d,b)=>`<clipPath id="${uid}-${n}"><path d="${d}"/></clipPath><g clip-path="url(#${uid}-${n})">${b}</g>`,o=clamp(mouth*5);
  const eyeY=-6,ex=-62,open=curve([[ex-20,eyeY+4],[ex-14,eyeY-11],[ex,eyeY-16],[ex+15,eyeY-8],[ex+22,eyeY+7],[ex+9,eyeY+15],[ex-9,eyeY+14]],true),
    rim=curve([[ex-26,eyeY+8],[ex-19,eyeY-15],[ex,eyeY-22],[ex+20,eyeY-12],[ex+27,eyeY+9],[ex+13,eyeY+22],[ex-12,eyeY+21]],true),
    lidY=eyeY-30+58*clamp(blink*1.1),t=clamp((blink-.5)/.5);
  return `<g transform="translate(0 ${(-earF*.5).toFixed(1)}) rotate(${(earF*.5).toFixed(1)} 40 -96)">${P(farEar,C.shade)}${clip('fe',farEar,P(curve([[14,-104],[30,-124],[56,-118],[64,-96],[30,-86]],true),C.deep))}</g>`+
    // inside of the mouth, tongue, jaw
    when(o,P(curve([[-48,70],[-120,80],[-178,78],...[[-178,84],[-120,92,.9],[-56,84,.3]].map(J.r)],true),'#3a171b')+P(curve([[-60,76,.3],[-110,76,.85],[-160,72],[-176,82],[-150,96],[-90,96,.7]].map(J.r),true),'#d57a72',`opacity="${o}"`))+
    P(J.d,C.mask)+clip('j',J.d,P(curve([[-200,66],[-168,84],[-120,92,.9],[-128,104,.9],[-170,102],[-200,96]].map(J.r),true),'#7a6563')+P(curve([[-104,150,.9],[-92,96,.8],[-60,60,.4],[60,40,0],[80,150,0]].map(J.r),true),C.shade))+
    P(skull,C.coat)+clip('s',skull,
      // light from upper left: one plane over the forehead, one turning under the cheek
      P(curve([[-112,-20],[-96,-62],[-62,-96],[-10,-116],[50,-110],[104,-74],[70,-70],[20,-84],[-24,-82],[-60,-62],[-80,-34],[-90,-10]],true),C.lit)+
      P(curve([[140,-50],[96,-40],[70,24],[34,58],[-14,70],[-50,66],[-60,130],[60,140],[150,60]],true),C.shade))+
    P(muz,C.coat)+clip('m',muz,
      // white running down between his eyes and round the top of the muzzle, then the black mask
      P(curve([[-88,-34],[-110,-10],[-140,-4],[-178,-14],[-172,22],[-140,28],[-108,24],[-86,8]],true),C.white)+
      P(curve([[-222,-20],[-178,-10],[-162,18],[-134,26],[-108,34],[-84,50],[-62,70],[-34,84],[-40,124],[-220,124]],true),C.mask)+
      P(curve([[-156,40],[-124,42],[-98,58],[-82,76],[-104,86],[-132,78],[-152,62]],true),C.maskLit))+
    // forehead rolls into the bridge without a seam
    ink('M-102-12C-101 0-108 5-122 7',[1,6,2])+
    [[-136,64],[-119,72],[-126,54],[-106,66]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="2.8" fill="#120b0d"/>`).join('')+
    // lip line: from under the nose, round the flew, up to the corner
    ink('M-202 50C-200 74-196 92-178 101C-146 111-104 110-76 103C-60 99-48 92-42 84',[3,6,8,7,4])+when(mouth<.05,ink('M-42 84C-36 88-32 94-30 102',[4,5,1]))+
    // the edge of his jaw, so his head always sits in front of his neck
    ink('M-52 124C-10 126 34 122 62 104C92 84 112 52 118 14',[1,7,8,7,1])+
    // nose
    P(curve([[-166,-4],[-190,-9],[-210,2],[-215,22],[-207,40],[-186,42],[-172,28],[-162,12]],true),'#241a1e')+P(curve([[-170,-1],[-190,-5],[-204,4],[-188,3],[-173,8]],true),'#75656c')+P(curve([[-205,20],[-193,15],[-184,22],[-190,31],[-199,30]],true),'#0f090b')+
    // brow: a lit ridge, and the dark smudge that carries all his worry
    `<g transform="translate(${(-3*worry).toFixed(1)} ${(-10*worry+7*press).toFixed(1)}) rotate(${(16*worry-10*press).toFixed(1)} -70 -44) translate(-72 -36) scale(${(1-.12*t).toFixed(2)} ${(1-.5*t).toFixed(2)}) translate(72 36)">${P(curve([[-93,-22],[-97,-38],[-88,-52],[-72,-55],[-54,-46],[-44,-34],[-54,-27],[-74,-30],[-82,-18]],true),C.mask)}</g>`+
    when(press>.02,`<g opacity="${clamp(press).toFixed(2)}">${ink('M-96-62C-88-58-82-60-76-66',[1,5,1],C.shade)}${ink('M-84-78C-76-72-70-74-62-80',[1,5,1],C.shade)}</g>`)+
    P(rim,C.mask)+clip('e',open,P(open,'#d9b3a5')+`<g transform="translate(${(ex-5+gaze[0]).toFixed(1)} ${(eyeY-1+gaze[1]).toFixed(1)})"><ellipse rx="16" ry="17" fill="#5b2c18"/><path d="M-13 4A14 14 0 0 0 13 4Q0 13-13 4Z" fill="#a9622e"/><ellipse rx="10.5" ry="12" fill="#120b0d"/></g>`+
      P(`M${ex-40} ${eyeY-50}L${ex+44} ${eyeY-50}L${ex+44} ${lidY.toFixed(1)}Q${ex} ${(lidY+9).toFixed(1)} ${ex-40} ${lidY.toFixed(1)}Z`,C.mask))+
    when(t,clip('sh',rim,P(`M${ex-50} ${eyeY-50}L${ex+54} ${eyeY-50}L${ex+54} ${eyeY+2}Q${ex} ${(eyeY-20+46*t).toFixed(1)} ${ex-50} ${eyeY+2}Z`,C.coat,`stroke="${C.coat}" stroke-width="3"`))+when(t>.7,ink(`M${ex-22} ${eyeY-14}Q${ex} ${eyeY-24} ${ex+22} ${eyeY-10}`,[1,4,1],C.shade)))+
    when(blink<.45,`<g fill="#fff6e6"><circle cx="${(ex-11+gaze[0]*.6).toFixed(1)}" cy="${(eyeY-9+gaze[1]*.6).toFixed(1)}" r="5.2"/><circle cx="${(ex+3+gaze[0]*.6).toFixed(1)}" cy="${(eyeY+6+gaze[1]*.6).toFixed(1)}" r="2.1"/></g>`)+
    // near ear: a fold standing up off the skull, then the flap falling past the cheek
    `<g transform="${EAR(e)}">`+P(ear,INK,`stroke="${INK}" stroke-width="11"`)+P(ear,C.shade)+clip('ea',ear,P(curve([[4,-76],[36,-112],[80,-112],[116,-78],[112,-36],[92,-56],[68,-68],[44,-64],[24,-44]],true),C.coat)+P(curve([[20,-78],[40,-97],[70,-97],[54,-88],[36,-74]],true),C.lit)+P(curve([[46,0],[62,-8],[72,20],[80,50],[54,50]],true),C.deep))+ink('M24-48C42-62 66-66 92-52',[1,5,1],C.deep)+'</g>';
}
