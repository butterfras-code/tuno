import type { RhythmScore } from '../../../music/score.ts';
import { modelAnswer } from './counting-example.ts';
import { divide } from '../../../music/fraction.ts';
import { buildCountingPlan } from '../../../music/counting/plan.ts';
import type { CountingPreferences } from '../../../music/counting/preferences.ts';
import { countGrid, slotX } from '../../count-writing/grid.ts';
import { displayCount } from '../../count-writing/input.ts';
import { el } from '../../../shared/ui/components.ts';
import { renderMeasure, responsiveNotation } from './notation.ts';

const ns = 'http://www.w3.org/2000/svg';
function svgNode(tag: string, attributes: Record<string, string | number>, text?: string) {
  const result = document.createElementNS(ns, tag);
  for (const [key, value] of Object.entries(attributes)) result.setAttribute(key, String(value));
  if (text) result.textContent = text;
  return result;
}

/** A static, fully answered count row sharing the editor's event anchors. */
export function renderCountingPreview(source: RhythmScore, preferences: CountingPreferences) {
  const plan = buildCountingPlan(source, preferences);
  const answer = modelAnswer(plan);
  const strip = el('div', 'counting-preview-strip');
  strip.setAttribute('role', 'img');
  const descriptions: string[] = [];
  source.measures.forEach((measure, index) => {
    const grid = countGrid(measure);
    const width = grid.fine ? 660 : 520;
    const x = (position: readonly [number, number]) => {
      const slot = divide(position, grid.step);
      return slotX(slot[0] / slot[1], grid.slots.length, grid.fine) * width / 100;
    };
    const svg = renderMeasure(measure, 'Counting preview', { first: index === 0, last: index === source.measures.length - 1 });
    responsiveNotation(svg)(width, 1);
    svg.style.removeProperty('height');
    svg.setAttribute('viewBox', `0 0 ${width} 220`);
    svg.setAttribute('class', 'counting-preview-notation');
    svg.setAttribute('aria-hidden', 'true');
    svg.removeAttribute('role'); svg.removeAttribute('aria-label');
    for (const event of grid.events) if (event.written.tieNext) {
      const left = x(event.start), right = x(grid.events[event.index + 1]!.start);
      svg.append(svgNode('path', { d: `M ${left} 111 Q ${(left+right)/2} 137 ${right} 111 Q ${(left+right)/2} 144 ${left} 111`, fill:'currentColor', 'data-tie':'within' }));
    }
    const labels: string[] = [];
    for (const unit of plan.units.filter(u => u.counts[0]?.measure === index)) {
      const group = svgNode('g', { 'data-example-unit':unit.id });
      svg.append(group);
      const first = unit.counts[0]!, last = unit.counts.at(-1)!;
      const { restMarked, durationIndicated } = answer.units[unit.id]!;
      const beside = preferences.linePlacement === 'beside';
      if (durationIndicated && preferences.showDurationLine) {
        const y = preferences.linePlacement === 'above' ? 135 : beside ? 171 : 207;
        group.append(svgNode('line', { x1: x(first.localPosition), x2: x(last.localPosition), y1:y, y2:y, stroke:'currentColor', 'stroke-width':3, 'data-connection':preferences.linePlacement }));
      }
      const tokens: string[] = [];
      unit.counts.forEach((count, ci) => {
        const small = ci > 0 && durationIndicated && preferences.internalAppearance !== 'unchanged';
        const cy = !small ? 171 : preferences.internalAppearance === 'raised' ? 156 : 186;
        const token = displayCount(answer.counts[count.id]!, preferences.offbeat);
        tokens.push(token);
        const cx = x(count.localPosition);
        const size = grid.fine ? 29 : 40;
        group.append(svgNode('rect', { x:cx-size/2, y:cy-size/2, width:size, height:size, rx:7, fill:'var(--music-paper)', stroke:'var(--music-paper-edge)', 'stroke-width':1.6 }));
        const font = (small ? .59 : .73) * size;
        group.append(svgNode('text', { x:cx, y:cy+font*.34, 'font-size':font, 'font-weight':650, 'text-anchor':'middle', fill:'currentColor', 'data-example-count':count.id }, token));
        if (restMarked && preferences.restAppearance === 'slashes') group.append(svgNode('line', { x1:cx-11, x2:cx+11, y1:cy+13, y2:cy-13, stroke:'currentColor', 'stroke-width':2.5 }));
      });
      if (restMarked && preferences.restAppearance === 'parentheses') {
        const gap = grid.fine ? 15 : 23;
        for (const [position, text, offset] of [[first.localPosition, '(', -gap], [last.localPosition, ')', gap]] as const) group.append(svgNode('text', { x:x(position)+offset, y:180, 'font-size':grid.fine ? 23 : 30, 'text-anchor':'middle', fill:'currentColor' }, text));
      }
      labels.push((restMarked ? 'rest ' : '') + tokens.join(durationIndicated ? ' connected to ' : ' '));
    }
    descriptions.push(`Measure ${index+1}: ${labels.join(', ')}`);
    strip.append(svg);
  });
  strip.setAttribute('aria-label', descriptions.join('. '));
  return { strip, plan };
}
