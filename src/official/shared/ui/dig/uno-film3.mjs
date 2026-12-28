// Uno digging, moving. Every pose comes from the approved still's own drawing code (uno-dig2.mjs); at phase 0 the figure IS the approved still.
// One cycle = one sweep of each front paw. The film is a burst of digging, then a short stop to sniff the dirt, then round again.
import {dig,POSE} from './uno-dig3.mjs';
import {curve} from '../uno/story/tail.js';
const TAU=Math.PI*2,rad=Math.PI/180,mix=(a,b,k)=>a+(b-a)*k,clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),ss=k=>{k=clamp(k);return k*k*(3-2*k);};
export const CYCLE=.7,REPS=5,EASE=.3,PAUSE=1.7;
const RUN=REPS*CYCLE+EASE;                       // easing in and out costs half of each ease, twice
export const FILM=RUN+PAUSE;
// phase in cycles at film time t: eases from rest, runs at full speed, eases to rest on a whole cycle
export const phaseAt=t=>{const v=1/CYCLE;if(t>=RUN)return REPS;const h=x=>v*x*x/(2*EASE);return t<EASE?h(t):t>RUN-EASE?REPS-h(RUN-t):v*(t-EASE/2);};
const timeAt=p=>{let a=0,b=RUN;for(let i=0;i<40;i++){const m=(a+b)/2;phaseAt(m)<p?a=m:b=m;}return (a+b)/2;};
// one paw through one cycle. Keys: [phase, ball x, ball y, pastern lean, toe droop]. 0 and .5 are the two paws of the approved still.
const KEYS=[[0,134,996,66,62],[.14,236,1022,52,74],[.3,408,1026,8,88],[.42,540,1014,-34,96],[.5,596,1002,-52,94],[.59,586,966,-66,112],[.71,478,950,-58,122],[.82,244,952,36,78],[.92,140,938,62,54]];
const N=KEYS.length,D=KEYS.map((k,i)=>{const a=KEYS[(i-1+N)%N],b=KEYS[(i+1)%N],h=((b[0]-a[0])+1)%1;return k.map((_,j)=>j?(b[j]-a[j])/h:0);});
export const paw=u=>{u=((u%1)+1)%1;let i=N-1;while(KEYS[i][0]>u)i--;const a=KEYS[i],b=KEYS[(i+1)%N],h=((b[0]-a[0])+1)%1,s=(u-a[0])/h,s2=s*s,s3=s2*s;
  const v=j=>(2*s3-3*s2+1)*a[j]+(s3-2*s2+s)*h*D[i][j]+(3*s2-2*s3)*b[j]+(s3-s2)*h*D[(i+1)%N][j];return {ball:[v(1),v(2)],lean:v(3),toes:v(4)};};
const turn=(d,[x,y])=>{const c=Math.cos(d*rad),s=Math.sin(d*rad),a=x-1034,b=y-440;return [a*c+b*s,-a*s+b*c];};
export function pose(ph,{rest=0,sniff=0,wag=0,blink=0}={}){
  const w=TAU*ph,live=1-rest,two=live*(1-Math.cos(2*w))/2,sway=live*Math.sin(w),hip=[POSE.hip[0]-7*two,POSE.hip[1]+5*two],drop=POSE.drop-1.5*two+2.6*sniff;
  const c0=turn(POSE.drop,[412,590]),c1=turn(drop,[412,590]),dx=c1[0]-c0[0]+hip[0]-POSE.hip[0],dy=c1[1]-c0[1]+hip[1]-POSE.hip[1];
  const near=paw(ph),far=paw(ph+.5),k=rest;      // resting: the swept-back paw comes forward and stands
  far.ball=[mix(far.ball[0],505,k),mix(far.ball[1],1056,k)-60*Math.sin(Math.PI*k)];far.lean=mix(far.lean,14,k);far.toes=mix(far.toes,12,k);
  near.ball=[mix(near.ball[0],352,k),mix(near.ball[1],1062,k)-46*Math.sin(Math.PI*k)];near.lean=mix(near.lean,16,k);near.toes=mix(near.toes,6,k);
  return {near,far,hip,drop,hp:[POSE.hp[0]+dx+5*sway-22*sniff,POSE.hp[1]+dy+9*two+62*sniff],ht:POSE.ht-3*two+2*sway-9*sniff,
    ear:POSE.ear+7*live*(Math.sin(2*w-1)+Math.sin(1))-6*sniff,blink,gaze:POSE.gaze,
    tail:t=>-14-100*t+(live*8*Math.sin(w-1.6*t)-live*8*Math.sin(-1.6*t)+wag)*(.35+.65*t)};}
