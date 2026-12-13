import sitting from '../../assets/character/classic/sit.svg' with {type:'text'};
import { classicDrawing } from './classic.ts';

// Keep the motion clock, gesture group and treat target common to both rigs.
// The Classic muzzle at (160,150) maps to the score reward anchor (649,577).
export function classicPose(head: SVGElement, treat: SVGElement) {
  const { root, part } = classicDrawing(sitting);
  const svg = head.ownerSVGElement!;
  const original = svg.getAttribute('viewBox')!;
  const body = part('dog'), face = part('head');
  const story = document.createElementNS('http://www.w3.org/2000/svg','g');
  const layer = treat.parentElement!;
  story.append(...Array.from(layer.children).filter(child => child !== treat));
  layer.prepend(story, face);
  const siblings = Array.from(head.parentElement!.children).filter(child => child !== head);
  body.prepend(root.querySelector('ellipse')!);
  body.setAttribute('transform','translate(489 427)');
  face.setAttribute('transform','translate(489 427)');
  head.before(body);
  const bone = treat.firstElementChild!;
  const arms = ['left','right'].map(side => ({
    limb: part(side+'-arm').firstElementChild!,
    shade: part(side+'-arm').querySelector('.shade')!,
    paw: part(side+'-paw'),
  }));
  const chest = part('chest').firstElementChild!, jaw = part('jaw').firstElementChild!;
  const neck = part('neck'), tongue = part('tongue'), muzzle = part('muzzle');
  const eyes = part('eyes');
  let active = false;
  function select(classic: boolean) {
    if (active === classic) return;
    active = classic;
    svg.setAttribute('viewBox', classic ? '489 427 320 320' : original);
    for (const node of [...siblings, story]) (node as SVGElement).style.display = classic ? 'none' : '';
    for (const node of [body, face]) node.style.display = classic ? '' : 'none';
    bone.setAttribute('transform','translate(649 577) rotate(16)' + (classic ? ' scale(.62)' : ''));
  }
  function draw(t: number, angle: number, opening: number, smile: number, gaze: number) {
    eyes.setAttribute('transform',`translate(${-2*gaze} ${-1.5*gaze})`);
    const rise = 39*t;
    head.setAttribute('transform',`translate(0 ${-rise}) rotate(${-angle*.5} 649 572)`);
    neck.setAttribute('transform',`translate(0 ${-rise})`);
    chest.setAttribute('d',`M114 ${152-rise} C76 ${202-rise} 96 264 117 278 Q160 288 203 278 C226 259 246 ${202-rise} 206 ${152-rise}Z`);
    // Bow the elbows outward while passing through horizontal. Both wrist
    // pivots follow the forearm endpoints, leaving the haunches planted.
    // Leave the paws down through the first shoulder shift.
    const wrist = Math.max(0,(t-.06)/.94);
    const bend = 4*wrist*(1-wrist);
    for (const { limb, shade, paw } of arms) {
      const x = 130-56*wrist-20*bend, y = 267-144*wrist;
      limb.setAttribute('d',`M113 ${191-rise} Q${105-49*t-5*bend} ${222-9*t} ${x-12} ${y-12*bend} L${x+14} ${y+6+8*bend} Q${142-20*t} ${246-45*t} 145 ${215-rise}`);
      shade.setAttribute('opacity',String(Math.max(0,1-8*t)));
      paw.setAttribute('transform',`translate(${x} ${y}) rotate(${158*wrist})`);
      paw.lastElementChild!.setAttribute('transform',`scale(${Math.max(0,2*t-1)})`);
    }
    jaw.setAttribute('d',`M132 141 Q160 ${178+38*opening+16*smile} 188 141 Q157 134 132 141Z`);
    tongue.setAttribute('transform',`translate(160 150) scale(1 ${smile})`);
    muzzle.setAttribute('transform',`translate(0 ${-5*opening})`);
  }
  return {select, draw};
}
