// Uno digs to the right. Percy sits behind him, screen left, on top of the pile Uno has dug, and shovels it up and out of the hole.
// Percy's toss pose is his approved still (percy-dig.mjs), drawn by the same code. Page units; the ground is y 0.
import {toss,POSE} from './percy-dig.mjs';
import {headPlace} from './percy-fig.mjs';
import {full} from '../storybook/napper.js';
import {curve} from '../uno/story/tail.js';
import {parts,FILM,CYCLE} from './uno-film3.mjs';
export {FILM};
const rad=Math.PI/180,clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),ss=k=>{k=clamp(k);return k*k*(3-2*k);},mix=(a,b,k)=>Array.isArray(a)?a.map((v,i)=>mix(v,b[i],k)):a+(b-a)*k;
export const TOSS=2*CYCLE,FIRST=.1,TOSSES=3,RELEASE=.56;   // one toss for every two rounds of Uno's paws
const pickup=.3;
// hover over the pile, push the blade in, heave (the approved still), watch it go, come back down
const HOVER={lean:-7,reach:8,beg:0,wag:0,gaze:[-7,2],head:[-16,90,-34],brow:3,ear:0,mouth:.42,spade:-8};
const SCOOP={...HOVER,lean:-15,reach:4,gaze:[-8,5],head:[-46,176,-52],brow:0,ear:-4,spade:-13};
const HEAVE={lean:POSE.lean,reach:POSE.reach,beg:POSE.beg,wag:POSE.wag,gaze:POSE.gaze,head:POSE.head,brow:POSE.brow,ear:POSE.ear,mouth:POSE.mouth,spade:POSE.spade};
const OVER={...HEAVE,lean:9,head:[12,-12,21],spade:20,ear:12,beg:.7};
const K=[[0,HOVER],[.22,SCOOP],[.32,{...SCOOP,lean:-16}],[.6,OVER],[.76,HEAVE],[.92,HEAVE],[TOSS,HOVER]];
const EASE=[ss,ss,k=>{k=clamp(k);return k*k*(2.2-1.2*k);},ss,ss,ss];
const mixPose=(a,b,k)=>Object.fromEntries(Object.keys(a).map(n=>[n,mix(a[n],b[n],k)]));
export function percyAt(t){t=((t%FILM)+FILM)%FILM;const n=Math.floor((t-FIRST)/TOSS),u=t-FIRST-n*TOSS;let q=HOVER;
  if(t>=FIRST&&n<TOSSES){let i=0;while(K[i+1][0]<u)i++;q=mixPose(K[i][1],K[i+1][1],EASE[i]((u-K[i][0])/(K[i+1][0]-K[i][0])));}
  const e=FIRST+TOSS*TOSSES,p=t<FIRST?t+FILM-e:t-e,L=FILM-e+FIRST,idle=p>0&&p<L?Math.sin(Math.PI*p/L)**2:0,b=p>0?Math.sin(Math.PI*clamp((p-.45)/.18))**2:0;
  // while Uno sniffs, he waits: a glance up, a blink and a wag
  return {...q,head:[q.head[0],q.head[1]-22*idle,q.head[2]+9*idle],gaze:[q.gaze[0]+3*idle,q.gaze[1]-5*idle],brow:q.brow+5*idle,wag:q.wag+idle*8*Math.sin(p*13),blink:b};}
const bladeAt=q=>{const p=Object.assign(full(q),q),[x,y,r,s]=headPlace(p),g=POSE.grip,a=q.spade*rad,u=26+.86*-520,X=g[0]+u*Math.cos(a),Y=g[1]+u*Math.sin(a),b=r*rad;return [x+s*(X*Math.cos(b)-Y*Math.sin(b)),y+s*(X*Math.sin(b)+Y*Math.cos(b)),r+q.spade];};
const C=['#b0845a','#94683f','#b0845a','#cfa677','#cfa677'],P=(d,f,x='')=>`<path d="${d}" fill="${f}" ${x}/>`,INK='stroke="#6b4532" stroke-width="12"';
let sd=41;const rnd=()=>(sd=(sd*16807)%2147483647)/2147483647;
const crumb=r=>{const o=rnd()*6;return curve([...Array(6)].map((_,i)=>{const a=i*1.0472+o,k=r*(.8+.4*rnd());return [k*1.15*Math.cos(a),k*.92*Math.sin(a)];}),true);};
const heap=(n,cx,w,hh,r,big)=>[...Array(n)].map((_,i)=>{const u=rnd()*2-1,y=-6-hh*Math.pow(1-u*u,1.2)*rnd();return `<g transform="translate(${(cx+w*u).toFixed(0)} ${y.toFixed(0)})">${P(crumb(r*(.5+.7*rnd())),C[i%5],big?INK:'')}</g>`;}).join('');
export const TOP=310,UNO_X=2360;
// the pile: a flat top for Percy and a slope down to Uno's back feet. Heights are above the floor.
const EDGE=[[-110,0],[-40,120],[60,235],[180,TOP+6],[330,TOP+2],[560,TOP],[800,TOP],[1010,TOP-6],[1120,TOP-52],[1230,TOP-130],[1330,TOP-215],[1420,42],[1500,0]];
const top=x=>{let i=0;while(i<EDGE.length-2&&EDGE[i+1][0]<x)i++;const [a,h]=EDGE[i],[b,g]=EDGE[i+1];return h+(g-h)*clamp((x-a)/(b-a));};
const mound=big=>{const d=curve([...EDGE.map(([x,h])=>[x,-h]),[1300,12],[700,14],[60,12]],true),L=[];
  for(let i=0,n=big?75:400;i<n;i++){const x=-70+1530*rnd(),h=top(x),y=i%4?-h*Math.pow(rnd(),.8):-h+6*rnd();L.push([y,x]);}
  return P(d,'#845a37',big?'stroke="#6b4532" stroke-width="14"':'')+L.sort((a,b)=>a[0]-b[0]).map(([y,x],i)=>`<g transform="translate(${x.toFixed(0)} ${Math.min(-6,y+10).toFixed(0)})">${P(crumb((big?44:33)*(.5+.65*rnd())),C[i*7%5],big?INK:'')}</g>`).join('');};