export function at(t){t=((t%FILM)+FILM)%FILM;const p=t-RUN;if(p<=0)return pose(phaseAt(t)%1);
  const rest=ss(p/.3)*(1-ss((p-1.4)/.3)),sn=(a,b)=>Math.pow(Math.sin(Math.PI*clamp((p-a)/(b-a))),2),dip=ss((p-.15)/.3)*(1-ss((p-1.25)/.35));
  return pose(0,{rest,sniff:dip*(1-.2*sn(.5,.68)-.2*sn(.72,.9)),wag:9*Math.sin(TAU*(p-.3)/.45)*ss((p-.3)/.2)*(1-ss((p-1.2)/.2)),blink:sn(1.0,1.2)});}
// ---- dirt. Crumbs leave each paw as it sweeps back, pass between his back legs and drop on the pile behind him.
const C=['#b0845a','#94683f','#b0845a','#cfa677','#cfa677'],P=(d,f,x='')=>`<path d="${d}" fill="${f}" ${x}/>`,INK='stroke="#6b4532" stroke-width="12"';
let sd=23;const rnd=()=>(sd=(sd*16807)%2147483647)/2147483647;
const crumb=r=>{const o=rnd()*6;return curve([...Array(6)].map((_,i)=>{const a=i*1.0472+o,k=r*(.8+.4*rnd());return [k*1.15*Math.cos(a),k*.92*Math.sin(a)];}),true);};
const heap=(n,cx,w,hh,base,r)=>[...Array(n)].map((_,i)=>{const u=rnd()*2-1,y=base-hh*(1-u*u)*rnd();return `<g transform="translate(${(cx+w*u).toFixed(0)} ${y.toFixed(0)})">${P(crumb(r*(.5+.7*rnd())),C[i%5])}</g>`;}).join('');
const pile=heap(54,30,170,86,1078,21),pileFront=heap(14,60,110,20,1074,15),behind=heap(64,1290,215,62,1076,21);
const G=2700,spray=(n,big)=>[...Array(n)].map((_,i)=>{const f=i/n,vy=-(380+1050*Math.pow(rnd(),1.15)),r=big?25+12*rnd():26*(.4+.7*rnd()),land=1090+380*rnd();return {rel:.26+.22*f+.02*rnd(),vy,land,r,d:crumb(r),c:C[i%5],spin:(rnd()-.5)*500,dx:(rnd()-.5)*(big?20:80),dy:-34*rnd()};});
const SETS={full:[spray(34),spray(34),spray(34)],small:[spray(9,true),spray(9,true),spray(9,true)]};
// in the pair his dirt goes up onto the pile behind him. `pair(k)` gives a landing place (his own x, and height above the floor) for k from 0 to 1.
let PAIR=null;const PAIRED=q=>{const [land,h]=PAIR((q.land-1090)/380);return {...q,land,end:1085-h,vy:-Math.sqrt(2*G*(h+40+170*(-q.vy-380)/1050))};};
function flight(age,q,rel){if(PAIR)q=PAIRED(q);const [x0,y0]=paw(rel).ball,x=x0+q.dx,y=y0+34+q.dy,end=q.end??1064,tf=(-q.vy+Math.sqrt(q.vy*q.vy+2*G*(end-y)))/G;if(age<0||age>tf)return '';
  const k=clamp(age/.05),e=1-clamp((age-tf+.05)/.05);return [x+(q.land-x)*age/tf,y+q.vy*age+G*age*age/2,k*(.3+.7*e),q.spin*age];}
