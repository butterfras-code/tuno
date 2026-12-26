import { printedAccidentals, spokenSign } from '../../../music/accidentals.ts';
import { positionDescription, spelling, spokenSpelling, type Clef } from '../domain/notation.ts';
import type { SpelledPitch } from '../domain/notation.ts';
import { accidentalGlyph, appendNote, clefGlyph, staffGeometry, staffY } from './staff.ts';

const ns = 'http://www.w3.org/2000/svg';
function part(tag: string, attributes: Record<string, string | number>, text = '') {
  const node = document.createElementNS(ns, tag) as SVGElement;
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  node.textContent = text;
  return node;
}
/** The whole short sequence stays in view. A note's name appears only once it has been played (P01). */
export function warmUpStaff(pitches: readonly SpelledPitch[], clef: Clef, current: number, missed: boolean) {
  const gap = 78, first = 165, width = first + gap * (pitches.length - 1) + 62;
  const signs = printedAccidentals(pitches, 0, 'prompts');
  const geometry = pitches.map(pitch => staffGeometry(pitch, clef));
  const top = Math.min(30, ...geometry.map(note => note.noteY - 30));
  const names = Math.max(186, ...geometry.map(note => note.noteY + 32)), bottom = names + 10;
  const now = geometry[current], played = Math.min(current, pitches.length);
  const heard = pitches.slice(0, played).map(spokenSpelling).join(', ');
  const svg = part('svg', { viewBox: `0 ${top} ${width} ${bottom - top}`, 'data-music': 'staff', class: 'staff warm-up-staff', role: 'img',
    'aria-label': `${clef} clef. ${now ? `Note ${current + 1} of ${pitches.length}, ${positionDescription(now.position)}${signs[current] === undefined ? '' : `, ${spokenSign(signs[current]!)} before the note`}.` : 'All notes played.'}${heard ? ` Played: ${heard}.` : ''}` });
  if (now) svg.append(part('rect', { class: `warm-up-now${missed ? ' is-missed' : ''}`, x: first + current * gap - 36, y: top + 4, width: 72, height: bottom - top - 8, rx: 14 }));
  for (let line = 0; line <= 8; line += 2) svg.append(part('line', { x1: 24, x2: width - 14, y1: staffY(line), y2: staffY(line), stroke: 'currentColor', 'stroke-width': 1.5 }));
  svg.append(clefGlyph(clef));
  pitches.forEach((pitch, i) => {
    const x = first + i * gap, { noteY, position, ledgers } = geometry[i]!;
    const note = part('g', { class: `warm-up-note is-${i < current ? 'done' : i === current ? 'now' : 'later'}` });
    if (signs[i] !== undefined) note.append(accidentalGlyph(signs[i]!, x - 27, noteY, 'note-accidental'));
    for (const ledger of ledgers) note.append(part('line', { x1: x - 23, x2: x + 23, y1: ledger.y, y2: ledger.y, stroke: 'currentColor', 'stroke-width': 2 }));
    appendNote(note, x, noteY, position);
    if (i < current) note.append(part('text', { x, y: names, class: 'warm-up-name' }, `✓ ${spelling(pitch)}`));
    svg.append(note);
  });
  return svg;
}
