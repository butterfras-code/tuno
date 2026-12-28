import { note } from '../../../music/measure.ts';
import { ingredients, sixteenthPatterns } from '../shared/generation.ts';
import { meterPolicy } from '../shared/meter.ts';
import { renderRhythmPattern, renderRhythmSymbol, renderTimeSignature } from '../shared/notation.ts';
import { figureEvents } from './layers.ts';
import type { Find, Rule } from './layers.ts';

function tiedPair() {
  const svg = renderRhythmPattern([note('quarter'), note('quarter')]);
  const tie = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  for (const [key, value] of Object.entries({ d: 'M24 111 Q44 128 64 111 Q44 121 24 111Z', fill: 'currentColor', stroke: 'currentColor' })) tie.setAttribute(key, value);
  svg.append(tie); svg.setAttribute('viewBox', '0 24 96 104');
  return svg;
}
const rules: Record<Rule, () => Element> = {
  ties: tiedPair,
  syncopation: () => renderRhythmPattern([note('eighth'), note('quarter'), note('eighth')]),
  allowUnintuitiveNotation: () => renderRhythmPattern([note('eighth'), note('quarter', { kind: 'rest' }), note('eighth')]),
};
/** The notation for a find, from the same renderer as the exercise. Its button supplies the name. */
export function drawFind(find: Find): Element {
  switch (find.kind) {
    case 'ingredient': return renderRhythmSymbol(ingredients.find(i => i.id === find.id)!.event);
    case 'pattern': return renderRhythmPattern(sixteenthPatterns.find(p => p.id === find.id)!.events);
    case 'rule': return rules[find.id]();
    case 'meter': return renderTimeSignature(meterPolicy(find.id).meter);
    case 'figure': { const events = figureEvents(find.id); return events.length > 1 ? renderRhythmPattern(events) : renderRhythmSymbol(events[0]!); }
  }
}
