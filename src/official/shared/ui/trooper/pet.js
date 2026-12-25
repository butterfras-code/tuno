// Petting Trooper. Your finger (or mouse) is the hand: he pushes into wherever you touch, melts while you scratch,
// opens his eyes when you stop, and leans after you when you leave.
import {onHead} from './figure.js';import {minutePose} from './minute.js';import {clamp,ease} from './time.js';
const REST=onHead([0,0]),mix=(a,b,k)=>Array.isArray(a)?a.map((v,i)=>v+(b[i]-v)*k):a+(b-a)*k,cl=(v,m)=>Math.max(-m,Math.min(m,v));
export function pet(start=0){
  const s={t:start,x:0,y:0,vx:0,vy:0,T:0,E:0,shut:0,still:0,gone:9e3,nudge:0,boop:9e3,held:0,ph:0,last:null,over:false,side:0};
  // where his head is right now, to know whether you are touching it
  const centre=()=>[REST[0]+s.x,REST[1]+s.y];
  const touching=p=>{if(!p)return false;const c=centre(),g=s.over?1.28:1;return ((p[0]-c[0])/(190*g))**2+((p[1]-c[1]+4)/(185*g))**2<1;};
  return {state:s,touching,tap(p){const c=centre();if(p&&Math.hypot(p[0]-c[0]+48,p[1]-c[1]-88)<62)s.boop=0;},
    step(ms,p){const dt=Math.min(.05,ms/1000),on=touching(p);s.over=on;
      // how hard you are scratching, from how fast your finger moves
      const sp=on&&s.last?Math.min(2600,Math.hypot(p[0]-s.last[0],p[1]-s.last[1])/Math.max(dt,.008)):0;s.last=on?p:null;
      s.E+=((on?clamp(sp/750):0)-s.E)*(1-Math.exp(-dt/(sp>200?.16:.5)));s.T+=((on?1:0)-s.T)*(1-Math.exp(-dt/(on?.16:.42)));
      s.still=on&&s.E<.32?s.still+ms:0;s.held=on?s.held+ms:0;s.gone=on?0:s.gone+ms;s.boop+=ms;
      // when you rest your hand he waits, then pushes up into it to remind you
      const k=(s.still-1300)%2100;s.nudge=s.still>1300&&k<420?Math.sin(k/420*Math.PI):0;
      const v=on?[p[0]-REST[0],p[1]-REST[1]]:s.gone<900?s.goal||[0,0]:[0,0];if(on)s.goal=v;
      const lag=on||s.gone<900?1:0,tx=lag*cl(v[0]*.15,26),ty=lag*(cl(v[1]*.2,30)+(v[1]>70?-34:v[1]<-40?-8:10))-20*s.nudge;
      // a soft spring, so his weight arrives after your touch does
      s.vx+=((tx-s.x)*70-s.vx*13.5)*dt;s.vy+=((ty-s.y)*70-s.vy*13.5)*dt;s.x+=s.vx*dt;s.y+=s.vy*dt;
      const want=on?(s.still>650?0:s.held>220?1:0):0;s.shut+=(want-s.shut)*(1-Math.exp(-dt/(want?.2:.11)));s.side+=(cl(on?v[0]:s.gone<700?v[0]*.8:0,200)-s.side)*(1-Math.exp(-dt/.22));
      s.ph+=dt*(7+9*s.E+3*s.T);if(s.T<.04&&s.boop>1500)s.t+=ms;return s;},
    pose(){const s=this.state,q=minutePose(s.t),T=clamp(s.T),E=s.E,wob=Math.sin(s.ph*2.1),lx=Math.max(0,-s.side),rx=Math.max(0,s.side),left=clamp(lx/95),right=clamp(rx/95),chin=s.goal&&s.goal[1]>70?T:0,miss=s.gone<1500&&s.gone>0?ease(s.gone/200)*(1-ease((s.gone-1000)/500)):0,
        bo=s.boop<1500?ease(s.boop/90)*(1-ease((s.boop-1200)/300)):0,li=s.boop>330&&s.boop<1150?Math.sin((s.boop-330)/820*Math.PI):0;
      const bl=q.look.blink,shut=s.shut,g=s.goal||[0,0];
      const look={...q.look,blink:[Math.max(mix(bl[0],shut,T),bo*(s.boop<300?.9:.15)),Math.max(mix(bl[1],shut,T),bo*(s.boop<300?.9:.15))],
        gaze:mix(mix(q.look.gaze,[cl(g[0]*.05,8),cl(g[1]*.06-2,9)],Math.max(T,miss)),[-1,9],bo),worry:mix(q.look.worry,s.still>650?.9:.05,T)+.7*miss*(1-T),
        mouth:Math.max(mix(q.look.mouth,.36*E+.05*T,T),li*.3),lick:Math.max(q.look.lick*(1-T),li),lickAt:li?.15+.7*clamp((s.boop-330)/820):q.look.lickAt,teeth:q.look.teeth*(1-T),
        earN:mix(q.look.earN,-7*left+(right>.2?-14*right:0)-3+4*E*wob,T)+7*s.nudge,earF:mix(q.look.earF,-13*left-3-4*E*Math.sin(s.ph*2.1+1),T)+7*s.nudge};
      return {...q,look,bend:mix(q.bend,.86*Math.min(1,lx*.0046)-.42*Math.min(1,rx*.009)+.05*E*Math.sin(s.ph),T),headTurn:mix(q.headTurn,-11*left+10*right+3.5*chin+3.2*E*wob,T),
        headAt:[mix(q.headAt[0],0,T)+s.x,mix(q.headAt[1],0,T)+s.y+3*E*wob],wag:mix(q.wag,(3+11*E+4*(1-ease((s.still-600)/500))*T)*Math.sin(s.ph*1.3),T),breath:mix(q.breath,.5+.5*Math.sin(s.ph*.3),T)};}};}
