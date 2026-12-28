import { defaultCountingPreferences } from '../../../music/counting/preferences.ts';
import type { CountingPreferences } from '../../../music/counting/preferences.ts';
import type { RhythmScore } from '../../../music/score.ts';
import { button, el, select } from '../../../shared/ui/components.ts';
import { countGrid, slotX } from '../../count-writing/grid.ts';
import { renderCountingPreview } from '../shared/counting-preview.ts';
import { nextOption, parts, spotsIn } from './counting-parts.ts';
import type { Part, Spot } from './counting-parts.ts';
import type { Mark } from './example.ts';

const ns = 'http://www.w3.org/2000/svg';
const shape = (tag: string, attributes: Record<string, string | number>) => {
  const node = document.createElementNS(ns, tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  return node;
};
// The shared preview draws counts at y 171 in a 220 unit bar, and a triplet's 3 at its very top. Only the empty bottom edge is cropped.
const height = 215;

/** The answered example, and one row that changes how it is counted. Tapping a count does the same as the row. */
export function countingTuner(changed: (value: CountingPreferences) => void, drawn: (strip: Element) => void) {
  let counting = defaultCountingPreferences, source: RhythmScore | undefined, part: Part = 'style';
  let marks: readonly Mark[] = [], fading: number | undefined;
  const example = el('div', 'dig-example'); example.tabIndex = -1;
  const ask = el('p', 'dig-ask', 'Not how you count? Tap what doesn’t look right.');
  const pick = select([], value => { part = value as Part; render(); });
  pick.classList.add('dig-part'); pick.setAttribute('aria-label', 'Part of the counting to change');
  const options = el('div', 'dig-options'); options.setAttribute('role', 'group'); options.setAttribute('aria-label', 'Choices');
  const row = el('div', 'dig-counting'); row.append(pick, options);

  function change(value: CountingPreferences) { counting = value; render(); changed(counting); }
  function target(svg: SVGElement, spot: Spot, x: (position: number) => number, fine: boolean, order: number) {
    const reach = fine ? 17 : 23, gap = spot.to !== undefined;
    const box = gap ? { x: x(spot.from) + reach, width: x(spot.to!) - x(spot.from) - 2 * reach } : { x: x(spot.from) - reach, width: 2 * reach };
    // A rest is tapped on its own symbol too, because its count may be blank.
    const y = spot.part === 'rest' ? 44 : gap || spot.shows ? 124 : 142;
    if (spot.off) svg.append(gap ? shape('line', { x1: box.x + 3, x2: box.x + box.width - 3, y1: 171, y2: 171, class: 'dig-ghost' })
      : shape('rect', { x: x(spot.from) - 12, y: 159, width: 24, height: 24, rx: 6, class: 'dig-ghost' }));
    const zone = shape('rect', { ...box, y, height: height - 5 - y, rx: 9, class: 'dig-zone', tabindex: 0, role: 'button', 'data-part': spot.part, 'data-order': order });
    const now = parts[spot.part].options.find(o => o.is(counting));
    zone.setAttribute('aria-label', `Measure ${spot.measure + 1}, ${parts[spot.part].title.toLowerCase()}: ${now ? now.name ?? now.label : 'mixed'}. Change`);
    zone.classList.toggle('is-lit', spot.part === part || spot.shows === part);
    const go = () => {
      part = spot.part; change(nextOption(part, counting));
      const spots = [...example.querySelectorAll<SVGElement>(`.dig-zone[data-part="${part}"]`)];
      (spots.find(s => s.dataset.order === String(order)) ?? spots[0])?.focus({ preventScroll: true });
    };
    zone.addEventListener('click', go);
    zone.addEventListener('keydown', event => {
      const { key } = event as KeyboardEvent;
      if (key === 'Enter' || key === ' ') { event.preventDefault(); event.stopPropagation(); go(); }
    });
    svg.append(zone);
  }
  function render() {
    if (!source) return;
    const { strip } = renderCountingPreview(source, counting), { spots, available } = spotsIn(source, counting);
    if (!available.has(part)) part = 'style';
    // Its label still reads the counts out. The places to tap are inside it.
    strip.setAttribute('role', 'group');
    [...strip.children].forEach((child, measure) => {
      const svg = child as SVGElement, bar = source!.measures[measure]!, grid = countGrid(bar), width = grid.fine ? 660 : 520;
      const x = (position: number) => slotX(position * grid.step[1] / grid.step[0], grid.slots.length, grid.fine) * width / 100;
      svg.setAttribute('viewBox', `0 0 ${width} ${height}`); svg.style.aspectRatio = `${width} / ${height}`;
      svg.removeAttribute('aria-hidden');
      spots.forEach((spot, order) => { if (spot.measure === measure) target(svg, spot, x, grid.fine, order); });
      for (const mark of marks.filter(m => m.measure === measure)) {
        const reach = grid.fine ? 17 : 21, [from, to] = mark.meter ? [6, 58] : [x(mark.from) - reach, x(mark.to) + reach + 4];
        svg.prepend(shape('rect', { x: from, y: 4, width: to - from, height: 140, rx: 14, class: 'dig-fresh' }));
      }
    });
    const { scrollLeft } = example;
    example.replaceChildren(strip); example.scrollLeft = scrollLeft; drawn(strip);
    pick.replaceChildren(...(Object.keys(parts) as Part[]).filter(p => available.has(p)).map(p => new Option(parts[p].title, p)));
    pick.value = part;
    options.replaceChildren(...parts[part].options.map((option, index) => {
      const node = button(option.label, () => { change({ ...counting, ...option.set }); (options.children[index] as HTMLElement).focus({ preventScroll: true }); });
      node.setAttribute('aria-pressed', String(option.is(counting)));
      if (option.name) node.setAttribute('aria-label', option.name);
      return node;
    }));
  }
  return {
    example, ask, row,
    /** Draw this rhythm. What was just added is lit for three seconds, here and in every copy. */
    show(next: RhythmScore, fresh: readonly Mark[], copies: readonly HTMLElement[]) {
      source = next; marks = fresh; render();
      clearTimeout(fading); if (!fresh.length) return;
      for (const box of [example, ...copies]) {
        const lit = box.querySelector('.dig-fresh'); if (!lit) continue;
        const spot = lit.getBoundingClientRect(), view = box.getBoundingClientRect();
        box.scrollTo({ left: box.scrollLeft + spot.left - view.left - 40, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
      }
      fading = window.setTimeout(() => { marks = []; for (const box of [example, ...copies]) box.querySelectorAll('.dig-fresh').forEach(node => node.remove()); }, 3000);
    },
    set(value: CountingPreferences) { counting = value; part = 'style'; render(); },
  };
}
