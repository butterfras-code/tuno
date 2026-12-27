import { percyPose } from './percy-pose.ts';
import { group } from '../../../shared/ui/dog-artwork.ts';
import { daisyMarkings, drawing, welcome, type Friend } from './buddies.ts';
import Percy from '../../assets/character/percy-expectant.svg' with {type:'text'};
import percyRest from '../../assets/yard-pack/percy-rest.svg';
import trooperRest from '../../assets/yard-pack/trooper-rest.svg';
import daisyRest from '../../assets/yard-pack/daisy-rest.svg' with {type:'text'};

import { ollie } from './ollie/index.js';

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

function trackingEye(eye: SVGGElement) {
  const pupil = group('buddy-gaze');
  // Keep the iris, pupil and catchlight together inside the stationary lid.
  const center = eye.querySelector('path[fill="#181318"]')!;
  const iris = center.previousElementSibling!, shine = center.nextElementSibling!;
  // Only the animated copy needs a clip. The eye ID is unique to this buddy.
  const sclera = iris.previousElementSibling!;
  const lid = document.createElementNS('http://www.w3.org/2000/svg', 'clipPath');
  lid.id = eye.id + '-opening';
  lid.append(sclera.cloneNode());
  const aperture = group('buddy-eye-opening');
  aperture.setAttribute('clip-path', `url(#${lid.id})`);
  iris.before(lid, aperture);
  aperture.append(pupil);
  pupil.append(iris,center,shine);
  const direction = eye.transform.baseVal.consolidate()!.matrix.a < 0 ? 1 : -1;
  // Inset the reflection so the upper lid clears it even at the top of the catch.
  shine.setAttribute('transform', `translate(${-direction*1.4} 1.6)`);
  return (attention: number, gaze: number, opening: number) => {
    eye.style.translate = '0 '+(-attention)+'px';
    pupil.setAttribute('transform',`translate(${direction*gaze*(2.5-1.8*opening)} ${gaze*(3*opening-1.4)})`);
  };
}

// Only the lower jaw opens. The upper lip rises slightly ahead of contact.
function catchJaw(id:Exclude<Friend,"Ollie">, part:ReturnType<typeof drawing>['part']) {
  const muzzle = part('muzzle');
  const quiet = muzzle.querySelector<SVGGElement>('.pack-quiet-jaw')!;
  const hinged = id==='Daisy';
  const lower = hinged ? part('bark') : quiet;
  const upper = group('buddy-upper');
  upper.append(...Array.from(muzzle.children).filter(n=>n!==quiet && n!==part('bark')));
  muzzle.append(upper);
  lower.classList.add('buddy-jaw');
  return (opening:number, smile:number) => {
    const open = Math.max(opening,smile*.46);
    upper.setAttribute('transform',`translate(0 ${-4*open})`);
    if (hinged) {
      lower.style.display=open>0?'inline':'none';
      quiet.style.display=open>0?'none':'';
    }
    const stretch = hinged ? open : 1+open*(id==='Percy' ? .08 : .25);
    lower.setAttribute('transform',`translate(0 13) scale(1 ${stretch}) translate(0 -13)`);
  };
}

// Keep the upper leg on the chest. Only the forearm swings about the elbow.
function classicPercyPaw(part:(key:string)=>SVGGElement) {
  // Adapt the private Classic instance, preserving Yard Guard's two-paw pose.
  part('far-foreleg').remove();
  part('raised-paws').removeAttribute('display');
  part('raised-near-foreleg').remove();
  const arm = part('raised-far-foreleg');
  // The shoulder shares the chest outline all the way to the elbow.
  part('chest-and-back').querySelector('path')!.setAttribute('d',
    'M105 109C113 145 62 136 67 181Q69 199 93 206Q99 225 117 241Q148 270 222 249C241 192 198 183 184 106Z');
  arm.setAttribute('transform','translate(85 178)');
  const paw = group('offered-paw');
  paw.append(...arm.children);
  arm.insertAdjacentHTML('beforeend',
    '<path fill="#292832" d="M-7 -19Q-12 9 13 23Q-3 23 -7 13Z"/>');
  arm.append(paw);
  paw.querySelector('path')!.setAttribute('d',
    'M11 27Q6 31 -4 28L-23 18Q-22 39 -40 34Q-53 33 -52 20Q-51 -7 -32 -6Q-14 0 -7 1');
  return (t:number)=>paw.setAttribute('transform',`rotate(${24*t-10} 5 16)`);
}

