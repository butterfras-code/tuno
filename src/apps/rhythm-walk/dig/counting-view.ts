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

/** The answered example and its in-place counting choices. */
export function countingTuner(changed: (value: CountingPreferences) => void, drawn: (strip: Element) => void) {
  let counting = defaultCountingPreferences, source: RhythmScore | undefined;
  let marks: readonly Mark[] = [], fading: number | undefined;
  const example = el('div', 'dig-example'); example.tabIndex = -1;
  const ask = el('p', 'dig-ask', 'Not how you count? Tap what doesn’t look right.');
  const settings = button('', () => open(settings, 'style'));
  settings.className = 'dig-settings';
  settings.setAttribute('aria-haspopup', 'dialog');
  settings.title = 'Counting options';
  settings.setAttribute('aria-label', settings.title);
  settings.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 7h3m6 0h9M3 17h9m6 0h3"/><circle cx="9" cy="7" r="3"/><circle cx="15" cy="17" r="3"/></svg>';
  const panel = el('div', 'dig-counting');
  panel.hidden = true;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Counting options');
  const pick = select([], () => choices(pick.value as Part));
  pick.classList.add('dig-part'); pick.setAttribute('aria-label', 'Part of the counting to change');
  const dismiss = button('×', () => close(true));
  dismiss.setAttribute('aria-label', 'Close counting options');
  const options = el('div', 'dig-options');
  panel.append(pick, dismiss, options);
  let anchor: SVGElement | HTMLButtonElement | undefined;
  function outside(event: Event) {
    if (event.target !== anchor && !panel.contains(event.target as Node)) close(false);
  }
  function close(restore: boolean) {
    document.removeEventListener('pointerdown', outside, true);
    document.removeEventListener('focusin', outside);
    panel.hidden = true;
    anchor?.classList.remove('is-lit');
    if (restore) anchor?.focus({ preventScroll: true });
    anchor = undefined;
  }
  panel.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.stopPropagation(); event.preventDefault(); close(true); }
  });
  function open(trigger: SVGElement | HTMLButtonElement, part: Part) {
    anchor = trigger;
    panel.classList.toggle('is-compact', trigger.classList.contains('dig-symbol') || part === 'line');
    trigger.classList.add('is-lit');
    choices(part);
    panel.hidden = false;
    const box = example.getBoundingClientRect(), at = trigger.getBoundingClientRect();
    panel.style.setProperty('--anchor', at.left + at.width / 2 - box.left + 'px');
    if (box.top < 0) example.scrollIntoView({ block: 'start' });
    // Keep the target focused for another Space or Enter. Tab reaches the selector.
    (trigger === settings ? pick : trigger).focus({ preventScroll: true });
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside);
  }
  function choices(part: Part) {
    pick.value = part;
    options.replaceChildren(...parts[part].options.map(option => {
      const node = button(option.label, () => {
        const key = anchor?.dataset.spot;
        counting = { ...counting, ...option.set };
        render(); changed(counting);
        // Drawing the counts replaces the SVG, including the original trigger.
        const target = key && example.querySelector<SVGElement>(`[data-spot="${key}"]`);
        (target || settings).focus({ preventScroll: true });
      });
      node.setAttribute('aria-pressed', String(option.is(counting)));
      if (option.name) node.setAttribute('aria-label', option.name);
      return node;
    }));
  }
  function target(svg: SVGElement, spot: Spot, x: (position: number) => number, fine: boolean, symbol: boolean) {
    const reach = fine ? 17 : 23, gap = spot.to !== undefined;
    const box = gap ? { x: x(spot.from) + reach, width: x(spot.to!) - x(spot.from) - 2 * reach } : { x: x(spot.from) - reach, width: 2 * reach };
    const y = symbol ? 38 : gap || spot.shows ? 124 : 142;
    const spotKey = [symbol ? 'symbol' : 'count', spot.measure, spot.from, spot.part].join('-');
    if (spot.off) svg.append(gap ? shape('line', { x1: box.x + 3, x2: box.x + box.width - 3, y1: 171, y2: 171, class: 'dig-ghost' })
      : shape('rect', { x: x(spot.from) - 12, y: 159, width: 24, height: 24, rx: 6, class: 'dig-ghost' }));
    const zone = shape('rect', { ...box, y, height: (symbol ? 124 : height - 5) - y, rx: 9, class: symbol ? 'dig-zone dig-symbol' : 'dig-zone', tabindex: 0, role: 'button', 'data-part': spot.part, 'data-spot': spotKey });
    const now = parts[spot.part].options.find(o => o.is(counting));
    zone.setAttribute('aria-label', `Measure ${spot.measure + 1}, ${symbol ? 'notation' : 'count'}, ${parts[spot.part].title.toLowerCase()}: ${now ? now.name ?? now.label : 'mixed'}. Cycle choices`);
    zone.setAttribute('aria-haspopup', 'dialog');
    const go = () => {
      counting = nextOption(spot.part, counting);
      render(); changed(counting);
      const again = example.querySelector<SVGElement>(`[data-spot="${spotKey}"]`);
      open(again ?? settings, spot.part);
    };
    zone.addEventListener('click', go);
    zone.addEventListener('keydown', event => {
      const { key, shiftKey } = event as KeyboardEvent;
      if (zone === anchor && key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(true); }
      if (zone === anchor && key === 'Tab' && !shiftKey) { event.preventDefault(); pick.focus({ preventScroll: true }); }
      if (key === 'Enter' || key === ' ') { event.preventDefault(); event.stopPropagation(); go(); }
    });
    svg.append(zone);
  }
  function render() {
    if (!source) return;
    const { strip } = renderCountingPreview(source, counting), { spots, symbols, available } = spotsIn(source, counting);
    close(false);
    // Its label still reads the counts out. The places to tap are inside it.
    strip.setAttribute('role', 'group');
    [...strip.children].forEach((child, measure) => {
      const svg = child as SVGElement, bar = source!.measures[measure]!, grid = countGrid(bar), width = grid.fine ? 660 : 520;
      const x = (position: number) => slotX(position * grid.step[1] / grid.step[0], grid.slots.length, grid.fine) * width / 100;
      svg.setAttribute('viewBox', `0 0 ${width} ${height}`); svg.style.aspectRatio = `${width} / ${height}`;
      svg.removeAttribute('aria-hidden');
      for (const spot of spots) if (spot.measure === measure) target(svg, spot, x, grid.fine, false);
      for (const spot of symbols) if (spot.measure === measure) target(svg, spot, x, grid.fine, true);
      for (const mark of marks.filter(m => m.measure === measure)) {
        const reach = grid.fine ? 17 : 21, [from, to] = mark.meter ? [6, 58] : [x(mark.from) - reach, x(mark.to) + reach + 4];
        svg.prepend(shape('rect', { x: from, y: 4, width: to - from, height: 140, rx: 14, class: 'dig-fresh' }));
      }
    });
    const { scrollLeft } = example;
    example.replaceChildren(settings, strip); example.scrollLeft = scrollLeft; drawn(strip);
    pick.replaceChildren(...(Object.keys(parts) as Part[]).filter(p => available.has(p)).map(p => new Option(parts[p].title, p)));
  }
  return {
    example, ask, panel,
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
    set(value: CountingPreferences) { counting = value; render(); },
  };
}
