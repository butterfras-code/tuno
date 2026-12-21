import { offerPaw } from './percy-paw.ts';
import type { drawing } from './buddies.ts';
import { group } from '../../../shared/ui/dog-artwork.ts';
import { percyTail } from './percy-tail.ts';

type Parts = ReturnType<typeof drawing>['part'];
const smooth = (t:number) => t<=0 ? 0 : t>=1 ? 1 : t*t*(3-2*t);

function expression(part:Parts) {
  const jaw=part('jaw'), throat=part('throat'), tongue=part('spotted'), tooth=part('tooth');
  const eyes=['left','right'].map(side=>part('gaze-eye-'+side));
  return (opening:number,joy:number,gaze:number)=>{
    const open=Math.max(opening,joy*.48);
    const lower=`Q344 ${179+62*open} 317 ${207+59*open} C298 ${229+52*open} 267 ${228+39*open} 233 ${255+14*open} Q175 282 130 218`;
    const lip=`316 ${167+64*open} `;
    jaw.setAttribute('transform',`translate(0 ${open*2})`);
    jaw.children[0]!.setAttribute('d',`M141 242 Q194 266 195 191 C251 234 283 ${175+66*open} ${lip}${lower}`);
    jaw.children[1]!.setAttribute('d','M'+lip+lower);
    const inside=`M193 191 Q229 223 275 196 C300 182 309 159 327 170 C330 ${172+71*open} 314 ${175+81*open} 283 ${194+56*open} Q231 ${224+30*open} 195 191Z`;
    for(const path of throat.children)path.setAttribute('d',inside);
    tooth.setAttribute('display',open>.08?'inline':'none');
    tooth.setAttribute('transform',`translate(295 ${193+49*open}) scale(1 ${open})`);
    tongue.setAttribute('display',joy>.005?'inline':'none');
    tongue.setAttribute('transform',`translate(270 ${205+18*open}) rotate(-12) scale(.91 ${joy*.91})`);
    for(const eye of eyes)eye.setAttribute('transform',`translate(${gaze*(6-3*opening)} ${gaze*(3+3*opening)})`);
  };
}

// Independent expression clock. Neither the beat nor the breathing moves
// the contact shadows, haunches or feet. Only animate visible instances.
export function percyIdle(part:Parts, root:SVGElement, reduced:MediaQueryList,
  paint:(seconds:number,breath:number,tilt:number)=>void) {
  const eyes=['left','right'].map(side=>({lid:part('blink-'+side),lash:part('lash-'+side),brow:part('brow-'+side)}));
  const neck=part('neck');
  let frame=0, visible=false, previous=-1;
  let elapsed=0, previousTime=performance.now();
  const stage=root.closest('[data-pose]');
  function tick(now:number) {
    // The preview measures the muzzle once at launch. Suspend idle head
    // motion until the bite finishes, then resume from that exact phase.
    const catching=stage?.getAttribute('data-pose')==='catch';
    const dt=Math.max(0,Math.min(64,now-previousTime));
    if(!catching)elapsed+=dt;
    previousTime=now;
    const t=reduced.matches?0:elapsed/1000%8;
    const eyesAt=reduced.matches?0:now/1000%8;
    const breath=Math.sin(Math.PI*t);
    const blink=catching ? 0 : 1-smooth((Math.min(...[.83,3.63,5.77].map(peak=>Math.abs(eyesAt-peak)))-.008)/.084);
    if(blink!==previous){
      previous=blink;
      for(const {lid,lash,brow} of eyes){
        lid.setAttribute('transform',`translate(0 ${6*blink}) scale(1 ${1-.985*blink})`);
        brow.setAttribute('transform',`translate(0 ${3*blink})`);
        lash.setAttribute('d',`M-24 ${11-4*blink} Q-19 ${-13+24*blink} -4 ${-15+26*blink} Q14 ${-18+29*blink} 26 ${3+3*blink}`);
      }
    }
    neck.setAttribute('transform',`translate(0 ${-1.28*breath})`);
    paint(now/1000,breath,.8*breath-4*(smooth((t-1)/.65)-smooth((t-2.34)/.8)));
    if(visible&&!reduced.matches)frame=requestAnimationFrame(tick);
  }
  function reset(){
    cancelAnimationFrame(frame);
    if(visible || reduced.matches)tick(performance.now());
  }
  const observer=new IntersectionObserver(entries=>{
    visible=entries.at(-1)!.isIntersecting;
    reset();
  });
  tick(performance.now());
  observer.observe(root);
  reduced.addEventListener('change',reset);
  return ()=>{
    observer.disconnect();
    reduced.removeEventListener('change',reset);
    cancelAnimationFrame(frame);
  };
}

export function percyPose(part:Parts,head:SVGElement,treat:SVGElement,body:SVGElement,face:SVGElement,
  target:DOMPoint, reduced:MediaQueryList) {
  // The torso faces left. Reflect only the skull around the neck. Both head layers and the bone share the outer
  // head gesture. The native mouth (320,184) maps to the Storybook bite.
  const scale=.625;
  const dx=target.x+320*scale, dy=target.y-184*scale;
  const origin=`translate(${dx} ${dy}) scale(${-scale} ${scale})`;
  head.ownerSVGElement!.setAttribute('viewBox',`${dx-570*scale} ${dy-22*scale} 540 540`);
  const muzzle=group('percy-muzzle');
  muzzle.append(part('muzzle'));
  treat.after(muzzle);
  for(const node of [body,face,muzzle]){
    node.setAttribute('transform',origin);
    node.setAttribute('stroke-linejoin','round');
    node.setAttribute('stroke-linecap','round');
  }
  body.setAttribute('transform',`translate(${dx-396*scale} ${dy}) scale(${scale})`);
  const paw=offerPaw(part), look=expression(part), tail=percyTail(part('tail'));
  const stage=head.ownerSVGElement!.parentElement!;
  let lift=0, pitch=0, breath=0, tilt=0, lastPose='', wagUntil=0, smile=0, happyAt=0;
  let jaw=0, gaze=0, joyLimit=0;
  function position(){
    const rise=-scale*(4*breath+10*lift);
    head.setAttribute('transform',`translate(0 ${rise}) rotate(${pitch-tilt} ${dx-203*scale} ${dy+220*scale})`);
  }
  const stop=percyIdle(part,body,reduced,(seconds,b,t)=>{
    breath=b; tilt=t;
    position();
    tail(seconds*2,reduced.matches?0:smooth((wagUntil-seconds)/.32),false,reduced.matches);
    if(lastPose==='happy' && smile>0 && !reduced.matches && seconds>happyAt+.45){
      smile=joyLimit*(1-smooth((seconds-happyAt-.45)/.45));
      look(jaw,smile,gaze);
    }
  });
  function draw(t:number,angle:number,opening:number,joy:number,attention:number){
    const now=performance.now()/1000;
    const pose=stage.dataset.pose!;
    if(lastPose!==pose){
      wagUntil=now+(['wag','beg','catch','happy'].includes(pose)?1.6:0);
      if(pose==='happy')happyAt=now;
      lastPose=pose;
    }
    lift=t;
    pitch=(angle+9)*.26;
    jaw=opening;
    gaze=attention;
    joyLimit=joy;
    smile=pose==='happy'?joy*(reduced.matches?1:1-smooth((now-happyAt-.45)/.45)):Math.min(smile,joy);
    paw(lift);
    look(jaw,smile,gaze);
    position();
  }
  return {draw,remove(){stop();muzzle.remove()}};
}
