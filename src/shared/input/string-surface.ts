import { button, el } from '../ui/components.ts';
import { markHandControl } from './hand-icon.ts';
import { direction, fingerAxis } from './string-direction.ts';
import { paint } from './string-paint.ts';
import type { Bounds } from './hand-geometry.ts';
import type { HandChart } from './fingering-layout.ts';
import { readGrip, stringLayout } from './string-geometry.ts';
import { placementKey, stringInput } from './string-input.ts';

export { fitStrings } from './string-editor.ts';
type Layout = NonNullable<ReturnType<typeof stringLayout>>;

/** One playing surface for Practice, games and the unscored lesson. */
export function stringSurface(chart: HandChart, submit: Parameters<typeof stringInput>[1], fit: () => void, released: () => void) {
  const input = stringInput(chart, submit, released);
  const move = button('Fit my hand', fit);
  move.className = 'ui-control control--icon move-hand';
  markHandControl(move);
  move.addEventListener('pointerdown', input.reset);
  const tip = el('p','string-tip');
  input.actions.prepend(tip);
  input.actions.append(move);
  let bounds: Bounds | undefined, layout: Layout | undefined;
  let placements: readonly string[] = chart.placements ?? [];
  let previous = '';
  const where = (placement: string) => direction(layout ? fingerAxis(layout.stop('1'),layout.stop('4')) : [0,1],placement);
  function hints() {
    const key = placements.join(',') + where('1-');
    if (key === previous) return;
    previous = key;
    const labels: string[] = [];
    for (const [suffix,name] of [['-','Low'],['+','High']] as const) {
      if (placements.some(p => p.endsWith(suffix))) labels.push(name + ' ' + where(suffix).replace(' of',''));
    }
    tip.textContent = labels.join(' · ');
    tip.title = 'Tap or slide toward the marked edge.';
    tip.setAttribute('aria-label',labels.length ? 'Tap or slide toward the marked edge. '+tip.textContent : '');
    tip.hidden = !labels.length;
    input.stops.querySelectorAll<HTMLButtonElement>('.string-stop').forEach(b => {
      const finger = b.dataset.finger!;
      b.toggleAttribute('data-low',placements.includes(finger+'-'));
      b.toggleAttribute('data-high',placements.includes(finger+'+'));
      const variants = chart.placements!.filter(p => p.startsWith(finger) && p !== finger);
      b.setAttribute('aria-description',variants.map(p => (p.endsWith('-') ? 'Low' : 'High') +
        ' ' + where(p) + ' ' + finger + ' (' + placementKey(p).toUpperCase() + ')').join('. '));
    });
  }
  hints();
  return {
    direction: where,
    exercise(values: readonly string[]) { placements = values; hints(); },
    input, move, get bounds() { return bounds; },
    dock(b?: Bounds) {
      if (b && input.contact && layout) return layout;
      bounds = b;
      layout = b && stringLayout(b, readGrip(chart, b));
      hints();
      if (layout) paint(input, layout);
      else {
        input.node.removeAttribute('data-docked');
        input.node.removeAttribute('data-high-grip');
      }
      return layout;
    },
  };
}
