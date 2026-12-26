import { noteName } from '../../music/pitch.ts';
import { el } from '../components.ts';

/** A heard note, with its octave number set lighter than its name. The text itself stays "B♭4". */
export function writeNote(target: HTMLElement, note: number | null) {
  const name = note === null ? '—' : noteName(note);
  if (target.textContent === name) return;
  const octave = name.search(/-?\d+$/);
  target.replaceChildren(...octave < 0 ? [name] : [name.slice(0, octave), el('span', 'note-octave', name.slice(octave))]);
}
