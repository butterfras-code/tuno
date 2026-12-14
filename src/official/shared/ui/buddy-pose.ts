import { group } from '../../../shared/ui/dog-artwork.ts';
import { drawing, welcome, type Friend } from './buddies.ts';
import Percy from '../../assets/character/percy-expectant.svg' with {type:'text'};
import Trooper from '../../assets/character/trooper-expectant.svg' with {type:'text'};
import Daisy from '../../assets/character/daisy-expectant.svg' with {type:'text'};
import percyRest from '../../assets/yard-pack/percy-rest.svg';
import trooperRest from '../../assets/yard-pack/trooper-rest.svg';
import daisyRest from '../../assets/yard-pack/daisy-rest.svg';

export const resting = {Percy:percyRest, Trooper:trooperRest, Daisy:daisyRest};
const waiting = {Percy,Trooper,Daisy};
// Points on each lip in local head coordinates. Preserve the common reward
// destination even when tuNotes has wrapped the face in its gesture group.
const lips = {Percy:[-70,23], Trooper:[-60,32], Daisy:[-62,24]} as const;

export function buddyPose(id:Friend, flat:boolean, head:SVGElement, treat:SVGElement) {
  const {root,part,parts} = flat ? welcome(id,true) : drawing(waiting[id]);
  const svg = head.ownerSVGElement!;
  const view = svg.getAttribute('viewBox')!;
  const face = part('head');
  const [x,y] = flat ? [id==='Daisy'?99:92,120] : lips[id];
  const lip = new DOMPoint(x,y).matrixTransform(face.transform.baseVal.consolidate()!.matrix);
  const [dx,dy] = [649-lip.x,577-lip.y];
  const origin = 'translate('+dx+' '+dy+')';
  const size = flat ? (id==='Daisy'?364:340) : (id==='Daisy'?512:480);
  svg.setAttribute('viewBox',[dx+(flat?150:140)-size/2,dy+(flat?317:416)-size,size,size].join(' '));
  const body = group('buddy-body'), portrait = group('buddy-face');
  const layer = treat.parentElement!;
  const hidden = [...head.parentElement!.children,...layer.children]
    .filter(child=>child!==head && child!==treat && child.localName!=='defs') as SVGElement[];
  const previous = hidden.map(child=>child.style.display);
  hidden.forEach(child=>child.style.display='none');
  body.setAttribute('transform',origin);
  portrait.setAttribute('transform',origin);
  portrait.append(face);
  const source = flat ? root : root.querySelector('g')!;
  body.append(...root.querySelectorAll('defs'), ...source.children);
  head.before(body);
  treat.before(portrait);
  const bone = treat.firstElementChild!;
  const grip = bone.getAttribute('transform')!;
  bone.setAttribute('transform','translate(649 577) rotate(14) scale('+(flat?.61:.83)+')');
  // A CSS origin on the source group would also shift its authored scale.
  const tail = group('buddy-wag');
  part('tail').before(tail);
  tail.append(part('tail'));
  tail.style.transformOrigin = flat?'210px 247px':id==='Daisy'?'180px 343px':'195px 340px';
  const ears = flat ? [part('ear-far'),part('ear-near')] : [part('ear-left'),part('ear-right')];
  const earJoints = id==='Daisy' ? ears.map((ear,i)=>{
    const joint = group('listening-ear');
    ear.before(joint);
    joint.append(ear);
    joint.style.transformOrigin=flat?(i?'41px -32px':'-41px -32px'):(i?'42px -21px':'-34px -28px');
    return joint;
  }) : [];
  const eyes = flat ? [part('near-eye'),part('far-eye')] : [part('eyes')];
  const paw = group('offered-paw');
  if(id==='Percy') {
    if(flat) {
      part('far-foreleg').remove();
      part('raised-paws').removeAttribute('display');
      part('raised-near-foreleg').remove();
      part('raised-paws').before(paw);
      paw.append(part('raised-paws'));
    } else {
      part('leg-left').before(paw);
      paw.append(part('leg-left'),part('paw-left'));
    }
  }
  const jaw = parts.get('mouth');
  const smile = face.querySelector<SVGElement>('.pack-quiet-jaw');
  const joint = new DOMPoint(flat?144:10,flat?126:47).matrixTransform(face.transform.baseVal.getItem(0).matrix);
  function draw(t:number,angle:number,opening:number,smilePhase:number,gaze:number) {
    const tilt = id==='Daisy'?-.8:id==='Trooper'?-.65:-.42;
    head.setAttribute('transform',`translate(0 ${-t*(id==='Daisy'?7:3)}) rotate(${tilt*angle} ${joint.x+dx} ${joint.y+dy})`);
    if(id==='Percy') paw.setAttribute('transform',flat?`rotate(${12*t} 110 177)`:`rotate(${14*t} 85 205)`);
    earJoints.forEach((ear,i)=>{
      ear.style.rotate=(i?1:-1)*t*12+'deg';
    });
    for(const eye of eyes) eye.style.translate=(-2*gaze)+'px '+(-t*(id==='Trooper'?3:1)-1.6*gaze)+'px';
    const open = Math.max(opening,smilePhase*.62);
    if(jaw) jaw.setAttribute('transform',`rotate(${-12*open} -6 27)`);
    if(smile) {
      smile.style.display=open>.15?'none':'';
      part('bark').style.display=open>.15?'inline':'none';
    }
  }
  function remove() {
    body.remove(); portrait.remove();
    hidden.forEach((child,i)=>child.style.display=previous[i]!);
    bone.setAttribute('transform',grip);
    svg.setAttribute('viewBox',view);
  }
  return {draw,remove,id,flat};
}
