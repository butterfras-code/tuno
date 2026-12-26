import { button } from '../ui/components.ts';
import { acceptHand, automatic, readFit, place, type Bounds, type Fit, type Placement } from './hand-geometry.ts';
import { editHand } from './hand-editor.ts';
import type { HandChart } from './fingering-layout.ts';
import type { fingeringInput } from './fingering-input.ts';

type Surface = ReturnType<typeof fingeringInput>;
export function device() {
  return { width: innerWidth, height: innerHeight, touch: matchMedia('(any-pointer: coarse)').matches };
}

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

// Games still own their panel. Reconcile a personal fit inside its actual rectangle.
export function fitInPanel(node: HTMLElement, chart: HandChart, fit: Fit, rect: DOMRect) {
  const bounds = { width: rect.width, height: rect.height, reading:{width:0,height:0},
    safe: {bottom:0,left:0,right:0}, top:0, touch:true };
  const g = place(chart,bounds,fit);
  node.toggleAttribute('data-personal',!!g);
  if (g) paint(node,g,0,0,rect.width/node.offsetWidth);
}

export function handDock(beforeEdit: () => () => void) {
  let current: { chart: HandChart; surface: Surface; bounds: Bounds; fit: Fit; depth: number; invalidate(): void } | undefined;
  let close: (() => void) | undefined;
  const control = button('Fit to my hand', () => {
    if (!current || close || current.surface.contact) return;
    const {chart,bounds,fit,invalidate} = current;
    const resume = beforeEdit();
    close = editHand(chart,bounds,fit,() => { close = undefined; invalidate(); resume(); });
  });
  control.classList.add('hand-fit');
  control.hidden = true;
  function clear() {
    control.hidden = true;
    current?.surface.node.removeAttribute('data-docked');
    current = undefined;
    close?.();
  }
  function layout(chart: HandChart, surface: Surface, bounds: Bounds, invalidate: () => void) {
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
    control.hidden = false;
    control.title = g.changes.join(' ');
    current = {chart,surface,bounds,fit,depth:g.depth,invalidate};
    return {edge:fit.edge,depth:g.depth};
  }
  return {control,layout,clear, get active() { return !!current; }};
}
