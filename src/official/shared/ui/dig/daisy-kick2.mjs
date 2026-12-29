// Daisy kicking dirt backward: one still. Side view, facing screen left, the hole is behind her (screen right).
// Her own bones, coat, harness and head. The body is posed here from its joints; the ground is y 0.
import {C,INK,P,S,band,clamp,clip,curve,f1,ink,mix,trace} from '../daisy/ink.js';
import {ROLL,head} from '../daisy/head.js';
import {HEAD,flower} from '../daisy/figure.js';
const TAU=Math.PI*2,rad=a=>a*Math.PI/180,frac=x=>x-Math.floor(x),lerp=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t)];
const turn=(p,a,o)=>{const s=Math.sin(a),c=Math.cos(a);return p.map(([x,y])=>[o[0]+x*c-y*s,o[1]+x*s+y*c]);};
// Bones: upper arm, forearm, wrist to paw; thigh, shin, hock to paw. Then the paw itself, which lies flat with its toes forward.
const FORE=[196,206,56],HIND=[196,206,122],PAW=[52,58],SOLE=32;
// Two bones between a and b. `side` picks which way the joint points.
const knee=(a,b,l1,l2,side)=>{const dx=b[0]-a[0],dy=b[1]-a[1],h=Math.hypot(dx,dy)||1,d=clamp(h,Math.abs(l1-l2)+2,l1+l2-2),k=(l1*l1-l2*l2+d*d)/(2*d),r=Math.sqrt(Math.max(0,l1*l1-k*k)),x=dx/h,y=dy/h,at=[a[0]+x*k-y*r*side,a[1]+y*k+x*r*side];return [at,[a[0]+x*d,a[1]+y*d]];};
// A limb outline from joints and the width at each. Joints are rounded just enough to look like fur over bone.
const bend=(j,r)=>{const o=[j[0]];for(let i=1;i<j.length-1;i++){const [a,v,b]=[j[i-1],j[i],j[i+1]],la=Math.hypot(a[0]-v[0],a[1]-v[1]),lb=Math.hypot(b[0]-v[0],b[1]-v[1]),p=lerp(v,a,Math.min(.45,r/la)),q=lerp(v,b,Math.min(.45,r/lb));for(let s=0;s<=3;s++){const t=s/3;o.push(lerp(lerp(p,v,t),lerp(v,q,t),t));}}return [...o,j.at(-1)];};
const limb=(j,w,r=52)=>{const c=bend(j,r),n=c.length-1,L=[],R=[];const far=[0];for(let i=1;i<=n;i++)far.push(far[i-1]+Math.hypot(c[i][0]-c[i-1][0],c[i][1]-c[i-1][1]));
  c.forEach((v,i)=>{const a=c[Math.max(0,i-1)],b=c[Math.min(n,i+1)],dx=b[0]-a[0],dy=b[1]-a[1],h=Math.hypot(dx,dy)||1,s=far[i]/far[n]*(w.length-1),k=Math.min(w.length-2,Math.floor(s)),z=mix(w[k],w[k+1],s-k)/2;L.push([v[0]+dy/h*z,v[1]-dx/h*z]);R.push([v[0]-dy/h*z,v[1]+dx/h*z]);});return {L,R,c};};
const outline=({L,R,c},end=.46)=>{const e=c.at(-1),p=c.at(-2),h=Math.hypot(e[0]-p[0],e[1]-p[1])||1,z=Math.hypot(L.at(-1)[0]-R.at(-1)[0],L.at(-1)[1]-R.at(-1)[1])*end;return curve([...L,[e[0]+(e[0]-p[0])/h*z,e[1]+(e[1]-p[1])/h*z],...[...R].reverse()]);};
export const BODY=1.17;
let LW=13;const NS=4;
const paint=(d,fill,id,shade)=>P(d,INK,`stroke="${INK}" stroke-width="${LW}"`)+P(d,fill)+(id?clip(id,d,shade):'');
// A paw from the side. The leg comes down into its heel, at 0 0, and all of the foot is in front of that: a knuckled top and four
// toes, so three lines, each reaching the ground.
const pawAt=([x,y],deg,k)=>{const a=rad(deg),c=Math.cos(a),n=Math.sin(a),at=([u,v])=>[x+(-c*u+n*v)*k,y+(n*u+c*v)*k];
  return {d:curve([[-23,0],[-17,22],[4,32],[50,32],[77,26],[86,9],[78,-11],[54,-25],[24,-29],[-6,-25]].map(at)),toes:[[[34,0],[40,16],[37,32]],[[52,-7],[59,11],[55,31]],[[68,-7],[75,9],[71,28]]].map(p=>ink(p.map(at),[1,6,7])).join('')};};
