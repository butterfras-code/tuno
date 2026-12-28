import { animatedUno } from '../../src/official/shared/ui/expectant-uno.ts';
import { drawing } from '../../src/official/shared/ui/buddies.ts';
import { percyPose } from '../../src/official/shared/ui/percy-pose.ts';
import { chewAt } from '../../src/official/shared/ui/uno/anatomy.js';
import { group } from '../../src/shared/ui/dog-artwork.ts';
import seated from '../../src/official/assets/character/percy-expectant.svg' with {type:'text'};
import { percyTail } from '../../src/official/shared/ui/percy-tail.ts';
import { advance, motion } from './clock.js';
import { attention } from './delivery.mjs';
import { play } from '../../src/official/shared/ui/percy-wrestle.js';

const $=id=>document.getElementById(id);
const toggle=(id,value)=>$(id).setAttribute('aria-pressed',String(value));
const active=id=>$(id).getAttribute('aria-pressed')==='true';
// The review controls need the editable paw and its joint overlay. The
// practice companion now draws its own skeleton without those review parts.
function reviewPercy(){
  const node=document.createElement('div'), {root:svg,part}=drawing(seated);
  node.className='uno';
  node.dataset.buddy='Percy';
  node.append(svg);
  const body=part('tuner-facing'),head=group('head'),face=group('buddy-face'),treat=group('treat');
  body.classList.add('buddy-body');
  svg.append(head);
  head.append(face,treat);
  treat.innerHTML=chewAt(649,577,14,.83,.57).replaceAll('id="','id="review-');
  face.append(part('head'));
  const rig=percyPose(part,head,treat,body,face,new DOMPoint(649,577),motion);
  let lift=0,from=0,to=0,duration=0,elapsed=0;
  const smooth=v=>v<=0?0:v>=1?1:v*v*(3-2*v);
  function pose(value){
    node.dataset.pose=value;
    from=lift;
    to=Number(value==='beg'||value==='catch');
    duration=Math.max(150,Math.abs(to-from)*(to?460:390));
    elapsed=0;
  }
  function step(dt){
    elapsed+=dt;
    lift=from+(to-from)*(motion.matches?1:smooth(elapsed/duration));
    const catching=node.dataset.pose==='catch';
    const bite=catching?(motion.matches?1:(elapsed-duration)/450):0;
    const remaining=1-Math.min(1,Math.max(0,bite));
    treat.style.display=catching && bite>=0?'':'none';
    treat.setAttribute('transform',`translate(${-232*remaining} ${8+96*remaining-176*remaining*(1-remaining)}) rotate(${-26*remaining} 649 577)`);
    const joy=Number(node.dataset.pose==='happy');
    rig.draw(lift,18*lift-9,smooth(bite)-smooth((bite-1)*4),joy,smooth(2*bite));
  }
  return {node,svg,pose,step};
}
const uno=animatedUno('compare-',false), percy=reviewPercy();
for(const [id,dog] of [['uno',uno],['percy',percy]]){
  $(id).prepend(dog.node);
  dog.pose('rest',true);
}
const tail=percyTail(percy.svg.querySelector('.buddy-tail'));
const stage=$('stage'), scene=$('scene');
const buttons=[...document.querySelectorAll('[data-pose]:is(button)')];
let playing=true, pose='rest', age=0, beat=0, previous=0, recovered=false, power=0;
const isScene=()=>pose==='attention'||pose==='play';
const cue=name=>{for(const dog of [uno,percy])dog.pose(name)};
const run=value=>{playing=value;$('run').textContent=value?'Pause':'Play'};

