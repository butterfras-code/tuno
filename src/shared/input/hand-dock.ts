import { handActions } from './hand-actions.ts';
import { acceptHand, automatic, readFit, place, type Bounds, type Fit, type Placement } from './hand-geometry.ts';
import type { HandChart } from './fingering-layout.ts';
import type { fingeringInput } from './fingering-input.ts';

type Surface = ReturnType<typeof fingeringInput>;

/** Set individual centers once, in CSS pixels, independent of legacy panel scaling. */
function paint(node: HTMLElement, g: Placement, left: number, top: number) {
  node.style.setProperty('--fit-size',g.size+'px');
  node.style.setProperty('--fit-glyph',String(Math.min(1,(g.size-4)/60)));
  node.querySelectorAll<HTMLElement>('.fingering-valve').forEach((pad,i) => {
    const [x,y] = g.points[i]!;
    pad.style.setProperty('--fit-x',x-left+'px');
    pad.style.setProperty('--fit-y',y-top+'px');
  });
}

export function handDock() {
  let current: { surface: Surface; bounds: Bounds; fit: Fit; depth: number } | undefined;
  function clear() {
    current?.surface.node.removeAttribute('data-docked');
    current = undefined;
  }
  /** `earlier` is a layout from the older panel tools, used until a hand is placed. */
  function layout(chart: HandChart, surface: Surface, bounds: Bounds, earlier?: Fit) {
    if (current?.surface === surface && surface.contact) return {edge:current.fit.edge,depth:current.depth};
    acceptHand(chart,bounds);
    const auto = automatic(chart,bounds);
    let fit = readFit(chart,bounds) ?? earlier ?? auto;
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
    node.dataset.docked = fit.edge; node.dataset.flipped = String(fit.flip);
    node.toggleAttribute('data-high-grip',fit.edge !== 'bottom' && top < bounds.top+6 && !!fit.fullEdge);
    for (const [name,value] of Object.entries({left,top,width:Math.max(...xs)-left+g.size/2,height:Math.max(...ys)-top+g.size/2})) {
      node.style.setProperty('--dock-'+name,value+'px');
    }
    paint(node,g,left,top);
    const actions = handActions(chart,bounds,fit.edge,g);
    node.toggleAttribute('data-actions',!!actions);
    if (actions) {
      g.depth = actions.depth;
      for (const key of ['open','fit'] as const) {
        const [x,y] = actions[key];
        node.parentElement!.style.setProperty('--'+key+'-left',x-24+'px');
        node.parentElement!.style.setProperty('--'+key+'-top',y-24+'px');
      }
    }
    current = {surface,bounds,fit,depth:g.depth};
    return {edge:fit.edge,depth:g.depth};
  }
  return {layout,clear, get active() { return !!current; }, get bounds() { return current?.bounds; }, get fit() { return current?.fit; }};
}
