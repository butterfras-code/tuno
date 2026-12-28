// Daisy on her feet, from the side: a trot, a flat-out gallop, a skid, and sitting down out of it.
// Her ribcage and her pelvis are two solid pieces that hinge at the loin. Each leg hangs from its own joint on straight bones, and
// the paws are placed first: on the ground they stay put while she passes over them.
// The ground is y 0 and she faces left, in the same size as the sitting drawing. Facing right the body is mirrored and her head turns.
import {C,INK,P,S,band,clamp,clip,curve,ease,f1,ink,mix,trace} from './ink.js';
import {ROLL,head} from './head.js';
import {HEAD,flower} from './figure.js';
const TAU=Math.PI*2,rad=a=>a*Math.PI/180,frac=x=>x-Math.floor(x),lerp=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t)];
const turn=(p,a,o)=>{const s=Math.sin(a),c=Math.cos(a);return p.map(([x,y])=>[o[0]+x*c-y*s,o[1]+x*s+y*c]);};
// Bones: upper arm, forearm, wrist to paw; thigh, shin, hock to paw. Then the paw itself, which lies flat with its toes forward.
export const FORE=[196,206,56],HIND=[196,206,122],PAW=[52,58],SOLE=32;
// Two bones between a and b. `side` picks which way the joint points.
const knee=(a,b,l1,l2,side)=>{const dx=b[0]-a[0],dy=b[1]-a[1],h=Math.hypot(dx,dy)||1,d=clamp(h,Math.abs(l1-l2)+2,l1+l2-2),k=(l1*l1-l2*l2+d*d)/(2*d),r=Math.sqrt(Math.max(0,l1*l1-k*k)),x=dx/h,y=dy/h,at=[a[0]+x*k-y*r*side,a[1]+y*k+x*r*side];return [at,[a[0]+x*d,a[1]+y*d]];};
// A limb outline from joints and the width at each. Joints are rounded just enough to look like fur over bone.
const bend=(j,r)=>{const o=[j[0]];for(let i=1;i<j.length-1;i++){const [a,v,b]=[j[i-1],j[i],j[i+1]],la=Math.hypot(a[0]-v[0],a[1]-v[1]),lb=Math.hypot(b[0]-v[0],b[1]-v[1]),p=lerp(v,a,Math.min(.45,r/la)),q=lerp(v,b,Math.min(.45,r/lb));for(let s=0;s<=3;s++){const t=s/3;o.push(lerp(lerp(p,v,t),lerp(v,q,t),t));}}return [...o,j.at(-1)];};
export const limb=(j,w,r=52)=>{const c=bend(j,r),n=c.length-1,L=[],R=[];const far=[0];for(let i=1;i<=n;i++)far.push(far[i-1]+Math.hypot(c[i][0]-c[i-1][0],c[i][1]-c[i-1][1]));
  c.forEach((v,i)=>{const a=c[Math.max(0,i-1)],b=c[Math.min(n,i+1)],dx=b[0]-a[0],dy=b[1]-a[1],h=Math.hypot(dx,dy)||1,s=far[i]/far[n]*(w.length-1),k=Math.min(w.length-2,Math.floor(s)),z=mix(w[k],w[k+1],s-k)/2;L.push([v[0]+dy/h*z,v[1]-dx/h*z]);R.push([v[0]-dy/h*z,v[1]+dx/h*z]);});return {L,R,c};};
