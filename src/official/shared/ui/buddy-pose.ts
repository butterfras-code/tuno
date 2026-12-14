import { group } from '../../../shared/ui/dog-artwork.ts';
import { daisyMarkings, drawing, welcome, type Friend } from './buddies.ts';
import Percy from '../../assets/character/percy-expectant.svg' with {type:'text'};
import Trooper from '../../assets/character/trooper-expectant.svg' with {type:'text'};
import Daisy from '../../assets/character/daisy-expectant.svg' with {type:'text'};
import percyRest from '../../assets/yard-pack/percy-rest.svg';
import trooperRest from '../../assets/yard-pack/trooper-rest.svg';
import daisyRest from '../../assets/yard-pack/daisy-rest.svg' with {type:'text'};

let restingDaisy: string;
export const resting = {
  Percy:percyRest, Trooper:trooperRest,
  get Daisy() {
    if (!restingDaisy) {
      const art = drawing(daisyRest);
      daisyMarkings(art);
      restingDaisy = 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(art.root));
    }
    return restingDaisy;
  }
};
const waiting = {Percy,Trooper,Daisy};
// Storybook contact points in the unrotated head, between upper lip and chin.
// Classic has an additional portrait and muzzle transform, including the tilt.
const lips = {Percy:[-61,28], Trooper:[-53,36], Daisy:[-54,29]} as const;

function trackingEye(eye: SVGGElement, flat: boolean) {
  const pupil = group('buddy-gaze');
  if (flat) {
    // Keep the iris, pupil and catchlight together inside the stationary lid.
    const center = eye.querySelector('path[fill="#181318"]')!;
    const iris = center.previousElementSibling!, shine = center.nextElementSibling!;
    iris.before(pupil);
    pupil.append(iris,center,shine);
  } else {
    const iris = eye.querySelector('[id*="-gaze-eye-"]')!;
    iris.before(pupil);
    pupil.append(iris);
  }
  const direction = eye.transform.baseVal.consolidate()!.matrix.a < 0 ? 1 : -1;
  return (attention: number, gaze: number, opening: number) => {
    eye.style.translate = '0 '+(-attention)+'px';
    pupil.setAttribute('transform',`translate(${direction*gaze*(2.5-1.8*opening)} ${gaze*(3*opening-1.4)})`);
  };
}

// Only the lower jaw opens. The upper lip rises slightly ahead of contact.
function catchJaw(id:Friend, flat:boolean, part:ReturnType<typeof drawing>['part']) {
  const muzzle = part('muzzle');
  if (flat) {
    const quiet = muzzle.querySelector<SVGGElement>('.pack-quiet-jaw')!;
    const lower = id==='Daisy' ? part('bark') : quiet;
    const upper = group('buddy-upper');
    upper.append(...Array.from(muzzle.children).filter(n=>n!==quiet && n!==part('bark')));
    muzzle.append(upper);
    lower.classList.add('buddy-jaw');
    return (opening:number, smile:number) => {
      const open = Math.max(opening,smile*.46);
      upper.setAttribute('transform',`translate(0 ${-4*open})`);
      if (id==='Daisy') {
        lower.style.display=open>0?'inline':'none';
        quiet.style.display=open>0?'none':'';
      }
      const stretch = id==='Daisy' ? open : 1+open*(id==='Percy' ? .08 : .25);
      lower.setAttribute('transform',`translate(0 13) scale(1 ${stretch}) translate(0 -13)`);
    };
  }
  const lower = part('mouth');
  lower.classList.add('buddy-jaw');
  const [x,y] = lips[id];
  const inside = group('buddy-bite');
  const front = id==='Percy' ? -25 : -19;
  inside.innerHTML = `<path fill="#602033" d="M${front} -12Q13 -9 49 1Q27 23 ${front+3} 11Q${front-1} 5 ${front} -12Z"/>
    <path fill="#e78984" d="M-11 10Q3 3 14 9L25 11Q7 16 -11 10Z"/>`;
  muzzle.before(inside);
  return (opening:number, smile:number) => {
    const open = Math.max(opening,smile*.45);
    lower.setAttribute('transform',`rotate(${-15*open} -6 27)`);
    muzzle.setAttribute('transform',`translate(0 ${-4*open})`);
    inside.setAttribute('transform',`translate(${x} ${y}) scale(1 ${open})`);
  };
}

export function buddyPose(id:Friend, flat:boolean, head:SVGElement, treat:SVGElement, target:DOMPoint) {
  const {root,part} = flat ? welcome(id,true) : drawing(waiting[id]);
  const svg = head.ownerSVGElement!;
  const view = svg.getAttribute('viewBox')!;
  const face = part('head');
  const local = flat
    ? new DOMPoint(-4,21).matrixTransform(part('muzzle').transform.baseVal.consolidate()!.matrix)
        .matrixTransform(part('portrait').transform.baseVal.consolidate()!.matrix)
    : new DOMPoint(...lips[id]);
  const lip = local.matrixTransform(face.transform.baseVal.consolidate()!.matrix);
  const [dx,dy] = [target.x-lip.x,target.y-lip.y];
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
  const gripAngle = flat ? {Percy:6,Trooper:-4,Daisy:12}[id] : 14;
  bone.setAttribute('transform',`translate(649 577) rotate(${gripAngle}) scale(${flat ? .61 : .83})`);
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
  const eyes = (flat ? ['near-eye','far-eye'] : ['eye-left','eye-right'])
    .map(key=>trackingEye(part(key),flat));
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
  const jaw = catchJaw(id,flat,part);
  const joint = new DOMPoint(flat?144:10,flat?126:47).matrixTransform(face.transform.baseVal.getItem(0).matrix);
  function draw(t:number,angle:number,opening:number,smilePhase:number,gaze:number) {
    const tilt = id==='Daisy'?-.8:id==='Trooper'?-.65:-.42;
    head.setAttribute('transform',`translate(0 ${-t*(id==='Daisy'?7:3)}) rotate(${tilt*angle} ${joint.x+dx} ${joint.y+dy})`);
    if(id==='Percy') paw.setAttribute('transform',flat?`rotate(${12*t} 110 177)`:`rotate(${14*t} 85 205)`);
    earJoints.forEach((ear,i)=>{
      ear.style.rotate=(i?1:-1)*t*12+'deg';
    });
    for(const eye of eyes) eye(t*(id==='Trooper'?3:1),gaze,opening);
    jaw(opening,smilePhase);
  }
  function remove() {
    body.remove(); portrait.remove();
    hidden.forEach((child,i)=>child.style.display=previous[i]!);
    bone.setAttribute('transform',grip);
    svg.setAttribute('viewBox',view);
  }
  return {draw,remove,id,flat};
}
