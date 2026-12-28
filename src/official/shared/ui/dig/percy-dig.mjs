// Percy tossing dirt up with a spade held in his teeth: one still. He sits back on his haunches and heaves; the ground is y 0, facing screen left.
import {percy,paint,opt} from './percy-fig.mjs';
import {curve} from '../uno/story/tail.js';
import {full} from '../storybook/napper.js';
const I='#120d12',c=p=>curve(p,true),P=(d,f,x='')=>`<path d="${d}" fill="${f}" ${x}/>`;
const A='#b0845a',B='#94683f',L='#cfa677';
let sd=31;const rnd=()=>(sd=(sd*16807)%2147483647)/2147483647;
const crumb=(x,y,r)=>{const o=rnd()*6;return c([...Array(6)].map((_,i)=>{const a=i*1.0472+o,k=r*(.8+.4*rnd());return [x+k*1.15*Math.cos(a),y+k*.92*Math.sin(a)];}));};
// The spade lies along x with his teeth at 0. The blade is to the left. A short garden spade: wooden handle, steel blade, D grip.
export function spade({small=false,rim=null,rimW=26}={}){
  const w=small?30:13,shaft='M-392 -17L262 -15L262 15L-392 17Z',blade=c([[-372,-30],[-392,-84,1],[-470,-92],[-560,-84],[-628,-46],[-668,0],[-628,46],[-560,84],[-470,92],[-392,84,1],[-372,30]]),grip='M250 -20C300 -24 330 -78 392 -78Q420 -78 420 -46V46Q420 78 392 78C330 78 300 24 250 20Z',hole='M318 0C340 -10 350 -42 380 -42Q388 -42 388 -30V30Q388 42 380 42C350 42 340 10 318 0Z';
  if(rim)return [shaft,blade,grip].map(d=>P(d,rim,`stroke="${rim}" stroke-width="${w+rimW}"`)).join('');
  const ink=`stroke="${I}" stroke-width="${w}"`;
  return P(shaft,I,ink)+P(blade,I,ink)+P(grip+hole,I,ink+' fill-rule="evenodd"')+P(shaft,'#c98f4e')+P('M-380 -15L262 -13L262 -3L-380 -4Z','#e8bd7c')+P('M-380 8L262 7L262 15L-380 17Z','#96622f')+
    P(blade,'#8f979c')+P(c([[-384,-66],[-470,-80],[-556,-72],[-618,-38],[-650,-4],[-560,-26],[-470,-36],[-392,-30]]),'#c4ccd0')+P(c([[-392,58],[-470,66],[-552,60],[-622,30],[-600,60],[-556,80],[-470,88],[-396,80]]),'#697176')+(small?'':P('M-392 -5L-520 -3L-520 3L-392 5Z','#5c6468'))+P('M-400 -24L-352 -22L-352 22L-400 24Z','#5c6468',`stroke="${I}" stroke-width="7"`)+
    P(grip+hole,'#c98f4e','fill-rule="evenodd"')+P('M262 -14C310 -20 336 -70 392 -70Q410 -70 412 -50C380 -62 350 -40 330 -16Z','#e8bd7c');
}
export const POSE={lean:7,reach:16,beg:.55,wag:7,gaze:[-6,-5],head:[8,-6,17],brow:7,ear:7,mouth:.42,tongue:0,spade:16,grip:[-104,62]};
export function toss(o={}){
  const {spade:a,grip:g,small=false,rim=null,rimW=small?24:14,...q}={...POSE,...o};
  const place=`translate(${g}) rotate(${a})`,pose=full({...q});Object.assign(pose,q);
  const draw=(r)=>{Object.assign(opt,{small,rim:r,rimW});pose.held=`<g id="percy-spade${r?'-rim':''}" transform="${place} translate(26 0) scale(.86)">${spade({small,rim:r,rimW})}</g>`;return percy(pose,0);};
  return {defs:`<defs>${paint}</defs>`,svg:(rim?draw(rim):'')+draw(null)};
}
// The load leaves the blade: `at` is the middle of the blade on the page. Up, a little back over his shoulder, spreading as it goes.
export function load([x,y],small=false){sd=31;let s='';
  if(small){for(const [u,v,r,k] of [[-60,-70,40,A],[20,-90,44,L],[-10,-190,38,B],[80,-210,34,A],[-90,-230,30,L],[30,-320,32,A],[130,-340,26,L],[-40,-410,26,B],[90,-460,22,A]])s+=P(crumb(x+u,y+v,r*1.15),k,'stroke="#6b4532" stroke-width="12"');return s;}
  // a heap still on the blade, then the throw
  for(let i=0;i<34;i++){const u=rnd()*2-1,h=70*(1-u*u);s+=P(crumb(x+92*u,y+22+u*46-h*rnd(),21*(.5+.6*rnd())),[A,B,A,L,L][i%5]);}
  for(let i=0;i<95;i++){const t=Math.pow(rnd(),1.15),sp=(70+130*t)*(rnd()*2-1),v=-50-400*t,u=40*t+sp;s+=P(crumb(x+u,y+v,(25-14*t)*(.45+.75*rnd())),[A,B,A,L,L][i%5]);}
  return s;}