export const outline=({L,R,c},end=.46)=>{const e=c.at(-1),p=c.at(-2),h=Math.hypot(e[0]-p[0],e[1]-p[1])||1,z=Math.hypot(L.at(-1)[0]-R.at(-1)[0],L.at(-1)[1]-R.at(-1)[1])*end;return curve([...L,[e[0]+(e[0]-p[0])/h*z,e[1]+(e[1]-p[1])/h*z],...[...R].reverse()]);};
// Where a paw is at one moment of its stride: from `ahead` to `behind` on the ground, then lifted and thrown forward again.
const step=(ph,{ahead,behind,down,lift})=>{const p=frac(ph);if(p<down)return {x:mix(-ahead,behind,p/down),y:0,up:0,q:0,p:p/down};const q=(p-down)/(1-down),k=q*q*(3-2*q);return {x:mix(behind,-ahead,k),y:-lift*Math.sin(Math.PI*Math.pow(q,.8)),up:Math.sin(Math.PI*q),q,p:1};};
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
// How far her toes point down, in degrees: flat while she stands on them, peeling off heel first, folded back in the air, flat again to land.
const curl=(m,off,fold)=>m.q?mix(mix(off,fold,smooth(m.q/.35)),-6,smooth((m.q-.44)/.52)):off*smooth((m.p-.6)/.4);
/**
 * The ways she can move. A stride covers `length` units of ground. `legs` is when each paw lands: far fore, near fore, far hind, near hind.
 * Her gallop goes round her body, far hind, near hind, near fore, far fore, and she is off the ground twice in every stride: stretched
 * out, and bunched up. A horse lands its front feet the other way round.
 */
export const GAITS={
  trot:{legs:[0,.5,.5,0],down:.46,fore:{ahead:130,behind:150,lift:66},hind:{ahead:110,behind:170,lift:58},length:280/.46,bounce:12,flex:3,low:8,lean:0,tail:-58},
  gallop:{legs:[.6,.5,0,.09],down:.24,fore:{ahead:330,behind:190,lift:120},hind:{ahead:250,behind:270,lift:96},length:520/.24,bounce:36,flex:26,low:64,lean:4,tail:-34},
};
/** Her body is drawn this much larger than the numbers below, so she is as big on her feet as she is sitting down. */
export const BODY=1.17;
const paint=(d,fill,id,shade)=>P(d,INK,`stroke="${INK}" stroke-width="13"`)+P(d,fill)+(id?clip(id,d,shade):'');
// A paw from the side. The leg comes down into its heel, at 0 0, and all of the foot is in front of that: a knuckled top and four
// toes, so three lines, each reaching the ground.
const pawAt=([x,y],deg,k)=>{const a=rad(deg),c=Math.cos(a),n=Math.sin(a),at=([u,v])=>[x+(-c*u+n*v)*k,y+(n*u+c*v)*k];
  return {d:curve([[-23,0],[-17,22],[4,32],[50,32],[77,26],[86,9],[78,-11],[54,-25],[24,-29],[-6,-25]].map(at)),toes:[[[34,0],[40,16],[37,32]],[[52,-7],[59,11],[55,31]],[[68,-7],[75,9],[71,28]]].map(p=>ink(p.map(at),[1,6,7])).join('')};};
/**
 * `phase` counts strides. `sit` 0 to 1 folds her down onto her haunches, `brace` pushes her front feet out to stop, and `rest` holds
 * all four feet on the ground. `look` is her face, in the same words as acting.js.
 */
