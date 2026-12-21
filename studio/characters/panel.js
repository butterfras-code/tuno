import { animatedUno } from '../../src/official/shared/ui/expectant-uno.ts';
import { percyTail } from '../../src/official/shared/ui/percy-tail.ts';
import { advance, motion } from './clock.js';
import { attention } from './delivery.mjs';
import { play } from './wrestle.mjs';

const $=id=>document.getElementById(id);
const toggle=(id,value)=>$(id).setAttribute('aria-pressed',String(value));
const active=id=>$(id).getAttribute('aria-pressed')==='true';
const uno=animatedUno('compare-',false), percy=animatedUno('review-');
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
  const swing=Math.cos(Math.PI*beat);
  const angle=sides?-76+72*Math.abs(swing):-21+21*Math.cos(2*Math.PI*beat);
  uno.tail.style.transform=`rotate(${power*angle}deg)`;
  uno.tail.style.scale=sides && wag && swing>0?'-1 1':'';
  uno.tail.style.transformOrigin='829px 870px';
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