const drawn=(L,small)=>L.map(([a,q])=>{const f=flight(a,q,q.rel);return f?`<g transform="translate(${f[0].toFixed(1)} ${f[1].toFixed(1)}) rotate(${f[3].toFixed(0)}) scale(${f[2].toFixed(2)})">${P(q.d,q.c,small?INK:'')}</g>`:'';}).join('');
// crumbs hauled along by a paw while it sweeps
const HAUL=[...Array(9)].map((_,i)=>({x:22+58*rnd(),y:26+36*rnd()-20*rnd(),d:crumb(10+13*rnd()),c:C[i%5]}));
const haul=(u,small)=>{u=((u%1)+1)%1;if(u>.5)return '';const k=clamp(u/.1)*(1-clamp((u-.3)/.2)),[x,y]=paw(u).ball;return k<.02?'':HAUL.slice(0,small?2:9).map(h=>`<g transform="translate(${(x+h.x).toFixed(1)} ${(y+h.y).toFixed(1)}) scale(${(k*(small?1.5:1)).toFixed(2)})">${P(h.d,h.c,small?INK:'')}</g>`).join('');};
const smallHeap=(L)=>L.map(([x,y,r,c])=>`<g transform="translate(${x} ${y})">${P(crumb(r*1.2),c,INK)}</g>`).join('');
const sPile=smallHeap([[-20,1056,26,C[0]],[50,1036,34,C[3]],[124,1046,30,C[1]]]),sFront=smallHeap([[30,1064,22,C[3]],[200,1060,24,C[0]]]),sBehind=smallHeap([[1130,1056,28,C[0]],[1200,1050,34,C[3]],[1290,1040,34,C[1]],[1370,1046,36,C[0]],[1450,1058,26,C[3]]]);
export function dirt(t,{small=false,cycleOnly=false,pair=null}={}){PAIR=pair;const S=SETS[small?'small':'full'],list=[],len=cycleOnly?CYCLE:FILM,ph=cycleOnly?t/CYCLE:phaseAt(((t%FILM)+FILM)%FILM),resting=!cycleOnly&&((t%FILM)+FILM)%FILM>=RUN;t=((t%len)+len)%len;
  for(let s=0;s<(cycleOnly?2:REPS*2);s++)for(const q of S[cycleOnly?s:s%3]){const p=s/2+q.rel,te=cycleOnly?(p%1)*CYCLE:timeAt(Math.min(p,REPS));
    if(!cycleOnly&&p>REPS)continue;let a=((t-te)%len+len)%len;for(;a<1.4;a+=len)list.push([a,q]);}
  const nearU=ph,farU=ph+.5;return {back:(small?sPile:pile)+(pair?'':small?sBehind:behind)+(resting?'':haul(farU,small))+drawn(list,small),front:(resting?'':haul(nearU,small))+(small?sFront:pileFront)};}
// He digs to the right, so the whole drawing is mirrored. His ivory tail mark is on his left side and is hidden from here.
export const VIEW=[-1530,-90,1720,1210];
export function parts(t,{hole=false,small=false,id='uno-dig',cycleOnly=false,pair=null}={}){const k=dig({...(cycleOnly?pose((t/CYCLE)%1):at(t)),id,small,otherSide:true,rim:hole?'#a67c54':null,rimW:small?24:14}),d=dirt(t,{small,cycleOnly,pair});return {defs:k.defs,uno:`<g stroke-linejoin="round" stroke-linecap="round">${k.svg}</g>`,...d};}
export function frame(t,o={}){const p=parts(t,o);return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${VIEW.join(' ')}">${p.defs}<g transform="scale(-1 1)">${o.hole||o.small?'':'<ellipse cx="700" cy="1090" rx="560" ry="22" fill="#5b3a33" opacity=".16"/>'}${p.back}${p.uno}${p.front}</g></svg>`;}
