import { actionButton, el } from '../ui/components.ts';
import { stringStop } from './fingering-code.ts';
import type { HandChart } from './fingering-layout.ts';
import { openBounds, type Bounds } from './hand-geometry.ts';
import { device } from './hand-stage.ts';
import { placementKey } from './string-input.ts';
import { stringSurface } from './string-surface.ts';

const seen = new Set<string>();

/** A silent copy of the calibrated controls, isolated from the round's attack queue. */
export function discoverStop(chart: HandChart, placement: string, home: HTMLElement,
  bounds: () => Bounds | undefined, finish: () => void) {
  const low = placement.endsWith('-');
  const id = 'tunotes:string-gesture:' + chart.instrument;
  if (seen.has(id)) return;
  try { if (localStorage.getItem(id)) return; } catch { /* This visit only. */ }

  const dialog = el('dialog','string-discovery ui-controls');
  const name = (low ? 'low ' : 'high ') + placement[0];
  dialog.setAttribute('aria-label','Try ' + name);
  const area = el('div','string-discovery-area');
  const title = el('strong','','Try ' + name);
  title.setAttribute('role','status');
  const hint = el('span');
  const leave = actionButton('cta','Skip', () => close(true));
  const surface = stringSurface(chart, () => {}, () => {}, () => {});
  const { input } = surface;
  input.actions.remove(); input.strings.remove();
  surface.exercise([placement]);
  const target = input.stops.querySelector<HTMLElement>('.string-stop[data-finger="'+placement[0]+'"]')!;
  const trail = el('i','string-trail');
  trail.setAttribute('aria-hidden','true');
  target.lastElementChild!.before(trail);
  area.append(el('small','','Try it first · No score'),title,hint,leave);
  dialog.append(area,input.node);
  let done = false;
  function refit() {
    const b = bounds();
    const g = surface.dock(b && b.width === innerWidth && b.height === innerHeight ? b : openBounds(device()));
    area.style.inset = '0';
    if (g?.reading) {
      const r = g.reading;
      area.style.inset = r.top+'px '+(innerWidth-r.left-r.width)+'px '+(innerHeight-r.top-r.height)+'px '+r.left+'px';
    } else if (g) {
      area.style.right = g.rightInset+'px';
      area.style.setProperty(g.edge,g.depth+'px');
    }
    if (done) return;
    const direction = surface.direction(placement);
    const key = matchMedia('(pointer: fine)').matches ? ' Or press '+placementKey(placement).toUpperCase()+'.' : '';
    hint.textContent = 'Slide from the center to the marked edge '+direction+' '+placement[0]+'.'+key;
  }
  function success() {
    if (done) return;
    done = true;
    trail.remove();
    title.textContent = 'That’s '+name+'!';
    hint.textContent = 'In the round, hold it and pluck a string.';
    leave.textContent = 'Continue';
  }
  input.observe(() => {
    if (stringStop(input.preview(chart.strings![0]!))?.placement === placement) success();
  });
  // Switch and screen-reader clicks can prepare and release within one event.
  input.stops.querySelector('[data-placement="'+placement+'"]')?.addEventListener('click',success);
  function close(remember: boolean, tell = true) {
    if (remember) {
      seen.add(id);
      try { localStorage.setItem(id,'done'); } catch { /* This visit only. */ }
    }
    window.removeEventListener('resize',refit);
    input.dispose(); dialog.close(); dialog.remove();
    if (tell) finish();
  }
  dialog.onkeydown = e => { e.stopPropagation(); input.keydown(e); };
  dialog.onkeyup = e => { e.stopPropagation(); input.keyup(e); };
  dialog.oncancel = e => { e.preventDefault(); close(true); };
  home.append(dialog);
  input.enable(true); input.update({session:0,prompt:0},false);
  dialog.showModal(); refit();
  window.addEventListener('resize',refit);
  return { close(_keep: boolean, tell = true) { close(false,tell); }, refit };
}
