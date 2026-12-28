// Trooper on his feet, from the side, facing screen left. His own build: long lean back, deep chest,
// a waist that tucks hard, a slim neck, straight forearms and four white feet.
// The leg timing comes from the approved Uno walk; every width and outline here is Trooper's.
import {ik,limb,lerp} from '../uno/story/trot.js';
import {curve,bendy} from '../uno/story/tail.js';
import {ink,P,C} from './figure.js';import {clamp,ease} from './time.js';import {prohead,outline,POLL,THROAT} from './profile.js';
export const GROUND=1085,WALK=900,NECK=276;
const INK='#2a1512',PI=Math.PI,rad=PI/180,f1=v=>v.toFixed(1),LINE=15;
const track=keys=>s=>{const n=keys.length-1;let i=0;while(i<n-1&&s>=keys[i+1][0])i++;const [t0,a]=keys[i],[t1,b]=keys[i+1],h=t1-t0,k=(s-t0)/h,
  sl=j=>{const p=j===0?[keys[n-1][0]-2,keys[n-1][1]]:keys[j-1],q=j===n?[keys[1][0]+2,keys[1][1]]:keys[j+1];return (q[1]-p[1])/(q[0]-p[0]);},m0=sl(i)*h,m1=sl(i+1)*h;
  return (2*k**3-3*k*k+1)*a+(k**3-2*k*k+k)*m0+(-2*k**3+3*k*k)*b+(k**3-k*k)*m1;};
const PASTERN=track([[0,44],[.3,38],[.55,28],[.75,10],[.9,-14],[1,-46],[1.1,-76],[1.25,-102],[1.4,-92],[1.53,-64],[1.68,-20],[1.85,22],[2,44]]),
  TOES=track([[0,-7],[.1,0],[.68,0],[.86,18],[1,82],[1.12,122],[1.26,148],[1.4,136],[1.55,104],[1.7,58],[1.86,8],[2,-7]]),
  META=track([[0,36],[.3,32],[.55,22],[.8,-3],[1,-20],[1.2,-9],[1.4,7],[1.6,25],[1.8,36],[2,36]]),
  HTOES=track([[0,-4],[.1,0],[.62,0],[.84,20],[1,66],[1.2,88],[1.4,78],[1.6,46],[1.82,6],[2,-4]]),
  LIFT=track([[0,0],[.5,0],[.98,0],[1.22,.7],[1.5,1],[1.78,.5],[2,0]]);
const foot=(t,a,len)=>{const c=Math.cos(a*rad),d=Math.sin(a*rad),b=a>0?[t[0]-len+len*c,t[1]-len*d]:t;return {ball:b,toe:[b[0]-len*.56*c,b[1]+len*.56*d],tip:[b[0]-len*c,b[1]+len*d]};};
const STAND=.68,LEAD=.2;
// where each foot stands under him when he is walking (run 1) or standing (run 0)
export const neutral=(k,run)=>({nf:418+16*run,ff:338+100*run,nh:1100-38*run,fh:968+64*run})[k];
const OFF={nf:0,ff:.5,nh:LEAD,fh:LEAD+.5};
// Given where his body is at any time, find where each paw comes down. A paw lands where his shoulder or hip
// will be halfway through that step, so when he stops the last steps are short ones that bring his feet under him.
export function walkIn(t,{at,run,cadence,phase0=0,fromRest=false}){
  const phi=t/cadence+phase0,out={};
  for(const k in OFF){const p=phi+OFF[k],n=Math.floor(p),f=p-n,W=j=>{const m=(j+STAND/2-OFF[k]-phase0)*cadence;if(fromRest && m<cadence*.4)return neutral(k,0);return at(m)+neutral(k,run(m));},a=W(n),b=W(n+1),step=Math.abs(b-a),s=f<STAND?f/STAND:1+(f-STAND)/(1-STAND),u=Math.max(0,s-1),e=u*u*(3-2*u),lift=clamp(step/420);
    const before=clamp(Math.abs(a-W(n-1))/500),after=clamp(step/500);
    out[k]={x:a+(b-a)*e-at(t),s,lift,k:s<1?before+(after-before)*ease(s):after,world:a+(b-a)*e,down:f<STAND||step<2};}
  return {feet:out,phase:phi};}
