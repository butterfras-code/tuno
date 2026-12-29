// Trooper and Daisy kicking dirt back with a hind leg, moving. Each is posed by the drawing code of its approved still, and each kick
// passes through that still exactly. Both face screen left with the hole behind them. Mirror Trooper for the right side; never mirror Daisy.
import {kick as trooper,POSE as TP} from './kick2.mjs';
import {kick as daisy,POSE as DP} from './daisy-kick2.mjs';
import {curve} from '../uno/story/tail.js';
const TAU=Math.PI*2,rad=Math.PI/180,clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),ss=k=>{k=clamp(k);return k*k*(3-2*k);},dir=(a,l)=>[l*Math.cos(a*rad),l*Math.sin(a*rad)],add=(p,q)=>[p[0]+q[0],p[1]+q[1]];
export const STILL=.38;            // where in a kick the approved still falls
// keys: [phase, foot x, foot y, foot angle, toe angle]. The foot stands forward, sweeps back along the ground, flies up behind, and comes round again.
const chain=(o,k,[a,b,c])=>add(add(add(o,dir(k.femur,a)),dir(k.shin,b)),dir(k.foot,c));
const WHO={
  trooper:{period:.84,kicks:3,rest:.98,hip:[962,430],bones:[268,300,158],pose:TP,
    keys:e=>[[0,775,1064,108,2],[.12,930,1060,93,8],[.25,1185,1020,66,44],[STILL,...e,TP.kick.foot,TP.kick.toes],[.48,e[0]-26,e[1]-14,29,98],[.68,1215,915,66,88],[.86,880,990,112,46]]},
  daisy:{period:.7,kicks:4,rest:.7,hip:null,bones:[196,206,122],pose:DP,
    keys:e=>[[0,395,-40,106,0],[.12,520,-44,93,6],[.25,700,-88,64,42],[STILL,...e,DP.kick.foot,DP.kick.toes],[.48,e[0]-18,e[1]-12,33,99],[.68,760,-196,68,88],[.86,500,-122,112,48]]}};
export const LOOP=3.5;
{const a=rad*DP.pitch,Hp=[DP.Sh[0]+DP.span*Math.cos(a),DP.Sh[1]+DP.span*Math.sin(a)],p=rad*DP.pa;WHO.daisy.hip=[Hp[0]+8*Math.cos(p)-6*Math.sin(p),Hp[1]+8*Math.sin(p)+6*Math.cos(p)];}
for(const w of Object.values(WHO)){const K=w.keys(chain(w.hip,w.pose.kick,w.bones)),N=K.length;w.K=K;w.D=K.map((k,i)=>{const a=K[(i-1+N)%N],b=K[(i+1)%N],h=((b[0]-a[0])+1)%1;return k.map((_,j)=>j?(b[j]-a[j])/h:0);});}
// the kicking leg at phase u, as the angles the still is drawn from
export const leg=(w,u)=>{u=((u%1)+1)%1;const {K,D,hip,bones:[A,B,C]}=w,N=K.length;let i=N-1;while(K[i][0]>u)i--;const a=K[i],b=K[(i+1)%N],h=((b[0]-a[0])+1)%1,s=(u-a[0])/h,s2=s*s,s3=s2*s,v=j=>(2*s3-3*s2+1)*a[j]+(s3-2*s2+s)*h*D[i][j]+(3*s2-2*s3)*b[j]+(s3-s2)*h*D[(i+1)%N][j];
  const foot=v(3),ball=[v(1),v(2)],hk=add(ball,dir(foot,-C)),dx=hk[0]-hip[0],dy=hk[1]-hip[1],d=clamp(Math.hypot(dx,dy),40,A+B-3),t=Math.atan2(dy,dx),al=Math.acos(clamp((A*A+d*d-B*B)/(2*A*d),-1,1)),fe=t+al,kn=[hip[0]+A*Math.cos(fe),hip[1]+A*Math.sin(fe)];
  return {femur:fe/rad,shin:Math.atan2(hk[1]-kn[1],hk[0]-kn[0])/rad,foot,toes:v(4),ball};};