export const POSE={Sh:[30,-392],span:492,pitch:-14.5,ca:-19,pa:-4,
  nf:[-52,-32],ff:[-182,-40],fh:[372,-40],fhLean:14,
  // the driving leg: angle of each bone below level, pointing back
  kick:{femur:45,shin:0,foot:31,toes:97},tail:-52,headAt:[-262,-300],
  look:{blink:0,ear:0,sweep:12,gaze:[3,1],mouth:0,tongue:0,brow:3}};
export function kick(o={}){
  const Q={...POSE,...o},id=Q.id??'kick',look=Q.look,small=Q.small;LW=small?30:13;
  const Sh=Q.Sh,Hp=[Sh[0]+Q.span*Math.cos(rad(Q.pitch)),Sh[1]+Q.span*Math.sin(rad(Q.pitch))],ca=rad(Q.ca),pa=rad(Q.pa),chest=p=>turn(p,ca,Sh),hips=p=>turn(p,pa,Hp);
  const loin=(p,q,t)=>lerp(chest([p])[0],hips([q])[0],t);
  const top=[...chest([[-60,-150],[40,-176],[150,-168]]),loin([280,-158],[-215,-152],.5),...hips([[-90,-142],[10,-136],[84,-96],[100,-44],[82,2]])];
  const low=[...hips([[4,48],[-90,56]]),loin([300,132],[-190,112],.5),...chest([[180,176],[70,190],[-36,152],[-98,82],[-118,6],[-104,-60]])],trunk=[...top,...low],td=curve(trunk);
  const fore=(dx,toe)=>{const o=chest([[dx,18]])[0],heel=[toe[0]+PAW[0],toe[1]],wr=[heel[0]+12,heel[1]-55],[e,wrist]=knee(o,wr,FORE[0],FORE[1],-1),foot=[wrist[0]+heel[0]-wr[0],wrist[1]+heel[1]-wr[1]];
    const l=limb([o,e,wrist,foot],[134,122,108,90,74,60,52,46],44),R=l.R,m=[0,1].map(k=>(R[1][k]+R[2][k]+R[3][k]+R[4][k])/4);R[1]=lerp(R[0],m,.7);R[2]=m;R[3]=lerp(m,R[5],.12);R[4]=lerp(m,R[5],.3);
    return {j:[o,e,wrist,foot],paw:pawAt(foot,0,.96),...l};};
  const planted=()=>{const o=hips([[-6,6]])[0],heel=[Q.fh[0]+PAW[1],Q.fh[1]],a=rad(Q.fhLean),hk=[heel[0]+HIND[2]*Math.sin(a),heel[1]-HIND[2]*Math.cos(a)],[kn,hock]=knee(o,hk,HIND[0],HIND[1],1),foot=[hock[0]+heel[0]-hk[0],hock[1]+heel[1]-hk[1]];
    return {j:[o,kn,hock,foot],paw:pawAt(foot,0,1),...limb([o,kn,hock,foot],[80,124,120,102,78,58,50,46],30)};};
  const driving=()=>{const go=(p,d,l)=>[p[0]+l*Math.cos(rad(d)),p[1]+l*Math.sin(rad(d))],k=Q.kick,o=hips([[8,6]])[0],kn=go(o,k.femur,HIND[0]),hk=go(kn,k.shin,HIND[1]),ft=go(hk,k.foot,HIND[2]);
    return {j:[o,kn,hk,ft],paw:pawAt(ft,k.toes,1),...limb([o,kn,hk,ft],[80,124,120,102,78,58,50,46],30)};};
  const F0=fore(-16,Q.ff),F1=fore(12,Q.nf),H0=planted(),H1=driving();
  const legArt=(l,fill,n)=>{const d=outline(l,.1)+l.paw.d,edge=[...l.R.slice(2),...l.R.slice(2).map((p,i)=>lerp(p,l.L[i+2],.34)).reverse()];return paint(d,fill,id+n,S(edge,fill===C.coat?C.shade:C.deep,fill===C.coat?'':'opacity=".45"'))+(small?'':l.paw.toes);};
  const root=hips([[66,-84]])[0],t0=Q.tail,spine=[root];for(let i=0;i<6;i++){const k=rad(t0-i*9+(Q.wag?Q.wag((i+1)/6):0)),q=spine.at(-1);spine.push([q[0]+Math.cos(k)*66,Math.min(-22,q[1]+Math.sin(k)*66)]);}
  const tl=limb(spine,[66,64,58,50,40,28,8],40),tail=outline(tl),n=tl.c.length-1;
  const tip=[...tl.L.slice(n-3),...tl.R.slice(n-3).reverse()].map((p,i)=>i===0||i===7?[...lerp(p,tl.c[n-3],0),1]:p);
  // Neck and head
  const neckAt=chest([[-6,-92]])[0],at=[Sh[0]+Q.headAt[0],Sh[1]+Q.headAt[1]],[hx,hy,ht]=look.head??[0,0,0],hp=[at[0]+hx,at[1]+hy],neck=limb([chest([[44,40]])[0],neckAt,lerp(neckAt,[hp[0]+58,hp[1]+66],.6),[hp[0]+56,hp[1]+58]],[180,254,228,194,180],60),nd=curve([...neck.L,...[...neck.R].reverse()]);
  const line=p=>trace(p,false,8),loop=line([...chest([[48,-186],[-10,-120],[-72,-30],[-104,60],[-116,150]])]),girth=line(chest([[78,-190],[108,-70],[132,50],[142,170],[146,250]])),strap=(q,a,b,f,x,y)=>band(q,46,INK,a,b)+band(q,33,C.strap,a,b)+band(q,33,f,x,y);
  const [rx,ry]=chest([[64,-150]])[0],mirrored=1;
  // The big muscle of her thigh: round over her rump, in behind the knee, and gone by the middle of her shin.
  // Both hind legs are drawn whole, hip to ankle, so the thigh runs into the shin with no seam. `side` 1 is the back of the leg.
  const whole=(l,far)=>{const [o,kn,hk,ft]=l.j,nrm=(a,b)=>{const h=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return [(b[1]-a[1])/h,-(b[0]-a[0])/h];},n1=nrm(o,kn),n2=nrm(kn,hk),n3=nrm(hk,ft),off=(a,b,t,n,d)=>[mix(a[0],b[0],t)+n[0]*d,mix(a[1],b[1],t)+n[1]*d],av=(p,q)=>{const x=p[0]+q[0],y=p[1]+q[1],h=Math.hypot(x,y)||1;return [x/h,y/h];};
    const nk=av(n1,n2),nh=av(n2,n3),tuck=far?0:clamp((Math.atan2(kn[1]-o[1],kn[0]-o[0])*180/Math.PI-45)/40),nb=av(n1,n2);
    const back=[...hips(far?[[70,-40],[72,40]]:[[70,-92],[101,-34]]),...(far?[off(kn,hk,.12,n2,84)]:[off(o,kn,.5+.06*tuck,n1,86-10*tuck),lerp(off(kn,hk,.1,n2,82),off(kn,hk,.1,nb,62),tuck)]),off(kn,hk,.42+.02*tuck,n2,46+3*tuck),off(kn,hk,.76,n2,31),off(hk,hk,0,nh,31),off(hk,ft,.5,n3,26),off(ft,ft,0,n3,24)],
      front=[off(ft,ft,0,n3,-24),off(hk,ft,.5,n3,-26),off(hk,hk,0,nh,-27),off(kn,hk,.62,n2,-34),off(kn,hk,.24,n2,-47),off(kn,kn,0,nk,-56),off(o,kn,.6,n1,-74),...hips([[-96,-20],[-86,-78],[0,-116]])];
    return {back,front,p:[...back,...front],d:curve([...back,...front])};};
  const hl=whole(H1,false),fl=whole(H0,true);
  const hindArt=(l,w,fill,n)=>P(w.d,fill)+clip(id+n,w.d,n==='h1'?
      S([...w.front.slice(0,8),...w.front.slice(1,8).map((p,i)=>lerp(p,w.back[[6,5,4,3,2,1,1][i]],[.3,.28,.34,.34,.3,.28,.1][i])).reverse()],C.shade)+S([...w.back.slice(0,7),...w.back.slice(0,7).map((p,i)=>lerp(p,w.front[[8,7,6,5,4,3,2][i]],[.16,.2,.2,.22,.28,.26,.05][i])).reverse()],C.lit):
      S([...w.front.slice(1,8),...w.front.slice(1,8).map((p,i)=>lerp(p,w.back[[6,5,4,3,2,1,1][i]],.3)).reverse()],C.deep,'opacity=".45"'))+P(l.paw.d,fill)+(small?'':l.paw.toes);
  const hindInk=(l,w)=>P(w.d,INK,`stroke="${INK}" stroke-width="${LW}"`)+P(l.paw.d,INK,`stroke="${INK}" stroke-width="${LW}"`);
  const face=head({k:1,lid:look.blink??0,ears:[ROLL+(look.sweep??0)*.4+(look.ear??0)*.7,(look.sweep??0)-(look.ear??0)],gaze:[(look.gaze?.[0]??-3)*mirrored,look.gaze?.[1]??0],brow:look.brow??3,mouth:look.mouth??.7,tongue:look.tongue??1});
  const flip=x=>`<g transform="scale(${mirrored*BODY} ${BODY})">${x}</g>`;
  return {hip:Hp,shoulder:Sh,legs:[F0,F1,H0,H1].map(l=>l.j),foot:H1.j[3],svg:flip(
      `<g id="daisy-${id}-tail">`+P(tail,INK,`stroke="${INK}" stroke-width="${LW}"`)+P(tail,C.coat)+clip(id+'tail',tail,S([...tl.R,...tl.R.map((p,i)=>lerp(p,tl.L[i],.36)).reverse()],C.shade)+S(tip,C.white))+'</g>'+
      legArt(F0,C.shade,'f0')+hindInk(H0,fl)+hindArt(H0,fl,C.shade,'h0')+
      P(td,INK,`stroke="${INK}" stroke-width="${LW}"`)+P(nd,INK,`stroke="${INK}" stroke-width="${LW}"`)+hindInk(H1,hl)+P(td,C.coat)+P(nd,C.coat)+
      clip(id+'trunk',td,S([...chest([[232,84],[60,104],[-60,80],[-130,10],[-160,120],[0,220]]).reverse(),...[loin([300,60],[-190,44],.5)],...hips([[-80,24],[0,60],[0,120]]),loin([300,190],[-190,180],.5)],C.shade)+
        S([...chest([[60,-160],[150,-152]]),loin([280,-142],[-215,-136],.5),...hips([[-90,-126],[0,-116],[-70,-104]]),loin([280,-112],[-215,-106],.5),...chest([[160,-112],[80,-120]])],C.lit))+
      clip(id+'neck',nd,S([...neck.R.slice(NS),...neck.R.slice(NS).map((p,i)=>lerp(p,neck.L[i+NS],.3*Math.min(1,.15+i*.3))).reverse()],C.shade)+S([[hp[0]-20,hp[1]+30],[hp[0]+130,hp[1]+20],[hp[0]+150,hp[1]+110],[hp[0]+60,hp[1]+150],[hp[0]-40,hp[1]+110]],C.deep))+
      `<clipPath id="daisy-in-${id}both"><path d="${td}"/><path d="${nd}"/></clipPath><g clip-path="url(#daisy-in-${id}both)">${strap(girth,0,1,C.strapLit,.2,.5)}${strap(loop,0,1,C.strapLit,.25,.6)}</g>`+
      // Her thigh and shoulder lie over her ribs: the muscle is drawn, and only its front edge has a line.
      hindArt(H1,hl,C.coat,'h1')+ink([hips([[-34,-98]])[0],hl.front[8],hl.front[7],lerp(hl.front[7],hl.front[6],.45)],[1,8,11,9])+
      legArt(F1,C.coat,'f1')+S([...chest([[-58,-70],[10,-96],[76,-50],[84,30]]),lerp(F1.j[0],F1.j[1],.5),...chest([[-60,40]])],C.coat)+S(chest([[-30,-54],[12,-70],[44,-34],[34,30],[6,56],[-14,0]]),C.lit)+
      `<g transform="translate(${f1(rx)} ${f1(ry)}) rotate(${f1((look.swing??0)+(Q.swing??18))})"><circle r="14" fill="none" stroke="${INK}" stroke-width="13"/><circle r="14" fill="none" stroke="${C.metal}" stroke-width="6"/>${flower(`translate(8 62) scale(${mirrored} 1)`)}</g>`)+
    `<g id="daisy-${id}-head" transform="translate(${f1(hp[0]*mirrored*BODY)} ${f1(hp[1]*BODY)}) rotate(${f1(ht*mirrored+(Q.headTurn??0))}) scale(${HEAD.scale}) translate(-400 -740)">${face}</g>`};
}
