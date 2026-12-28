// Trooper kicking dirt backward: one still. Side view, facing screen left, the hole is behind him (screen right).
// The whole body is posed from its own joints. Bone lengths are the approved standing Trooper's.
import {ik,limb,lerp} from '../uno/story/trot.js';
import {curve,bendy} from '../uno/story/tail.js';
import {ink,P,C} from '../trooper/figure.js';
import {prohead,outline,POLL,THROAT} from '../trooper/profile.js';
const INK='#2a1512',LINE=15,PI=Math.PI,rad=PI/180,f1=v=>v.toFixed(1),GROUND=1085;
const FORE=[186,310,88,64],HIND=[268,300,158,68];
const at=p=>p.map(f1).join(' ');
export const POSE={low:21.5,neck:37,pitch:0,
  nf:{ball:[372,1067],lean:29},ff:{ball:[258,1055],lean:31},
  fh:{ball:[872,1055],lean:16},
  // the driving leg: angle of each bone below level, pointing back
  kick:{femur:66,shin:11,foot:27,toes:96},
  look:{gaze:[6,0],worry:.5,mouth:.5,ear:-9,earF:6}};
export function kick(o={}){
  const Q={...POSE,...o},uid=Q.uid??'kick';
  // his front end goes down by turning the ribcage at the loin; the pelvis stays put
  const PV=[850,410],X=([x,y])=>{const k=Math.max(0,Math.min(1,(985-x)/330)),e=k*k*(3-2*k),a=-Q.low*rad*e,dx=x-PV[0],dy=y-PV[1];return [PV[0]+dx*Math.cos(a)-dy*Math.sin(a),PV[1]+dx*Math.sin(a)+dy*Math.cos(a)];};
  const foot=(b,a,len)=>{const c=Math.cos(a*rad),d=Math.sin(a*rad);return {ball:b,toe:[b[0]-len*.56*c,b[1]+len*.56*d],tip:[b[0]-len*c,b[1]+len*d]};};
  const fore=(s,far)=>{const F=foot(s.ball,0,FORE[3]),n=s.lean*rad,wr=[F.ball[0]+88*Math.sin(n),F.ball[1]-88*Math.cos(n)],sh=X([far?300:330,far?520:560]),el=ik(sh,wr,FORE[0],FORE[1],-1),blade=X([far?424:446,330]);
    const l=limb([lerp(blade,sh,.45),sh,lerp(sh,el,.6),el,lerp(el,wr,.5),lerp(el,wr,.9),lerp(wr,F.ball,.1),lerp(wr,F.ball,.55),F.ball,F.toe,F.tip],
      far?[48,[50,34],54,44,32,23,[28,21],[18,19],[21,22],[17,20],[11,11]]:[[36,40],[44,34],[62,50],[52,44],[36,32],[25,24],[30,23],[19,20],[23,23],[18,21],[12,11]]);
    return {...l,...F,a:0,far,sh,el,wr,kind:'fore'};};
  const planted=s=>{const F=foot(s.ball,0,HIND[3]),n=s.lean*rad,hk=[F.ball[0]+158*Math.sin(n),F.ball[1]-158*Math.cos(n)],hip=[930,438],kn=ik(hip,hk,HIND[0],HIND[1],1);
    const l=limb([[hip[0]+20,hip[1]-70],[hip[0]+12,hip[1]+10],lerp(hip,kn,.55),kn,lerp(kn,hk,.5),lerp(kn,hk,.86),lerp(hk,F.ball,.04),lerp(hk,F.ball,.5),F.ball,F.toe,F.tip],
      [88,[98,104],[112,98],[92,58],[56,36],[23,24],[28,21],[18,19],[21,22],[17,20],[11,11]]);l.L=[[1000,430],[990,560],[925,655],[893,745],lerp(kn,hk,.68).map((v,i)=>v+[38,-8][i]),...l.L.slice(5)];l.d=curve([...l.L,...l.R.slice().reverse()],true);return {...l,...F,a:0,far:true,hip,kn,hk,kind:'back'};};
  const driving=k=>{const go=(p,a,l)=>[p[0]+l*Math.cos(a*rad),p[1]+l*Math.sin(a*rad)],hip=[962,430],kn=go(hip,k.femur,HIND[0]),hk=go(kn,k.shin,HIND[1]),ball=go(hk,k.foot,HIND[2]),F=foot(ball,k.toes,HIND[3]);
    const l=limb([[hip[0]-6,hip[1]-60],[hip[0]+4,hip[1]+20],lerp(hip,kn,.55),kn,lerp(kn,hk,.45),lerp(kn,hk,.86),lerp(hk,ball,.04),lerp(hk,ball,.5),ball,F.toe,F.tip],
      [[80,84],[104,104],[100,92],[74,58],[50,38],[26,25],[32,23],[20,21],[25,25],[23,25],[14,14]]);
    const hb=l.L[5],s0=[hip[0]+62,hip[1]-78],s1=[hip[0]+124,hip[1]+32],s2=lerp(s1,hb,.36),s3=lerp(s1,hb,.7);s2[0]-=18;s2[1]+=16;s3[0]-=14;s3[1]+=8;
    l.L=[s0,s1,s2,s3,lerp(s3,hb,.55),...l.L.slice(5)];l.d=curve([...l.L,...l.R.slice().reverse()],true);
    return {...l,...F,a:k.toes,far:false,hip,kn,hk,kind:'back'};};
  const nf=fore(Q.nf,false),ff=fore(Q.ff,true),fh=planted(Q.fh),nh=driving(Q.kick);
  // neck and head
  const W=X([486,286]),na=Q.neck*rad,NK=276,poll=[W[0]-NK*Math.cos(na),W[1]-NK*Math.sin(na)],pr=Q.pitch*rad,spin=([x,y])=>[x*Math.cos(pr)-y*Math.sin(pr),x*Math.sin(pr)+y*Math.cos(pr)],off=spin(POLL),hx=poll[0]-off[0],hy=poll[1]-off[1],on=p=>{const q=spin(p);return [hx+q[0],hy+q[1]];},throat=on(THROAT),chest=X([262,504]);
  const cr=(t,b)=>{const p=lerp(W,poll,t),u=[(poll[1]-W[1])/NK,-(poll[0]-W[0])/NK];return [p[0]+u[0]*b,p[1]+u[1]*b];},th=(t,b)=>{const p=lerp(throat,chest,t),d=[chest[0]-throat[0],chest[1]-throat[1]],l=Math.hypot(...d)||1;return [p[0]+d[1]/l*b,p[1]-d[0]/l*b];};
  const crest=[X([700,340]),X([600,301]),cr(.1,-12),cr(.34,-4),cr(.66,3),cr(.98,3)],under=[throat,th(.33,-8),th(.68,-6),X([257,532]),X([266,594]),X([294,652]),X([340,689]),X([404,700])];
  const neckD=curve([...crest,on([40,-20]),on([-6,60]),...under,X([470,650]),X([540,560]),X([590,440])],true);
  const nk=(t,k)=>{const a=t<.5?lerp(crest[2],crest[3],t*2):lerp(crest[3],crest[5],t*2-1),b=lerp(chest,throat,t);return lerp(b,a,k);};
  const trunk=curve([X([350,440]),X([276,550]),X([290,622]),X([330,684]),X([462,700]),X([600,676]),X([730,610]),X([838,540]),[930,530],[1020,540],[1066,440],[1040,346],[966,304],X([850,290]),X([720,296]),X([600,294]),X([500,284]),X([400,330]),X([322,408])],true);
  const back0=d=>P(d,INK,`stroke="${INK}" stroke-width="${LINE}"`),mid=(l,i,k)=>lerp(l.L[i],l.R[i],k);
  const claws=l=>Q.small?'':`<g transform="translate(${at(l.ball)}) rotate(${f1(-l.a)})">`+(l.a?['M-52 21Q-57 5-49-8','M-35 23Q-41 6-33-8','M-18 24Q-25 7-17-6']:['M-47 17Q-54 4-46-7','M-31 18Q-38 4-30-7','M-15 18Q-22 6-15-4']).map(d=>ink(d,[6,2],l.far?'#6b4a40':INK)).join('')+'</g>';
  const leg=(l,n)=>{const id=`${uid}-${n}`,far=l.far,e=8,I=[...Array(e+1).keys()],
      strip=(a,b,k0,k1)=>curve([...I.slice(a,b+1).map(i=>mid(l,i,k0)),...I.slice(a,b+1).reverse().map(i=>mid(l,i,i===a||i===b?k0:k1))],true),
      top=l.kind==='fore'?[lerp(l.wr,l.ball,.2),lerp(l.wr,l.ball,.5)]:[lerp(l.hk,l.ball,.5),lerp(l.hk,l.ball,.68)],
      ax=[l.ball[0]-top[0][0],l.ball[1]-top[0][1]],h=Math.hypot(...ax)||1,u=[ax[0]/h,ax[1]/h],v=[-u[1],u[0]],q=(p,s,d)=>[p[0]+v[0]*s+u[0]*d,p[1]+v[1]*s+u[1]*d],
      sock='M'+[q(top[1],-70,4),q(top[1],-24,10),q(top[1],-12,-14),q(top[1],0,6),q(top[1],12,-10),q(top[1],26,8),q(top[1],70,2),q(l.ball,130,20),q(l.ball,130,140),q(l.ball,-130,140),q(l.ball,-130,20)].map(at).join('L')+'Z';
    return `<clipPath id="${id}"><path d="${l.d}"/></clipPath>`+P(l.d,far?C.deep:C.coat)+`<g clip-path="url(#${id})">`+
      (far?P(strip(3,e,1.05,.72),'#7d4526'):n==='nh'?P(back,C.lit)+
        // the light falls on the back of the leg now that it trails behind him; its underside turns away
        P(curve([mid(l,1,1.1),mid(l,2,1.1),mid(l,3,1.1),mid(l,4,1.1),mid(l,5,1.1),mid(l,7,1.1),mid(l,7,.72),mid(l,5,.7),mid(l,4,.66),mid(l,3,.7),mid(l,2,.8),mid(l,1,.95)],true),C.shade)+P(curve([mid(l,1,-.05),mid(l,2,-.1),mid(l,3,-.1),mid(l,4,-.1),mid(l,5,-.1),mid(l,6,-.05),mid(l,5,.26),mid(l,4,.24),mid(l,3,.24),mid(l,2,.17)],true),C.lit):
        P(strip(2,e,-.06,.34),C.shade)+P(strip(3,e-1,1.05,.74),C.lit))+
      P(sock,far?C.whiteShade:C.white)+(far?'':n==='nh'?P(strip(6,e,1.06,.74),C.whiteShade):P(strip(6,e,-.06,.26),C.whiteShade))+'</g>'+claws(l);};
  // tail leaves the end of the spine
  const root=[1050,366],spine=bendy(root[0]-46,root[1]+6,520,s=>4-78*s+(Q.wag?Q.wag(s):0)),tw=s=>s<.14?36-s*70:26.2-16.5*Math.pow((s-.14)/.86,1.1);
  const N=14,pts=[...Array(N+1)].map((_,i)=>spine(i/N)),tail=limb([...pts,lerp(pts[N-1],pts[N],1.5)],[...pts.map((_,i)=>tw(i/N)*(Q.small?1.3:1)),3]),tw2=(i,k)=>lerp(tail.L[i],tail.R[i],k),
    tip='M'+[tw2(10,-.2),tw2(10,.1),tw2(11,.3),tw2(10,.5),tw2(11,.7),tw2(10,.9),tw2(10,1.2),tw2(15,2.5),tw2(15,-1.5)].map(at).join('L')+'Z';
  const clip=(n,d,b)=>`<clipPath id="${uid}-${n}"><path d="${d}"/></clipPath><g clip-path="url(#${uid}-${n})">${b}</g>`;
  const c1=nk(.52,-.02),c2=nk(.66,1),cx=[c2[0]-c1[0],c2[1]-c1[1]],cl=Math.hypot(...cx),cu=[cx[0]/cl,cx[1]/cl],cn=[-cu[1],cu[0]],down=(cn[0]*(W[0]-poll[0])+cn[1]*(W[1]-poll[1]))>0?1:-1,
    cq=(t,s)=>{const bow=Math.sin(PI*t)*20;return [c1[0]+cx[0]*t+cn[0]*down*(bow+s),c1[1]+cx[1]*t+cn[1]*down*(bow+s)];},K=[-.02,.2,.4,.6,.8,.98],thin=t=>t>.9?.62:t<0?.8:1,band=(a,b)=>curve([...K.map(t=>cq(t,a*thin(t))),...K.slice().reverse().map(t=>cq(t,b*thin(t)))],true),ring=cq(.13,20);
  const bib=curve([on([-10,100]),nk(.8,.2),nk(.45,.2),X([354,530]),X([340,600]),X([366,660]),X([360,760]),X([180,740]),X([170,520]),nk(.5,-.4),on([-60,150])],true);
  // one light runs from the back of his skull to his rump
  const back=curve([on([96,-60]),cr(.66,36),cr(.34,36),cr(.04,42),X([590,342]),X([700,346]),X([840,334]),[950,338],[1022,376],[1060,440],[1080,500],mid(nh,2,.17),mid(nh,3,.24),mid(nh,4,.24),mid(nh,4,-.4),mid(nh,2,-.5),[1160,380],[1040,240],X([800,200]),X([520,190]),cr(.3,-70),cr(.75,-60),on([110,-150])],true);
  const HEAD=`transform="translate(${f1(hx)} ${f1(hy)}) rotate(${f1(Q.pitch)})"`,M=p=>at(X(p));
  const joints={nf:[nf.sh,nf.el,nf.wr,nf.ball,nf.tip],ff:[ff.sh,ff.el,ff.wr,ff.ball,ff.tip],nh:[nh.hip,nh.kn,nh.hk,nh.ball,nh.tip],fh:[fh.hip,fh.kn,fh.hk,fh.ball,fh.tip]};
  return {joints,paw:nh.tip,svg:
    `<g id="${uid}-tail">${back0(tail.d)}${P(tail.d,C.coat)}${clip('tl',tail.d,P(limb(pts.slice(0,13),pts.slice(0,13).map((_,i)=>[-tw(i/N)*.1,tw(i/N)*1.1])).d,C.shade)+P(tip,C.white))}</g>`+
    back0(fh.d)+leg(fh,'fh')+back0(ff.d)+leg(ff,'ff')+
    back0(nh.d)+back0(trunk)+back0(neckD)+`<g ${HEAD}>${outline(Q.look)}</g>`+back0(nf.d)+
    P(trunk,C.coat)+P(nh.d,C.coat)+P(neckD,C.coat)+
    clip('tr',trunk,
      P(back,C.lit)+
      P(curve([X([300,640]),X([470,618]),X([600,588]),X([720,520]),X([826,440]),[890,500],[950,600],X([680,800]),X([360,790])],true),C.shade)+
      P(curve([X([300,664]),X([420,674]),X([540,664]),X([670,618]),X([780,556]),[880,540],[960,560],[880,700],X([740,740]),X([420,800]),X([260,760])],true),C.whiteShade)+
      (Q.small?'':ink(`M${M([604,520])}Q${M([626,580])} ${M([604,640])}`,[1,7,1],C.shade)+ink(`M${M([664,500])}Q${M([684,552])} ${M([664,606])}`,[1,6,1],C.shade)))+
    clip('nk',neckD,P(back,C.lit)+
      P(curve([on([118,-40]),on([128,30]),on([92,120]),on([40,168]),on([-20,150]),on([-20,60]),on([60,0])],true),C.deep,'opacity=".8"'))+
    clip('nb',neckD,P(curve([X([340,650]),X([420,674]),X([480,672]),X([470,740]),X([330,740])],true),C.whiteShade)+P(bib,C.white))+clip('tb',trunk,P(bib,C.white))+
    (Q.small?'':ink(`M${M([500,344])}Q${M([470,440])} ${M([424,520])}`,[1,7,1],C.shade))+
    leg(nh,'nh')+clip('tl2',trunk,P(back,C.lit))+leg(nf,'nf')+
    `<g id="${uid}-collar">`+P(band(-17,17),'#4a2d23',`stroke="${INK}" stroke-width="8"`)+P(band(-11,-3),'#6b4636')+
      `<g transform="translate(${at(ring)}) rotate(${Q.tag??-14})"><circle r="11" fill="none" stroke="${INK}" stroke-width="9"/><circle r="11" fill="none" stroke="#d8d0c8" stroke-width="4"/>`+P('M0 9C18 9 28 22 27 38C25 56 10 65-4 61C-18 58-26 44-23 29C-20 15-12 9 0 9Z','#3f6aa8',`stroke="${INK}" stroke-width="6"`)+P('M-12 25H16M2 25V52','none','stroke="#fff3dc" stroke-linecap="butt" stroke-width="7"')+'</g></g>'+
    `<g ${HEAD}>${prohead({...Q.look,uid:uid+'h'})}</g>`};
}