// run 0..1 how much he is walking. low 0..1 carries the head forward and down. shove 0..1 leans his weight forward.
// headAt moves the head from its carried place; headTurn turns it (minus = crown leads).
export function body({phase=0,run=1,neck=30,pitch=0,shove=0,sink=0,reach=0,wag=0,wagAt=0,headAt=[0,0],round=0,look={},breath=0,uid='b',crouch=0,feet=null}={}){
  const REACH=WALK*STAND/2*run,cyc=x=>((x%1)+1)%1,part=p=>{p=cyc(p);return p<STAND?p/STAND:1+(p-STAND)/(1-STAND);},
    bob=(p,A)=>A*run*Math.cos(4*PI*(p-STAND/2)),front=bob(phase,-7)+22*shove+sink,rear=bob(phase+LEAD,-7)+10*Math.abs(shove),
    wt=x=>1-clamp((x-450)/520),by=(x,y)=>y+front*wt(x)+rear*(1-wt(x)),SH=-96*shove,X=([x,y])=>[x+SH*(1-clamp((x-300)/800)*.72),by(x,y)-round*22*Math.exp(-(((x-860)/170)**2))*clamp((560-y)/200)];
  const go=(s,cx,lift)=>{const k=Math.max(0,s-1),e=k*k*(3-2*k);return [s<1?cx-REACH+2*REACH*s:cx+REACH-2*REACH*e,GROUND-18-Math.max(0,LIFT(s))*lift*run];},
    to=(v,r)=>r+(v-r)*run;
  // feet: footprints worked out ahead of time by walkIn(), so a planted paw never moves
  const fore=(p,far)=>{const own=feet?.[far?'ff':'nf'],s=own?own.s:part(p),cx=neutral(far?'ff':'nf',run),t=own?[own.x,GROUND-18-Math.max(0,LIFT(s))*62*own.lift]:go(s,cx,62),kk=own?own.k:run,lean=(24+(PASTERN(s)-24)*kk)*rad,a=TOES(s)*kk,fwd=own?clamp((cx-t[0])/306*.5+.5)*2-1:run?((cx-t[0])/REACH)*run:0;if(far)t[1]-=12;
    const F=foot(t,a,64),wr=[F.ball[0]+88*Math.sin(lean),F.ball[1]-88*Math.cos(lean)],
      sh=X([(far?332:322)-(fwd>0?14:36)*fwd,560-12*fwd]),el=ik(sh,wr,186,310,-1),blade=X([(far?424:440)+18*fwd,330]);
    const l=limb([lerp(blade,sh,.45),sh,lerp(sh,el,.6),el,lerp(el,wr,.5),lerp(el,wr,.9),lerp(wr,F.ball,.1),lerp(wr,F.ball,.55),F.ball,F.toe,F.tip],
      far?[48,[50,34],54,44,32,23,[28,21],[18,19],[21,22],[17,20],[11,11]]:[[50,40],[74,34],[72,50],[52,44],[35,32],[25,24],[30,23],[19,20],[23,23],[18,21],[12,11]]);
    return {...l,t,a,far,fwd,el,wr,...F,kind:'fore'};};
  const back=(p,far)=>{const own=feet?.[far?'fh':'nh'],s=own?own.s:part(p),cx=neutral(far?'fh':'nh',run),t=own?[own.x,GROUND-18-Math.max(0,LIFT(s))*40*own.lift]:go(s,cx,40),kk=own?own.k:run,lean=(17+(META(s)-17)*kk)*rad,a=HTOES(s)*kk,fwd=own?clamp((cx-t[0])/306*.5+.5)*2-1:run?((cx-t[0])/REACH)*run:0;if(far)t[1]-=12;
    const F=foot(t,a,68),hk=[F.ball[0]+158*Math.sin(lean),F.ball[1]-158*Math.cos(lean)],hip=X([(far?934:952)-14*fwd,436]),kn=ik(hip,hk,268,300,1);
    const l=limb([[hip[0]+20,hip[1]-70],[hip[0]+12,hip[1]+10],lerp(hip,kn,.55),kn,lerp(kn,hk,.5),lerp(kn,hk,.86),lerp(hk,F.ball,.04),lerp(hk,F.ball,.5),F.ball,F.toe,F.tip],
      far?[88,[98,104],[98,98],[68,58],[42,36],[23,24],[28,21],[18,19],[21,22],[17,20],[11,11]]:[[76,80],[94,98],[94,88],[66,55],[43,35],[25,25],[31,22],[19,20],[23,23],[18,21],[12,11]]);
    // the back of the thigh curves from the seat to the hock
    const hb=l.L[5],b2=[hip[0]+102,hip[1]+104],b3=lerp(b2,hb,.42),b4=lerp(b2,hb,.76);b3[0]-=36;b4[0]-=28;
    const L=[[hip[0]+92,hip[1]-70],[hip[0]+118,hip[1]+10],b2,b3,b4].concat(l.L.slice(5));
    return {...l,t,a,far,fwd,kn,hk,hip,...F,L,d:curve([...L,...l.R.slice().reverse()],true),kind:'back'};};
  const nf=fore(phase,false),ff=fore(phase+.5,true),nh=back(phase+LEAD,false),fh=back(phase+LEAD+.5,true);
  // ---- neck and head. From withers to poll is one fixed length; `neck` is its angle above level and
  // `pitch` is the head's own angle (minus = nose down). Whoever poses him moves the dog, never the neck.
  const nod=run*Math.sin(4*PI*(phase-STAND/2)-1.1),B=breath*5,W=X([486,286]),na=(neck+1.4*nod)*rad,
    NK=NECK+reach,poll=[W[0]-NK*Math.cos(na)+headAt[0],W[1]-NK*Math.sin(na)+headAt[1]],pr=(pitch+1.2*nod)*rad,
    spin=([x,y])=>[x*Math.cos(pr)-y*Math.sin(pr),x*Math.sin(pr)+y*Math.cos(pr)],off=spin(POLL),hx=poll[0]-off[0],hy=poll[1]-off[1],
    on=p=>{const q=spin(p);return [hx+q[0],hy+q[1]];},throat=on(THROAT),chest=X([264,500]);
  // the crest runs in one line from the withers to the back of his skull; the throat falls from his jaw to his breastbone
  const cr=(t,b)=>{const p=lerp(W,poll,t),u=[(poll[1]-W[1])/NK,-(poll[0]-W[0])/NK];return [p[0]+u[0]*b,p[1]+u[1]*b];},
    th=(t,b)=>{const p=lerp(throat,chest,t),d=[chest[0]-throat[0],chest[1]-throat[1]],l=Math.hypot(...d)||1;return [p[0]+d[1]/l*b,p[1]-d[0]/l*b];};
  const up=clamp((neck-14)/28),crest=[X([700,352]),X([612-10*(1-up),299-3*up]),lerp(cr(-.02,0),cr(.07,-15),up),cr(.3,9-7*up),cr(.66,13-6*up),cr(.98,3)],under=[throat,th(.3,-11),th(.66,-5),X([254,552]),X([288,626])];
  const neckD=curve([...crest,on([40,-20]),on([-6,60]),...under,X([330,600]),X([470,560]),X([590,440])],true);
  const nk=(t,k)=>{const a=t<.5?lerp(crest[2],crest[3],t*2):lerp(crest[3],crest[5],t*2-1),b=lerp(chest,throat,t);return lerp(b,a,k);};
  const trunk=curve([X([340,440]),X([259,540]),X([268,616]),X([330,684]),X([462,700+B]),X([600,676+B]),X([730,606+B*.5]),X([838,520]),X([930,492]),X([1040,520]),X([1070,440]),X([1046,356]),X([962,304]),X([850,296]),X([720,304]),X([600,298]),X([500,284]),X([400,330]),X([322,408])],true);
  // ---- drawing. Every part is inked behind the coat, so shapes that belong together share one outline
  const back0=d=>P(d,INK,`stroke="${INK}" stroke-width="${LINE}"`),mid2=(l,i,k)=>lerp(l.L[i],l.R[i],k);
  const claws=(l)=>`<g transform="translate(${f1(l.ball[0])} ${f1(l.ball[1])}) rotate(${f1(-l.a)})">`+
    ['M-46 17Q-53 4-45-6','M-26 18Q-33 4-25-6'].map(d=>ink(d,[6,2],l.far?'#6b4a40':INK)).join('')+'</g>';
  const leg=(l,n)=>{const id=`${uid}-${n}`,far=l.far,e=8,I=[...Array(e+1).keys()],
      strip=(a,b,k0,k1)=>curve([...I.slice(a,b+1).map(i=>mid2(l,i,k0)),...I.slice(a,b+1).reverse().map(i=>mid2(l,i,i===a||i===b?k0:k1))],true),
      // a white sock with a ragged top, tied to the bones of the foot
      top=l.kind==='fore'?[lerp(l.wr,l.ball,.2),lerp(l.wr,l.ball,.5)]:[lerp(l.hk,l.ball,.5),lerp(l.hk,l.ball,.72)],
      ax=[l.ball[0]-top[0][0],l.ball[1]-top[0][1]],h=Math.hypot(...ax)||1,u=[ax[0]/h,ax[1]/h],v=[-u[1],u[0]],q=(p,s,d)=>[p[0]+v[0]*s+u[0]*d,p[1]+v[1]*s+u[1]*d],
      // everything beyond the ragged line is white, whichever way the toes point
      sock='M'+[q(top[1],-70,4),q(top[1],-24,10),q(top[1],-12,-14),q(top[1],0,6),q(top[1],12,-10),q(top[1],26,8),q(top[1],70,2),q(l.ball,130,20),q(l.ball,130,140),q(l.ball,-130,140),q(l.ball,-130,20)].map(p=>p.map(f1).join(' ')).join('L')+'Z';
    return `<clipPath id="${id}"><path d="${l.d}"/></clipPath>`+P(l.d,far?C.deep:C.coat)+`<g clip-path="url(#${id})">`+
      (far?P(strip(3,e,1.05,.72),'#7d4526'):
        P(strip(l.kind==='back'?1:2,e,-.06,l.kind==='back'?.3:.34),C.shade)+P(strip(l.kind==='back'?3:3,e-1,1.05,.74),C.lit)+
        (l.kind==='back'?P(curve([mid2(l,1,.86),mid2(l,2,1.04),mid2(l,3,1.04),mid2(l,4,1),mid2(l,3,.78),mid2(l,2,.72)],true),C.lit):''))+
      P(sock,far?C.whiteShade:C.white)+(far?'':P(strip(6,e,-.06,.26),C.whiteShade))+'</g>'+claws(l);};
  const root=X([1050,360]),sw=wag*Math.sin(wagAt),
    spine=bendy(root[0]-52,root[1]+2,520,s=>(30-100*s)+(-10+30*s)*sw),tw=s=>s<.14?36-s*70:26.2-16.5*Math.pow((s-.14)/.86,1.1);
  const N=14,pts=[...Array(N+1)].map((_,i)=>spine(i/N)),tail=limb([...pts,lerp(pts[N-1],pts[N],1.5)],[...pts.map((_,i)=>tw(i/N)),3]),
    tw2=(i,k)=>lerp(tail.L[i],tail.R[i],k),tip='M'+[tw2(10,-.2),tw2(10.0|0,.1),tw2(11,.3),tw2(10,.5),tw2(11,.7),tw2(10,.9),tw2(10,1.2),tw2(15,2.5),tw2(15,-1.5)].map(p=>p.map(f1).join(' ')).join('L')+'Z';
  const clip=(n,d,b)=>`<clipPath id="${uid}-${n}"><path d="${d}"/></clipPath><g clip-path="url(#${uid}-${n})">${b}</g>`;
  // collar: a band square across the neck, partway down from his jaw
  const c1=nk(.5,-.02),c2=nk(.62,1.0),cx=[c2[0]-c1[0],c2[1]-c1[1]],cl=Math.hypot(...cx),cu=[cx[0]/cl,cx[1]/cl],cn=[-cu[1],cu[0]],
    down=(cn[0]*(W[0]-poll[0])+cn[1]*(W[1]-poll[1]))>0?1:-1,cq=(t,o)=>{const bow=Math.sin(PI*t)*20;return [c1[0]+cx[0]*t+cn[0]*down*(bow+o),c1[1]+cx[1]*t+cn[1]*down*(bow+o)];},
    K=[-.02,.2,.4,.6,.8,.98],thin=t=>t>.9?.62:t<0?.8:1,band=(a,b)=>curve([...K.map(t=>cq(t,a*thin(t))),...K.slice().reverse().map(t=>cq(t,b*thin(t)))],true),ring=cq(.13,20);
  const bib=curve([on([-10,100]),nk(.8,.2),nk(.5,.2),nk(.2,.2),X([352,540]),X([340,600]),X([366,660]),X([360,760]),X([180,740]),X([170,520]),nk(.5,-.4),on([-60,150])],true);
  return {head:[hx,hy],on,poll,pitch,svg:
    `<g id="${uid}-tail">${back0(tail.d)}${P(tail.d,C.coat)}${clip('tl',tail.d,P(limb(pts.slice(0,13),pts.slice(0,13).map((_,i)=>[ -tw(i/N)*.1,tw(i/N)*1.1])).d,C.shade)+P(tip,C.white))}</g>`+
    back0(fh.d)+leg(fh,'fh')+back0(ff.d)+leg(ff,'ff')+
    back0(nh.d)+back0(trunk)+back0(neckD)+`<g transform="translate(${f1(hx)} ${f1(hy)}) rotate(${f1(pr/rad)})">${outline(look)}</g>`+back0(nf.d)+
    P(trunk,C.coat)+P(nh.d,C.coat)+P(neckD,C.coat)+
    clip('tr',trunk,
      // light along the back, then the ribcage turning under, then the white running all the way beneath him
      P(curve([X([420,250]),X([480,326]),X([590,340]),X([700,350]),X([840,338]),X([950,344]),X([1030,392]),X([1080,450]),X([1140,380]),X([1040,240]),X([800,220])],true),C.lit)+
      P(curve([X([360,620]),X([470,618]),X([600,588]),X([720,520]),X([826,430]),X([880,500]),X([950,600]),X([680,800]),X([360,790])],true),C.shade)+
      P(curve([X([300,664]),X([420,674+B]),X([540,664+B]),X([670,618+B]),X([790,540]),X([860,530]),X([740,740]),X([420,800]),X([260,760])],true),C.whiteShade)+
      // two quiet ribs
      ink(`M${X([604,520]).map(f1).join(' ')}Q${X([626,580]).map(f1).join(' ')} ${X([604,640]).map(f1).join(' ')}`,[1,7,1],C.shade)+ink(`M${X([664,500]).map(f1).join(' ')}Q${X([684,552]).map(f1).join(' ')} ${X([664,606]).map(f1).join(' ')}`,[1,6,1],C.shade))+
    clip('nk',neckD,P(curve([on([110,-150]),cr(.66,40),cr(.3,40),cr(-.1,30),X([600,330]),cr(-.05,-34),cr(.3,-30),cr(.7,-24),on([90,-40])],true),C.lit)+
      // his jaw throws one shadow across the throat
      P(curve([on([118,-40]),on([128,30]),on([92,120]),on([40,168]),on([-20,150]),on([-20,60]),on([60,0])],true),C.deep,'opacity=".8"'))+
    clip('nb',neckD,P(bib,C.white))+clip('tb',trunk,P(bib,C.white))+
    // the edge of his shoulder blade, felt more than seen
    ink(`M${X([500,344]).map(f1).join(' ')}Q${X([470,440]).map(f1).join(' ')} ${X([424,520]).map(f1).join(' ')}`,[1,7,1],C.shade)+
    leg(nh,'nh')+ink(curveOpen([[nh.hip[0]-94,nh.hip[1]+40],nh.R[2],nh.R[3]]),[1,7,9])+
    clip('nl0',nf.d,'')+leg(nf,'nf')+ink(curveOpen([nf.L[2],nf.L[3],nf.L[4]]),[1,9,1])+ink(curveOpen([lerp(nf.R[1],nf.R[2],.6),nf.R[3],nf.R[4]]),[1,8,1])+
    `<g id="${uid}-collar">`+P(band(-17,17),'#4a2d23',`stroke="${INK}" stroke-width="8"`)+P(band(-11,-3),'#6b4636')+
      `<g transform="translate(${f1(ring[0])} ${f1(ring[1])}) rotate(${f1(8*nod)})"><circle r="11" fill="none" stroke="${INK}" stroke-width="9"/><circle r="11" fill="none" stroke="#d8d0c8" stroke-width="4"/>`+P('M0 9C18 9 28 22 27 38C25 56 10 65-4 61C-18 58-26 44-23 29C-20 15-12 9 0 9Z','#3f6aa8',`stroke="${INK}" stroke-width="6"`)+P('M-12 25H16M2 25V52','none','stroke="#fff3dc" stroke-linecap="butt" stroke-width="7"')+'</g></g>'+
`<g transform="translate(${f1(hx)} ${f1(hy)}) rotate(${f1(pr/rad)})">${prohead({...look,uid:uid+'h'})}</g>`};
}
const curveOpen=p=>curve(p);
