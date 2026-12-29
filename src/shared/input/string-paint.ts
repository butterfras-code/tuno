import type { Point } from './hand-geometry.ts';
import { fingerAxis } from './string-direction.ts';
import type { stringInput } from './string-input.ts';
import type { stringLayout } from './string-geometry.ts';

type Surface = ReturnType<typeof stringInput>;
type Layout = NonNullable<ReturnType<typeof stringLayout>>;

export function paint(surface: Surface, g: Layout) {
  const { node, stops, strings, actions } = surface;
  node.dataset.docked = g.edge;
  node.toggleAttribute('data-high-grip', g.edge === 'right');
  const axis = fingerAxis(g.stop('1'),g.stop('4'));
  surface.orient(axis);
  node.style.setProperty('--finger-axis',Math.atan2(-axis[0],axis[1])+'rad');
  function position(pad: HTMLElement, [x, y]: Point, size: number) {
    // A fitted pad must never capture a neighbor through the old edge strip.
    if (g.reading) {
      for (const name of ['above','below','start','end']) pad.style.setProperty('--'+name,'-2px');
      if (innerWidth-x-size/2 < 16) pad.style.setProperty('--end', x+size/2-innerWidth-2+'px');
    }
    pad.style.left = x - size / 2 + 'px';
    pad.style.top = y - size / 2 + 'px';
    pad.style.width = pad.style.height = size + 'px';
  }
  stops.querySelectorAll<HTMLButtonElement>('.string-stop').forEach(pad => {
    const finger = Number(pad.dataset.finger), point = g.stop(String(finger));
    position(pad, point, g.fingers.size);
    if (g.reading) return;
    const above = finger === 1 ? g.fingers.pitch : point[1]-g.stop(String(finger-1))[1];
    const below = finger === 4 ? g.fingers.pitch : g.stop(String(finger+1))[1]-point[1];
    const half = g.fingers.size/2;
    pad.style.setProperty('--start', g.rail-point[0]+half-2+'px');
    pad.style.setProperty('--end', point[0]+half-innerWidth-2+'px');
    pad.style.setProperty('--above', half-above/2-2+'px');
    pad.style.setProperty('--below', half-Math.min(g.floor-point[1], below/2)-2+'px');
  });
  strings.querySelectorAll('button').forEach((pad, i) => {
    const center = g.attack(i), half = g.strings.size/2;
    position(pad, center, g.strings.size);
    if (g.reading) return;
    const start = i ? (g.attack(i-1)[0]+center[0])/2 : Math.max(0,center[0]-g.strings.pitch/2);
    const end = i < 3 ? (g.attack(i+1)[0]+center[0])/2 : Math.min(innerWidth,center[0]+g.strings.pitch/2);
    pad.style.setProperty('--start', start-center[0]+half-2+'px');
    pad.style.setProperty('--end', center[0]+half-end-2+'px');
    pad.style.setProperty('--above', g.floor-center[1]+half-2+'px');
    pad.style.setProperty('--below', center[1]+half-innerHeight-2+'px');
  });
  for (const [key, value] of Object.entries(g.actions)) actions.style.setProperty(key, value + 'px');
}