export function buddyPose(id:Friend, flat:boolean, head:SVGElement, treat:SVGElement, target:DOMPoint, reduced:MediaQueryList) {

  const svg = head.ownerSVGElement!;
  const view = svg.getAttribute('viewBox')!;

  const body = group('buddy-body'), portrait = group('buddy-face');
  const layer = treat.parentElement!;
  const hidden = [...head.parentElement!.children,...layer.children]
    .filter(child=>child!==head && child!==treat && child.localName!=='defs') as SVGElement[];
  const previous = hidden.map(child=>child.style.display);
  hidden.forEach(child=>child.style.display='none');
  const bone = treat.firstElementChild!;
  const grip = bone.getAttribute('transform')!;
  if(id==='Ollie'){
    const cat=ollie(flat);
    svg.setAttribute('viewBox','-30 0 500 500');
    body.append(...cat.root.children);
    head.before(body);
    portrait.append(cat.part('head'));
    treat.before(portrait);
    bone.setAttribute('transform','translate(649 577) rotate(10) scale(.72)');
    const stage=svg.parentElement!;
    const controller=cat.animate(stage,reduced,({x,y})=>{
      // Keep the reward pivot at the current mouth, cancelling that translation
      // only for the illustration inside the existing gesture wrapper.
      head.setAttribute('transform','translate('+(x-target.x)+' '+(y-target.y)+')');
      portrait.setAttribute('transform','translate('+(target.x-x)+' '+(target.y-y)+')');
    });
    return {id,flat,lean:controller.lean,draw:controller.draw,remove(){controller.stop();remove()}};
  }
  // Storybook Trooper and Daisy perform themselves, in ./trooper and ./daisy. Past Percy's own pose everyone here is Classic.
  const {root,part} = flat ? welcome(id,true) : drawing(Percy);
  const face = part('head');
  portrait.append(face);
  const source = flat ? root : root.querySelector('g')!;
  body.append(...root.querySelectorAll('defs'), ...source.children);
  head.before(body);
  treat.before(portrait);
  const gripAngle = flat ? {Percy:6,Trooper:-4,Daisy:12}[id] : 14;
  bone.setAttribute('transform',`translate(649 577) rotate(${gripAngle}) scale(${flat ? .61 : .83})`);
  function remove() {
    body.remove(); portrait.remove();
    hidden.forEach((child,i)=>child.style.display=previous[i]!);
    bone.setAttribute('transform',grip);
    svg.setAttribute('viewBox',view);
  }
  if(!flat && id==='Percy'){
    const percy=percyPose(part,head,treat,body,portrait,target,reduced);
    return {id,flat,lean:undefined,draw:percy.draw,remove(){percy.remove();remove()}};
  }
  const local = new DOMPoint(-4,21).matrixTransform(part('muzzle').transform.baseVal.consolidate()!.matrix)
    .matrixTransform(part('portrait').transform.baseVal.consolidate()!.matrix);
  const lip = local.matrixTransform(face.transform.baseVal.consolidate()!.matrix);
  const [dx,dy] = [target.x-lip.x,target.y-lip.y];
  const origin = 'translate('+dx+' '+dy+')';
  const size = id==='Daisy'?364:340;
  svg.setAttribute('viewBox',[dx+150-size/2,dy+317-size,size,size].join(' '));
  body.setAttribute('transform',origin);
  portrait.setAttribute('transform',origin);
  // A CSS origin on the source group would also shift its authored scale.
  const tail = group('buddy-wag');
  part('tail').before(tail);
  tail.append(part('tail'));
  tail.style.transformOrigin = '210px 247px';
  const ears = [part('ear-far'),part('ear-near')];
  const earJoints = id==='Daisy' ? ears.map((ear,i)=>{
    const joint = group('listening-ear');
    ear.before(joint);
    joint.append(ear);
    joint.style.transformOrigin=i?'41px -32px':'-41px -32px';
    return joint;
  }) : [];
  const eyes = ['near-eye','far-eye'].map(key=>trackingEye(part(key)));
  const offer = id==='Percy' ? classicPercyPaw(part) : undefined;
  const jaw = catchJaw(id,part);
  const joint = new DOMPoint(144,126).matrixTransform(face.transform.baseVal.getItem(0).matrix);
  function draw(t:number,angle:number,opening:number,smilePhase:number,gaze:number) {
    const tilt = id==='Daisy'?-.8:id==='Trooper'?-.65:-.42;
    head.setAttribute('transform',`translate(0 ${-t*(id==='Daisy'?7:3)}) rotate(${tilt*angle} ${joint.x+dx} ${joint.y+dy})`);
    offer?.(t);
    earJoints.forEach((ear,i)=>{
      ear.style.rotate=(i?1:-1)*t*12+'deg';
    });
    for(const eye of eyes) eye(t*(id==='Trooper'?3:1),gaze,opening);
    jaw(opening,smilePhase);
  }
  return {draw,remove,id,flat,lean:undefined};
}