function layout(){
  const cast=$('cast').value;
  for(const id of ['uno','percy']){
    $(id).hidden=isScene() || (cast!=='both' && cast.toLowerCase()!==id);
    $(id).classList.toggle('solo',cast!=='both');
    $(id).classList.toggle('fixed',!!$('size').value);
  }
  stage.style.setProperty('--size',$('size').value?$('size').value+'px':'');
  scene.hidden=!isScene();
  scene.classList.toggle('wide',pose==='play');
  $('status').textContent=isScene()?'Percy only · Separate Workshop scene':
    pose==='catch'?'Press Catch again to interrupt the flight.':
    active('guide')?'Dashed outlines mark the resting hip and paws.':'';
}

function select(next){
  if(next==='catch' && pose==='catch')cue('beg');
  pose=next;
  age=0;
  recovered=false;
  if(pose!=='catch')toggle('repeat',false);
  for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset.pose===pose));
  layout();
  if(isScene())cue('rest');
  else {scene.replaceChildren();cue(pose)}
  draw(0);
}

function draw(dt){
  advance(dt);
  percy.step(dt);
  age+=dt;
  beat+=dt*Number($('tempo').value)/60000;
  if(isScene()){
    // The two authored scenes have separate aspect ratios and no seated transition.
    const t=motion.matches ? (pose==='play'?0:3.5) : age/1000;
    scene.innerHTML=pose==='play'?play(t%5*36,true):attention(Math.min(4.6,t));
    if(pose==='attention' && age>=4600)run(false);
    return;
  }
  if(pose==='catch'){
    if(age>=1100 && !recovered){recovered=true;cue('happy')}
    if(age>=2200){
      if(active('repeat'))select('catch');
      else select('rest');
      return;
    }
  }
  const wag=pose==='wag' && !motion.matches;
  const sides=$('mode').value==='side';
  power+=(Number(wag)-power)*(1-Math.exp(-dt/80));
  if(motion.matches)power=0;
  if(wag || power>.001 || motion.matches)tail(beat,power,sides,motion.matches);
}

function reference(){
  const body=percy.svg.querySelector('.buddy-body');
  const overlay=document.createElementNS(body.namespaceURI,'g');
  overlay.setAttribute('transform',body.getAttribute('transform'));
  overlay.style.cssText='fill:none;stroke:#29d6b5;stroke-width:4;stroke-dasharray:9 6;pointer-events:none';
  for(const key of ['near-haunch','paw-left','paw-right']){
    const part=body.querySelector('[id$="-expectant-'+key+'"]');
    const path=document.createElementNS(body.namespaceURI,'path');
    path.setAttribute('d',part.firstElementChild.getAttribute('d'));
    path.setAttribute('transform',part.getAttribute('transform')||'');
    overlay.append(path);
  }
  percy.svg.append(overlay);
  overlay.style.display='none';
  return overlay;
}
const overlay=reference();
for(const button of buttons)button.onclick=()=>{run(true);select(button.dataset.pose)};
$('guide').onclick=()=>{
  toggle('guide',!active('guide'));
  overlay.style.display=active('guide')?'':'none';
  layout();
};
$('cast').onchange=()=>{if(isScene())select('rest');else layout()};
$('size').onchange=layout;
$('run').onclick=()=>{if(!playing && pose==='attention' && age>=4600)age=0;run(!playing)};
$('step').onclick=()=>{run(false);draw(1000/36)};
$('repeat').onclick=()=>{
  toggle('repeat',!active('repeat'));
  if(active('repeat')){select('catch');run(true)}
};
$('dark').onclick=()=>toggle('dark',stage.classList.toggle('dark'));
$('tempo').oninput=()=>{$('bpm').value=$('tempo').value+' BPM'};
$('reduce').onclick=()=>{
  motion.matches=!motion.matches;
  toggle('reduce',motion.matches);
  motion.dispatchEvent(new Event('change'));
  draw(0);
};
toggle('reduce',motion.matches);
select('rest');
function tick(now){
  if(playing && previous && !document.hidden && !(isScene()&&motion.matches))draw(Math.min(80,now-previous)*Number($('speed').value));
  previous=now;
  window.requestAnimationFrame(tick);
}
window.requestAnimationFrame(tick);
