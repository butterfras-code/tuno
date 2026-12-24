import { keyAccidental, spelling } from './notation.ts';
import type { Alteration, Letter, SpelledPitch } from './notation.ts';
import type { Preset } from './presets.ts';

/** The accidental for the held arrow. Shift doubles it where the exercise has double sharps or flats. Elsewhere Shift does nothing. */
export function typedAccidental(held: ReadonlySet<string>, shift: boolean, doubles: boolean): Alteration {
  const single = held.has('ArrowUp') ? 1 : held.has('ArrowDown') ? -1 : 0;
  return (shift && doubles ? single * 2 : single) as Alteration;
}
/** Only bare, matching letters can be input-method mistakes. An ordinary natural
 * needs no modifier; a cancellation natural does when shown against a signature.
 */
export function missingAccidentalHint(letter: Letter, pitch: SpelledPitch, preset: Preset, showKeySignature = false): string | undefined {
  if (letter !== pitch.letter) return;
  if (pitch.accidental === 0 && (preset.keyless || !showKeySignature || keyAccidental(letter, preset.key) === 0)) return;
  const arrow = (Math.abs(pitch.accidental) === 2 ? 'Shift + ' : '') + (pitch.accidental < 0 ? '↓' : pitch.accidental > 0 ? '↑' : '→');
  const label = pitch.accidental === 0 ? `${letter}♮` : spelling(pitch);
  return `Use ${arrow} + ${letter} for ${label}`;
}