// loop time to phase: kicks at full speed, then he or she stands with the foot forward, wags and looks up. Eases in and out of the rest.
const clock=(w,t)=>{t=((t%LOOP)+LOOP)%LOOP;const run=w.period*w.kicks;return t<run?{u:t/w.period,rest:0}:{u:0,rest:(t-run)/(LOOP-run)};};
const speed=u=>u;
export function pose(name,t){const w=WHO[name],{u,rest}=clock(w,t),f=u%1,k=leg(w,speed(f)),r=Math.sin(Math.PI*rest)**2;
  const at=(c,s)=>{let d=Math.abs(f-c);d=Math.min(d,1-d);return rest?0:Math.exp(-d*d/(2*s*s));},push=at(.2,.09)-at(STILL,.0001)*0,z=x=>x-0;
  // body moves are measured from the still, so they are nothing at the kick itself
  const b=(fn=>fn(f)-fn(STILL))(x=>Math.cos(TAU*(x-.2))),beat=rest?(Math.cos(TAU*.2)-Math.cos(TAU*(STILL-.2))):b,flap=(rest?0:1)*(Math.sin(TAU*(f-STILL)))*1;
  const wagN=rest?Math.sin(rest*TAU*3)*r:0,swing=Math.sin(TAU*(f-STILL));
  const wag=s=>(9*(rest?-Math.sin(TAU*STILL):swing)-0)*s+12*wagN*s,blink=Math.sin(Math.PI*clamp((rest-.45)/.22))**2;
  if(name==='trooper')return {kick:k,low:TP.low+1.3*beat,neck:TP.neck-1.4*beat+5*r,pitch:-1.6*beat-5*r,wag,tag:-14+9*(rest?-Math.sin(TAU*STILL):swing),look:{...TP.look,ear:TP.look.ear+7*(rest?-Math.sin(TAU*STILL):swing),worry:TP.look.worry-.35*r,mouth:TP.look.mouth+.15*r,blink}};
  return {kick:k,pitch:DP.pitch+1.1*beat,ca:DP.ca-1.2*beat,headAt:[DP.headAt[0]+2*beat,DP.headAt[1]+7*beat-8*r],headTurn:-2*beat-5*r,wag,swing:18+10*(rest?-Math.sin(TAU*STILL):swing),look:{...DP.look,ear:DP.look.ear+5*(rest?-Math.sin(TAU*STILL):swing),brow:DP.look.brow+3*r,blink}};}
// ---- dirt: swept off the ground by the pushing foot, up and back, then down
const C=['#b0845a','#94683f','#b0845a','#cfa677','#cfa677'],P=(d,f,x='')=>`<path d="${d}" fill="${f}" ${x}/>`,INK='stroke="#6b4532" stroke-width="12"';
let sd=29;const rnd=()=>(sd=(sd*16807)%2147483647)/2147483647;
const crumb=r=>{const o=rnd()*6;return curve([...Array(6)].map((_,i)=>{const a=i*1.0472+o,k=r*(.8+.4*rnd());return [k*1.15*Math.cos(a),k*.92*Math.sin(a)];}),true);};
const G=2900,set=(n,big)=>[...Array(n)].map((_,i)=>{const f=i/n;return {u:.13+.2*f,up:60+390*Math.pow(rnd(),1.25)*(.5+.5*f),go:rnd(),dx:90*rnd()-30,dy:-22*rnd(),d:crumb(big?33+14*rnd():27*(.42+.72*rnd())),c:C[i%5],spin:(rnd()-.5)*500};});
const SETS={full:[...Array(4)].map(()=>set(52)),small:[...Array(4)].map(()=>set(9,true))};
// `down` is how much further than the grass the dirt falls, when there is a hole there. It keeps to the wall and slides down.
export function dirt(name,t,{small=false,down=0,spread=1}={}){const w=WHO[name],T=name==='trooper',base=T?1078:-6,x1=T?1590:1010,x2=T?1990:1390;let s='';t=((t%LOOP)+LOOP)%LOOP;
  for(let n=0;n<w.kicks;n++)for(const q of SETS[small?'small':'full'][n]){const a=(((t-(n+q.u)*w.period)%LOOP)+LOOP)%LOOP,p=leg(w,q.u).ball,z=T?1:.86,x0=p[0]+q.dx*z,y0=Math.min(base-14,p[1]+(T?20:30)+q.dy),h=q.up*z,v=Math.sqrt(2*G*h),flat=(v+Math.sqrt(v*v+2*G*(base-y0)))/G,end=(v+Math.sqrt(v*v+2*G*(base+down-y0)))/G;
    if(a>end)continue;const tx=x1+(x2-x1)*q.go*spread,x=x0+(tx-x0)*Math.min(1,a/flat)+(a>flat?20*(a-flat):0),y=y0-v*a+G*a*a/2,k=ss(a/.04)*(1-.75*ss((a-end+.05)/.05));
    s+=`<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(q.spin*a).toFixed(0)}) scale(${(k*z).toFixed(2)})">${P(q.d,q.c,small?INK:'')}</g>`;}
  return T?s:`<g transform="scale(1.17)">${s}</g>`;}
const DP_K=1.17;
export const BOX={trooper:[-110,-20,2160,1150],daisy:[-480,-1270,2200,1310]};
export function friend(name,t,{small=false,id='f',sil=false,down=0,spread=1,nodirt=false}={}){const T=name==='trooper',q=pose(name,t);let g=(T?trooper({...q,uid:id,small}):daisy({...q,id,small})).svg;if(T&&small)g=g.replaceAll('stroke-width="15"','stroke-width="34"');
  if(sil)g=g.replace(/#[0-9a-f]{3,6}(?=")/gi,'#111').replace(/opacity="[^"]*"/g,'');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${BOX[name].join(' ')}">${small||sil?'':T?'<ellipse cx="700" cy="1085" rx="500" ry="24" fill="#5b3a33" opacity=".16"/>':'<ellipse cx="180" cy="4" rx="430" ry="22" fill="#5b3a33" opacity=".16"/>'}<g stroke-linejoin="round" stroke-linecap="round">${g}</g>${sil||nodirt?'':dirt(name,t,{small,down,spread})}</svg>`;}
export {WHO};
