import { note } from '../../../music/measure.ts';
import { renderRhythmSymbol } from '../../rhythm-walk/shared/notation.ts';

export const clueNames = new Map([
  [1, 'Quarter note'], [2, 'Half note'], [3, 'Dotted half note'], [4, 'Whole note'],
  [6, 'Dotted whole note'], [7, 'Double-dotted whole note'], [8, 'Breve'],
]);

// Crop shared score glyphs to a square tile. The breve uses the whole head
// between vertical bars.
export function clueSymbol(value: number) {
  const type = value === 1 ? 'quarter' : value <= 3 ? 'half' : 'whole';
  const dots = value === 7 ? 2 : value === 3 || value === 6 ? 1 : 0;
  const svg = renderRhythmSymbol(note(type, { dots }));
  svg.setAttribute('class', 'sweeper-note');
  svg.setAttribute('viewBox', type === 'whole'
    ? (value === 7 ? '8 71 62 54' : dots ? '5 75 54 48' : '2 76 48 48')
    : (dots ? '0 38 65 74' : '-7 38 68 74'));
  if (value === 8) {
    const bars = document.createElementNS(svg.namespaceURI, 'path');
    bars.setAttribute('d', 'M8 86v28 M44 86v28');
    bars.setAttribute('stroke', 'currentColor');
    bars.setAttribute('stroke-width', '3');
    svg.append(bars);
  }
  return svg;
}