export function runner({phase=0,gait='gallop',right=false,sit=0,brace=0,rest=0,plant=null,look={},tailSwing=0,id='run'}={}){
  const g=GAITS[gait],w=1-Math.max(sit,brace,rest),a=phase*TAU,s=ease(sit);
  // In a gallop her back folds as the hind feet come under, and stretches as they push off.
  const bow=Math.cos(a+.5),fold=g.flex*bow*(bow<0?.42:1)*w,air=-g.bounce*(.5+.5*Math.cos(gait==='gallop'?2*a+.6:2*a+.4))*w;
  const pitch=mix(g.lean*Math.sin(a+.6)*w+7*brace,43,s),Sh=[0,mix(-462+g.low*w+air+34*brace,-421,s)],span=mix(500-Math.abs(fold)*1.3-(fold>0?fold*1.6:0),428,s);
  const Hp=[Sh[0]+span*Math.cos(rad(pitch+fold*.18)),Math.min(-128,Sh[1]+span*Math.sin(rad(pitch+fold*.18))-8*(1-s)+110*brace*(1-s))];
  const ca=rad(mix(pitch-fold*.35,pitch,s)),pa=rad(mix(pitch+fold+16*brace,30,s)),chest=p=>turn(p,ca,Sh),hips=p=>turn(p,pa,Hp);
  const loin=(p,q,t)=>{const A=chest([p])[0],B=hips([q])[0];return lerp(A,B,t);};
  // When a hind foot comes far under her, the back of that thigh follows it.
  const tuck=clamp(fold/20)*(1-s);
  const top=[...chest([[-60,-150],[40,-176],[150,-168]]),loin([280,-158],[-215,-152],.5),...hips([[-90,-142],[10,-136],[84,-96],[mix(102,94,tuck),mix(-44,-50,tuck)],[mix(84,56,tuck),mix(4,-10,tuck)]])];
  const low=[...hips([[mix(10,-30,tuck),mix(50,36,tuck)],[mix(-90,-110,tuck),mix(56,62,tuck)]]),loin([300,132],[-190,112],.5),...chest([[180,176],[70,190],[-40,152],[-112,54],[-124,-46]])];
  const trunk=[...top,...low],td=curve(trunk);
  // Legs. The far pair is a little behind the near pair on the page, and in shade.
  // `m` is where the ball of the paw is in its stride. The wrist and the hock fold so the paw trails behind them, never ahead.
  // Roll around a fixed toe. Refer the stride to the floor rather than the
  // rotating hip. Leave room for her bent elbow at full extension.
  const contact=(i,dx,m,resting)=>{
    const isFront=i<2, spec=isFront?g.fore:g.hind;
    const root=dx+(isFront?(gait==='gallop'?39:0):(gait==='gallop'?465:495));
    if(plant) return plant(phase+g.legs[i],[-84,-28,454,430][i],root+(spec.behind-spec.ahead)*.5);
    return mix(resting,root+m.x,w);
  };
  const fore=(i,dx)=>{const o=chest([[dx,18]])[0],m=step(phase+g.legs[i],{...g.fore,down:g.down}),still=[mix(i?-40:-68,i?-64:-100,s)-150*brace,0],t=curl(m,46,118)*w,fold=smooth(m.q/.3)*(1-smooth((m.q-.38)/.42))*w;
    const toe=[contact(i,dx,m,o[0]+still[0]),mix(m.y,0,1-w)-SOLE],heel=[toe[0]+PAW[0]*Math.cos(rad(t)),toe[1]-PAW[0]*Math.sin(rad(t))],wr=[heel[0]+mix(8,-34,fold),heel[1]-mix(55,44,fold)],[e,wrist]=knee(o,wr,FORE[0],FORE[1],-1),foot=[wrist[0]+heel[0]-wr[0],wrist[1]+heel[1]-wr[1]];
    return {j:[o,e,wrist,foot],toe:t,paw:pawAt(foot,t,.96),...limb([o,e,wrist,foot],[134,122,108,90,74,60,52,46],44)};};
  const hind=(i,dx)=>{const o=hips([[dx,6]])[0],m=step(phase+g.legs[i],{...g.hind,down:g.down}),t=curl(m,54,104)*w,fold=Math.sin(Math.PI*clamp(m.q||0))*w;
    const toe=[contact(i,dx,m,o[0]+mix(i===2?-40:-78,-216,s)-30*brace),mix(m.y,0,1-w)-SOLE],heel=[toe[0]+PAW[1]*Math.cos(rad(t)),toe[1]-PAW[1]*Math.sin(rad(t))];
    // Her hock stands behind the paw when it lands, passes over it, and is well ahead of it as she pushes off.
    const lean=rad(mix(mix(m.q?mix(-26,24,smooth((m.q-.2)/.7)):mix(24,-26,m.p),mix(14,26,brace),1-w),86,s)),hk=[heel[0]+HIND[2]*Math.sin(lean),heel[1]-HIND[2]*Math.cos(lean)],[kn,hock]=knee(o,hk,HIND[0],HIND[1],1),foot=[hock[0]+heel[0]-hk[0],hock[1]+heel[1]-hk[1]];
    return {j:[o,kn,hock,foot],toe:t,fold,paw:pawAt(foot,t,1),...limb([o,kn,hock,foot],[80,124,120,102,78,58,50,46],30)};};
  const F0=fore(0,-16),F1=fore(1,12),H0=hind(2,-6),H1=hind(3,8);
  const legArt=(l,fill,n)=>{const d=outline(l,.1)+l.paw.d,edge=[...l.R.slice(2),...l.R.slice(2).map((p,i)=>lerp(p,l.L[i+2],.34)).reverse()];return paint(d,fill,id+n,S(edge,fill===C.coat?C.shade:C.deep,fill===C.coat?'':'opacity=".45"'))+l.paw.toes;};
  // Up like a flag, with a sickle curve. Sitting, it comes down to the floor behind her.
  const root=hips([[78,-74]])[0],t0=mix(g.tail+14*Math.sin(a-.6)*w+tailSwing,38,s),spine=[root];for(let i=0;i<6;i++){const k=rad(t0-i*mix(8,9,s)+Math.sin(a-.9-i*.5)*6*w+tailSwing*i*.25),q=spine.at(-1);spine.push([q[0]+Math.cos(k)*66,Math.min(-22,q[1]+Math.sin(k)*66)]);}
  const tl=limb(spine,[66,64,58,50,40,28,8],40),tail=outline(tl),n=tl.c.length-1;
  const tip=[...tl.L.slice(n-3),...tl.R.slice(n-3).reverse()].map((p,i)=>i===0||i===7?[...lerp(p,tl.c[n-3],0),1]:p);
  // Neck and head
  const neckAt=chest([[-6,-92]])[0],bob=10*Math.sin(2*a+1)*w,at=[mix(Sh[0]-262-26*fold/24*w-20*brace,Sh[0]-46,s),mix(Sh[1]-262+bob+26*brace,Sh[1]-400,s)],[hx,hy,ht]=look.head??[0,0,0],hp=[at[0]+hx,at[1]+hy],neck=limb([chest([[56,-40]])[0],neckAt,lerp(neckAt,[hp[0]+58,hp[1]+66],.6),[hp[0]+56,hp[1]+58]],[214,250,226,194,180],60),nd=curve([...neck.L,...[...neck.R].reverse()]);
  const line=p=>trace(p,false,8),loop=line([...chest([[48,-186],[-10,-120],[-78,-30],[-122,60]])]),girth=line(chest([[78,-190],[108,-70],[132,50],[140,170]])),strap=(q,a,b,f,x,y)=>band(q,46,INK,a,b)+band(q,33,C.strap,a,b)+band(q,33,f,x,y);
  const [rx,ry]=chest([[64,-150]])[0],mirrored=right?-1:1;
  // The big muscle of her thigh: round over her rump, in behind the knee, and gone by the middle of her shin.
  const thighOf=l=>{const [o,kn,hk]=l.j,across=(a,b,back)=>{const h=Math.hypot(b[0]-a[0],b[1]-a[1])||1,n=[-(b[1]-a[1])/h,(b[0]-a[0])/h],k=n[0]*(back[0]-kn[0])+n[1]*(back[1]-kn[1])<0?-1:1;return (t,d)=>[mix(a[0],b[0],t)+n[0]*d*k,mix(a[1],b[1],t)+n[1]*d*k];},up=across(o,kn,hk),down=across(kn,hk,o);
    const front=[2*kn[0]-(o[0]+hk[0])/2,2*kn[1]-(o[1]+hk[1])/2],h=Math.hypot(front[0]-kn[0],front[1]-kn[1])||1,cap=[kn[0]+(front[0]-kn[0])/h*46,kn[1]+(front[1]-kn[1])/h*46];
    return [...hips([[-100,-66],[-22,-106],[62,-84],[100,-36]]),up(.5,86),down(.2,52),down(.58,33),down(.52,-32),cap,up(.5,-80)];};
  const thigh=thighOf(H1),thighFar=thighOf(H0);
  const face=head({k:right?0:1,lid:look.blink??0,ears:right?[(look.sweep??0)+(look.ear??0),-(look.ear??0)*.7+(look.sweep??0)*.4].map(v=>-v):[ROLL+(look.sweep??0)*.4+(look.ear??0)*.7,(look.sweep??0)-(look.ear??0)],gaze:[(look.gaze?.[0]??-3)*mirrored,look.gaze?.[1]??0],brow:look.brow??3,mouth:look.mouth??.7,tongue:look.tongue??1});
  const flip=x=>`<g transform="scale(${mirrored*BODY} ${BODY})">${x}</g>`;
  return {hip:Hp,shoulder:Sh,legs:[F0,F1,H0,H1].map(l=>l.j),toes:[F0,F1,H0,H1].map(l=>l.toe),svg:flip(
      `<g id="daisy-${id}-tail">`+P(tail,INK,`stroke="${INK}" stroke-width="13"`)+P(tail,C.coat)+clip(id+'tail',tail,S([...tl.R,...tl.R.map((p,i)=>lerp(p,tl.L[i],.36)).reverse()],C.shade)+S(tip,C.white))+'</g>'+
      legArt(F0,C.shade,'f0')+S(thighFar,INK,`stroke="${INK}" stroke-width="13"`)+legArt(H0,C.shade,'h0')+S(thighFar,C.shade)+
      P(td,INK,`stroke="${INK}" stroke-width="13"`)+P(nd,INK,`stroke="${INK}" stroke-width="13"`)+S(thigh,INK,`stroke="${INK}" stroke-width="13"`)+legArt(H1,C.coat,'h1')+P(td,C.coat)+P(nd,C.coat)+
      clip(id+'trunk',td,S([...chest([[200,190],[200,96],[60,104],[-60,80],[-130,10],[-160,120],[0,220]]).reverse(),...[loin([300,60],[-190,44],.5)],...hips([[-80,24],[0,60],[0,120]]),loin([300,190],[-190,180],.5)],C.shade)+
        S([...chest([[60,-160],[150,-152]]),loin([280,-142],[-215,-136],.5),...hips([[-90,-126],[0,-116],[-70,-104]]),loin([280,-112],[-215,-106],.5),...chest([[160,-112],[80,-120]])],C.lit)+strap(girth,0,1,C.strapLit,.2,.5))+
      clip(id+'neck',nd,S([...neck.R.slice(1),...neck.R.slice(1).map((p,i)=>lerp(p,neck.L[i+1],.3)).reverse()],C.shade)+S([[hp[0]-20,hp[1]+30],[hp[0]+130,hp[1]+20],[hp[0]+150,hp[1]+110],[hp[0]+60,hp[1]+150],[hp[0]-40,hp[1]+110]],C.deep))+
      `<clipPath id="daisy-in-${id}both"><path d="${td}"/><path d="${nd}"/></clipPath><g clip-path="url(#daisy-in-${id}both)">${strap(loop,0,1,C.strapLit,.25,.6)}</g>`+
      // Her thigh and shoulder lie over her ribs: the muscle is drawn, and only its front edge has a line.
      S(thigh,C.coat,`stroke="${C.coat}" stroke-width="7"`)+ink([hips([[-40,-92]])[0],thigh[0],thigh[9],thigh[8],thigh[7]],[1,8,11,11,5])+S(hips([[-78,-66],[-20,-84],[34,-62],[-10,-50],[-60,-10],[-78,-20]]),C.lit)+
      legArt(F1,C.coat,'f1')+S([...chest([[-58,-70],[10,-96],[76,-50],[84,30]]),lerp(F1.j[0],F1.j[1],.5),...chest([[-60,40]])],C.coat)+S(chest([[-30,-54],[12,-70],[44,-34],[34,30],[6,56],[-14,0]]),C.lit)+
      `<g transform="translate(${f1(rx)} ${f1(ry)}) rotate(${f1((look.swing??0)+Math.sin(a*2)*16*w)})"><circle r="14" fill="none" stroke="${INK}" stroke-width="13"/><circle r="14" fill="none" stroke="${C.metal}" stroke-width="6"/>${flower(`translate(8 62) scale(${mirrored} 1)`)}</g>`)+
    `<g id="daisy-${id}-head" transform="translate(${f1(hp[0]*mirrored*BODY)} ${f1(hp[1]*BODY)}) rotate(${f1(ht*mirrored+(gait==='gallop'?-4*mirrored*w:0))}) scale(${HEAD.scale}) translate(-400 -740)">${face}</g>`};
}
