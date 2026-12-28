// Everything behind his shoulders, for a standing Trooper seen from the front.
// The back end is worked out in a small space of its own (along the spine, sideways, up) and then projected, so the
// barrel, hips, legs and tail all swing together. swing is in degrees: + puts his rump to screen right.
import {limb,lerp} from '../uno/story/trot.js';
import {curve} from '../uno/story/tail.js';
import {ink,P,C} from './figure.js';import {clamp,ease} from './time.js';
const INK='#2a1512',LINE=15,rad=Math.PI/180,f1=v=>v.toFixed(1),B=d=>P(d,INK,`stroke="${INK}" stroke-width="${LINE}"`);
const mix=(a,b,t)=>a+(b-a)*t;
const PAW='M-45 0C-50-24-26-44 0-44C26-44 50-24 45 0C44 18 30 24 15 20C6 29-8 29-15 20C-30 24-44 18-45 0Z';
const LEN=400,X0=318,Y0=992;
// swing: hips. tail: {phase (turns), size 0..1}. step: [near, far] lift 0..1 and reach
export function rear({swing=15,shoulder=12,tail=0,whirl=1,wag=0,steps=[{x:0,lift:0},{x:0,lift:0}],squash=0,stand=1,hips=null,uid='trooper-r'}={}){
  // hips(k): how far that part of him has moved, {x,y} in units, roll and yaw in degrees. k is 0 at the shoulders, 1 at the tail.
  // Only the pelvis really travels; the feet stay where they stand, so his legs flex under it.
  // Lower the pelvis as the stifle folds. Keep the shoulder fixed.
  const load=clamp(stand),folded=1-ease(load/.67);
  const hp=k=>hips?hips(clamp(k)):{x:0,y:0,roll:0,yaw:0};
  // the spine curls: its heading turns from the shoulders' to the hips' along the way
  const N=14,sp=[[X0,0,shoulder]];for(let i=1;i<=N;i++){const th=mix(shoulder,swing,ease(i/N*1.15)),[x,d]=sp[i-1];sp.push([x+LEN/N*Math.sin(th*rad),d+LEN/N*Math.cos(th*rad),th]);}
  const zoom=d=>1-.00022*d,at=(k,l,h)=>{const i=Math.min(N,Math.max(0,k*N)),a=Math.floor(i),t=i-a,p=sp[a],q=sp[Math.min(N,a+1)],th=mix(p[2],q[2],t)*rad,d=mix(p[1],q[1],t)-l*Math.sin(th),z=zoom(d);
    return [X0+(mix(p[0],q[0],t)+l*Math.cos(th)-X0)*z,Y0-h*z-d*.15,th/rad];};
  // half width, top and underside of him at stations down the body: deep ribs, hard tuck, compact hips
  const S=k=>({w:k<.45?mix(148,132,k/.45):k<.72?mix(132,88,ease((k-.45)/.27)):mix(88,112,ease((k-.72)/.2)),t:712+10*Math.sin(k*Math.PI)-(k>.85?(k-.85)*170:0)-squash*30,b:k<.4?mix(352,372,k/.4):k<.74?mix(372,490,ease((k-.4)/.34)):mix(490,440,ease((k-.74)/.26))});
  const M=26,rib=[...Array(M+1).keys()].map(i=>{const k=i/M,s=S(k),c=at(k,0,(s.t+s.b)/2),z=zoom(0),th=c[2]*rad,rx=Math.max(34,s.w*Math.abs(Math.cos(th))+46*Math.abs(Math.sin(th))),ry=(s.t-s.b)/2,m=hp(k);c[0]+=m.x-(1-load)*29*k;c[1]+=m.y+(1-load)*(90+252*k);return {c,rx,ry,k,s,roll:m.roll};});
  const E=(r,g=0)=>`<ellipse cx="${f1(r.c[0])}" cy="${f1(r.c[1])}" rx="${f1(r.rx+g)}" ry="${f1(r.ry+g)}" transform="rotate(${f1(r.roll)} ${f1(r.c[0])} ${f1(r.c[1])})"/>`;
  const side=swing>=0?1:-1;
  // ---- hind legs: hip, knee toward his nose, hock away from it, white foot
  const leg=(l,st)=>{const th=swing*rad,b=Math.sin(th),m=hp(.95),tw=l*Math.sin(m.yaw*rad),rl=l*74*Math.sin(m.roll*rad),put=(p,k,j)=>[p[0]+m.x*k,p[1]+m.y*k+rl*j],hip=put(at(.93+.42*tw,l*74,560),1,1),kn=put(at(.8+.5*tw,l*88,400+st.lift*34),.62,.7),hk=put(at(1.1+.12*tw,l*82+st.x*.5,205+st.lift*50),.2,.1),ft=at(1.0,l*88+st.x,34+st.lift*70),toe=[ft[0]-(26*b+4),ft[1]+20];
    // The far foot steps back first, then the near foot follows.
    if(load<1){
      const close=l===side;
      const step=ease((load-(close?.28:0))/.7);
      const fold=(target,start,t)=>{for(let j=0;j<2;j++)target[j]=mix(start[j],target[j],t);};
      fold(hip,close?[562,764]:[416,766],load);
      fold(kn,close?[501,822]:[365,840],load);
      fold(hk,close?[602,895]:[447,891],load);
      fold(ft,close?[490,943]:[309,912],step);
      ft[1]-=42*Math.sin(Math.PI*step);
    }
    const L=limb([[hip[0]-side*16,hip[1]+22],lerp(hip,kn,.5),kn,lerp(kn,hk,.5),hk,lerp(hk,ft,.5),[ft[0],ft[1]-14],[ft[0],ft[1]+4]],[48,68,62,43+11*folded,30+10*folded,24+13*folded,20,14]);return {...L,hip,kn,hk,ft,toe,l};};
  const near=leg(side,steps[0]),far=leg(-side,steps[1]);
  const drawLeg=(L,isFar,n)=>{const id=`${uid}-${n}`,sock=lerp(L.hk,L.ft,.52),m=(i,t)=>lerp(L.L[i],L.R[i],t);
    const paw=`<g transform="translate(${f1(L.ft[0]-10*Math.sin(swing*rad))} ${f1(L.ft[1]+4)}) scale(${isFar===true?.9:.98})">`+P(PAW,INK,`stroke="${INK}" stroke-width="15"`)+P(PAW,isFar===true?C.whiteShade:C.white)+(isFar===true?'':P('M16-36C34-30 48-18 44 2C44 18 30 24 16 20C26 4 26-18 16-36Z',C.whiteShade))+['M-15 21C-20 11-18 0-12-8','M14 21C9 11 11 0 16-8'].map(d=>ink(d,[7,2])).join('')+'</g>';
    if(isFar===2)return B(L.d)+paw;return (isFar?B(L.d)+paw:'')+`<clipPath id="${id}"><path d="${L.d}"/></clipPath>`+P(L.d,isFar?C.deep:C.coat)+`<g clip-path="url(#${id})">`+(isFar?'':P(curve([m(1,side>0?.02:.98),m(2,side>0?-.1:1.1),m(3,side>0?-.1:1.1),m(4,side>0?-.1:1.1),m(4,.5),m(3,.42),m(2,side>0?.3:.7)],true),side>0?C.shade:C.lit))+
      P(`M${f1(sock[0]-90)} ${f1(sock[1]+6)}L${f1(sock[0]-14)} ${f1(sock[1]-10)}L${f1(sock[0])} ${f1(sock[1]+8)}L${f1(sock[0]+14)} ${f1(sock[1]-8)}L${f1(sock[0]+90)} ${f1(sock[1]+4)}L${f1(sock[0]+90)} ${f1(sock[1]+260)}L${f1(sock[0]-90)} ${f1(sock[1]+260)}Z`,isFar?C.whiteShade:C.white)+'</g>';};
  // ---- the tail: a stiff whip. It swings round as one nearly straight piece, and only curls a little, up and toward his back.
  // Worked out as directions in space (across him, up, behind him), then seen from where you sit.
  const rm=hp(1),r0=at(1.0,0,668),root=[r0[0]+rm.x+rm.roll*1.5,r0[1]+rm.y],TILT=50*rad,YAW=24*rad,CURL=.85,LONG=420,
   T=[...Array(13).keys()].map(i=>i/12),tailAt=turn=>{const o=52*rad*whirl;let x=root[0],y=root[1]-4;return T.map((s,i)=>{if(i){const a=(turn-.045*s*whirl)*Math.PI*2,m=s-1/24;
      let v=[Math.sin(o)*Math.cos(a),Math.cos(o)*Math.sin(TILT)+Math.sin(o)*Math.sin(a)*Math.cos(TILT)+CURL*m*.9,Math.cos(o)*Math.cos(TILT)-Math.sin(o)*Math.sin(a)*Math.sin(TILT)-CURL*m*.45];const n=Math.hypot(...v);v=v.map(c=>c/n*LONG/12);
      x+=v[0]*Math.cos(YAW)+v[2]*Math.sin(YAW);y-=v[1];}// Sweep the resting tail up with the hips, preserving its full arc.
      const bend=s*s;
      const a=wag*rad,dx=340*(1.22*s-.22*bend),dy=-11+332*s-183*bend-205*bend*s;
      const rest=[600+dx*Math.cos(a)-dy*Math.sin(a),820+dx*Math.sin(a)+dy*Math.cos(a)];
      return lerp(rest,[x,y],load);});};
  const pts=tailAt(tail),tl=limb([...pts,lerp(pts[11],pts[12],1.5)],[...T.map(s=>s<.12?22:21-13*Math.pow(s,.9)),3]),tm=(i,k)=>lerp(tl.L[i],tl.R[i],k);
  // two trailing arcs where the tip has just been
  const ghost=[.10,.19].map((back,j)=>ink(curve([...Array(9).keys()].map(i=>tailAt(tail-.05-back*(i/8)*1.5)[j?10:12])),[22-6*j,12,1],j?C.coat:C.white).replace('/>',` opacity="${(whirl>.55?.75*(whirl-.4)/.6*(1-.3*j):0).toFixed(2)}"/>`)).join('');
  const all=rib.map(r=>E(r)).join(''),top=rib.map(r=>[r.c[0]+r.ry*Math.sin(r.roll*rad),r.c[1]-r.ry]),bot=rib.map(r=>[r.c[0]-r.ry*Math.sin(r.roll*rad),r.c[1]+r.ry]);
  const strip=(e,o1,o2)=>curve([...e.map(p=>[p[0],p[1]+o1]),...e.slice().reverse().map(p=>[p[0],p[1]+o2])].filter((_,i)=>i%2===0),true);
  // skin stretched from rump to thigh, so no dent opens between them as the pelvis rolls: the hull of both outer edges
  const edge=[near.hip];for(const q of rib.slice(-9))for(let a=-63;a<=90;a+=9){const u=q.rx*Math.cos(a*rad)*side,v=q.ry*Math.sin(a*rad),c=Math.cos(q.roll*rad),s=Math.sin(q.roll*rad);edge.push([q.c[0]+u*c-v*s,q.c[1]+u*s+v*c]);}
  for(let i=1;i<=2;i++)edge.push(side>0===(near.L[i][0]>near.R[i][0])?near.L[i]:near.R[i]);
  const cross=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]),half=ps=>{const h=[];for(const p of ps){while(h.length>1&&cross(h[h.length-2],h[h.length-1],p)<=0)h.pop();h.push(p);}h.pop();return h;};
  edge.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);const skin='M'+[...half(edge),...half([...edge].reverse())].map(p=>p.map(f1).join(' ')).join('L')+'Z';
  return {root,svg:
    `<ellipse cx="${f1(mix(X0,near.ft[0],.75))}" cy="956" rx="230" ry="30" fill="#5b3a33" opacity=".16"/>`+
    ghost+B(tl.d)+P(tl.d,C.coat)+`<clipPath id="${uid}-t"><path d="${tl.d}"/></clipPath><g clip-path="url(#${uid}-t)">${P(curve([tm(0,.6),tm(3,.6),tm(6,.6),tm(9,.6),tm(9,1.2),tm(6,1.2),tm(3,1.2),tm(0,1.2)],true),C.shade)}${P('M'+[tm(9,-.3),tm(9,.2),tm(10,.4),tm(9,.6),tm(10,.8),tm(9,1.3),tm(13,2.6),tm(13,-1.6)].map(p=>p.map(f1).join(' ')).join('L')+'Z',C.white)}</g>`+
    drawLeg(far,true,'f')+
    drawLeg(near,2,'o')+B(skin).replace('/>',' stroke-linejoin="round"/>')+`<g fill="${INK}" stroke="${INK}" stroke-width="${LINE}">${all}</g><g fill="${C.coat}">${all}</g>${P(skin,C.coat)}<clipPath id="${uid}-b">${all}</clipPath><g clip-path="url(#${uid}-b)">`+
      P(strip(top,-40,34),C.lit)+P(strip(bot.slice(0,17),-84,60),C.shade)+P(strip(bot.slice(0,19),-24,60),C.whiteShade)+'</g>'+
    drawLeg(near,false,'n')+
    // The crease narrows into the knee as the leg straightens.
    `<g transform="translate(${f1(near.kn[0])} ${f1(near.kn[1])}) scale(${folded}) translate(-501 -822)">` + ink('M529 694C464 730 427 815 506 864',[4,8,2]) + P('M521 724Q476 754 476 800Q495 761 521 724Z',C.lit) + '</g>'};}
