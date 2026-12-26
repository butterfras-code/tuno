import { acceptHand, automatic, readFit, place, placeWithin, type Bounds, type Fit, type Placement } from './hand-geometry.ts';
import { device } from './hand-stage.ts';
import type { HandChart } from './fingering-layout.ts';
import type { fingeringInput } from './fingering-input.ts';

type Surface = ReturnType<typeof fingeringInput>;

/** Set individual centers once, in CSS pixels, independent of legacy panel scaling. */
function paint(node: HTMLElement, g: Placement, left: number, top: number, scale = 1) {
  node.style.setProperty('--fit-size',g.size/scale+'px');
  node.style.setProperty('--fit-glyph',String(Math.min(1,(g.size-4)/60)/scale));
  node.querySelectorAll<HTMLElement>('.fingering-valve').forEach((pad,i) => {
    const [x,y] = g.points[i]!;
    pad.style.setProperty('--fit-x',(x-left)/scale+'px');
    pad.style.setProperty('--fit-y',(y-top)/scale+'px');
  });
}

/** Games and Challenge keep a strip of their own. False when this hand has no usable place there. */
export function fitInPanel(node: HTMLElement, chart: HandChart, fit: Fit, rect: DOMRect) {
  const spot = placeWithin(chart,device(),fit,rect);
  node.toggleAttribute('data-personal',!!spot);
  // offsetWidth is a whole number, so a scale this close to 1 is only rounding.
  const scale = rect.width/node.offsetWidth;
  if (spot) paint(node,spot,0,0,Math.abs(scale-1) < .01 ? 1 : scale);
  return !!spot;
}

export function handDock() {
  let current: { surface: Surface; bounds: Bounds; fit: Fit; depth: number } | undefined;
  function clear() {
    current?.surface.node.removeAttribute('data-docked');
    current = undefined;
  }
  function layout(chart: HandChart, surface: Surface, bounds: Bounds) {
    if (current?.surface === surface && surface.contact) return {edge:current.fit.edge,depth:current.depth};
    acceptHand(chart,bounds);
    const auto = automatic(chart,bounds);
    let fit = readFit(chart,bounds) ?? auto;
    let g = place(chart,bounds,fit);
    if (!g) { fit = auto; g = place(chart,bounds,fit); }
    if (!g) {
      fit = {...auto,edge:auto.edge === 'bottom' ? 'right' : 'bottom'};
      g = place(chart,bounds,fit);
    }
    if (!g) { clear(); return; }
    const {node} = surface;
    const xs = g.points.map(p => p[0]), ys = g.points.map(p => p[1]);
    const left = Math.min(...xs)-g.size/2, top = Math.min(...ys)-g.size/2;
    node.dataset.docked = fit.edge;
    node.toggleAttribute('data-high-grip',fit.edge !== 'bottom' && top < bounds.top+6 && !!fit.fullEdge);
    for (const [name,value] of Object.entries({left,top,width:Math.max(...xs)-left+g.size/2,height:Math.max(...ys)-top+g.size/2})) {
      node.style.setProperty('--dock-'+name,value+'px');
    }
    paint(node,g,left,top);
    current = {surface,bounds,fit,depth:g.depth};
    return {edge:fit.edge,depth:g.depth};
  }
  return {layout,clear, get active() { return !!current; }, get bounds() { return current?.bounds; }, get fit() { return current?.fit; }};
}
