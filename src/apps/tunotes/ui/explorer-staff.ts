import { printedAccidentals } from '../../../music/accidentals.ts';
import { positionDescription, spokenPitch, type Clef, type SpelledPitch } from '../domain/notation.ts';
import { accidentalGlyph, appendNote, clefGlyph, staffGeometry, staffY } from './staff.ts';

/** Reserve the full ledger range from the first frame so the staff stays still
 * while jumping between strings. Bass is drawn at its written octave. */
export function explorerStaff(clef: Clef, pitch?: SpelledPitch) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'staff explorer-staff');
  svg.setAttribute('data-music', 'staff');
  svg.setAttribute('viewBox', '0 -26 300 246');
  svg.setAttribute('role', 'img');
  const x = 178;
  function line(y: number, ledger = false) {
    const node = document.createElementNS(ns, 'line');
    node.setAttribute('x1', String(ledger ? x - 23 : 16));
    node.setAttribute('x2', String(ledger ? x + 23 : 284));
    node.setAttribute('y1', String(y));
    node.setAttribute('y2', String(y));
    node.setAttribute('stroke', 'currentColor');
    node.setAttribute('stroke-width', ledger ? '2' : '1.5');
    if (ledger) node.setAttribute('class', 'ledger');
    svg.append(node);
  }
  for (let p = 0; p <= 8; p += 2) line(staffY(p));
  svg.append(clefGlyph(clef));
  if (!pitch) {
    svg.setAttribute('aria-label', `Empty staff, ${clef} clef`);
    return svg;
  }
  const { position, noteY, ledgers } = staffGeometry(pitch, clef);
  if (noteY > 190) svg.setAttribute('viewBox', `0 -26 300 ${noteY+56}`);
  svg.setAttribute('aria-label', `Written ${spokenPitch(pitch)}, ${clef} clef, ${positionDescription(position)}`);
  const [sign] = printedAccidentals([pitch], 0, 'prompts');
  if (sign !== undefined) svg.append(accidentalGlyph(sign, x - 38, noteY, 'note-accidental'));
  for (const ledger of ledgers) line(ledger.y, true);
  appendNote(svg, x, noteY, position);
  return svg;
}