const MOUND={full:mound(false),small:mound(true)};
// the loose crest in front of Percy, where the blade goes in
const PILE={full:[heap(75,225,235,215,25),heap(50,215,205,130,23)],small:[heap(16,225,190,180,46,true),heap(9,215,165,100,42,true)]};
const landing=k=>{const x=1330-480*k;return [UNO_X-x,top(x)-12];};
// the load: it sits on the blade from the scoop to the heave, then flies. h is where on the blade, in the blade's own turn.
const LOAD=(n,big)=>[...Array(n)].map((_,i)=>{const u=rnd()*2-1;return {h:[105*u,-8-62*(1-u*u)*rnd()],r:big?26+12*rnd():23*(.5+.65*rnd()),d:null,c:C[i%5],up:.62+.5*rnd(),side:rnd(),late:.05*rnd(),spin:(rnd()-.5)*420};}).map(q=>({...q,d:crumb(q.r)}));
const LOADS={full:[LOAD(46),LOAD(46),LOAD(46)],small:[LOAD(9,true),LOAD(9,true),LOAD(9,true)]};
const REL=bladeAt(percyAt(FIRST+RELEASE));
// `rise` is how far the dirt goes above the blade. `rim` is the height of the grass: dirt that comes down on it lands there.
export function tossed(t,{small=false,rise=560,out=null}={}){t=((t%FILM)+FILM)%FILM;let s='';const G=2600+rise*2.4;
  for(let n=0;n<TOSSES;n++){const t0=FIRST+n*TOSS;let a=t-t0;if(a<-1)a+=FILM;if(a<pickup)continue;
    for(const q of LOADS[small?'small':'full'][n]){let x,y,k=1,turn=0;const rel=RELEASE+q.late;
      if(a<rel){const [bx,by,br]=bladeAt(percyAt(t0+a)),z=br*rad,c=Math.cos(z),v=Math.sin(z);x=bx+q.h[0]*c-q.h[1]*v*.4;y=by+q.h[0]*v+q.h[1]*Math.abs(c)-6;k=ss((a-pickup)/.07);}
      else{const [bx,by,br]=bladeAt(percyAt(t0+rel)),z=br*rad,c=Math.cos(z),v=Math.sin(z),x0=bx+q.h[0]*c-q.h[1]*v*.4,y0=by+q.h[0]*v+q.h[1]*Math.abs(c)-6,h=rise*(out?.74+.62*q.up:q.up),vy=Math.sqrt(2*G*h),b=a-rel,end=out?(vy+Math.sqrt(Math.max(0,vy*vy-2*G*(y0-out.y))))/G:vy/G+.16;
        if(b>end)continue;const tx=out?out.x-out.w*q.side:x0-150+230*q.side;x=x0+(tx-x0)*b/end;y=y0-vy*b+G*b*b/2;k=1-ss((b-end+.12)/.12)*(out?.7:1);turn=q.spin*b;}
      s+=`<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${turn.toFixed(0)}) scale(${k.toFixed(2)})">${P(q.d,q.c,small?INK:'')}</g>`;}}
  return s;}
export const VIEW=[-130,-2160,2610,2210];
// the shadow and the pile never move, so the app can draw them once, behind the animals (`ground: false`)
export const still=({hole=false,small=false}={})=>(hole||small?'':'<ellipse cx="1150" cy="8" rx="1080" ry="24" fill="#5b3a33" opacity=".16"/>')+MOUND[small?'small':'full']+`<g transform="translate(0 ${-TOP})">${PILE[small?'small':'full'][0]}</g>`;
export function pair(t,{hole=false,small=false,id='a',box=VIEW,rise,out,sil=false,ground=true,withUno=true}={}){
  const k=toss({...percyAt(t),small,rim:hole?'#a67c54':null}),u=parts(t,{hole,small,id:'uno-'+id,pair:landing}),pile=PILE[small?'small':'full'];
  const percy=(k.defs+`<g stroke-linejoin="round" stroke-linecap="round">${k.svg}</g>`).replaceAll('percy-',`p${id}-`),on=x=>`<g transform="translate(${UNO_X} -1085) scale(-1 1)">${x}</g>`,none=x=>sil?'':x;
  const up=x=>`<g transform="translate(0 ${-TOP})">${x}</g>`,far=out&&{...out,y:out.y+TOP};
  let g=(ground?none(still({hole,small})):'')+up(percy+none(tossed(t,{small,rise,out:far})+pile[1]))+(withUno?on(none(u.back)+u.uno+none(u.front)):'');
  if(sil)g=g.replace(/url\(#(uno-(?!a)[^)]*|p\w*-iris)\)/g,'#111').replace(/(fill|stroke)="#[^"]*"/g,'$1="#111"').replace(/opacity="[^"]*"/g,'');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.join(' ')}">${u.defs}${g}</svg>`;}
