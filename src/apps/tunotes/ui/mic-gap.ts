import { button, el } from '../../../shared/ui/components.ts';
import type { InputMode } from '../domain/input.ts';
import { writtenToConcert, type Preset } from '../domain/presets.ts';
import { microphoneHears } from '../engine/invitation.ts';

export type MicGap = Readonly<{ text: string; mode: InputMode; action: string }>;

/** What to say when the microphone cannot hear every note, and a way to answer that can. The range itself stays as chosen.
 * `offset` is concert-to-written. With `maybeBells`, the offset is a guess for the highest mallet instrument. */
export function micGap(preset: Preset, offset: number, fingerings: boolean, maybeBells = false): MicGap | undefined {
  const missed = preset.pool.filter(pitch => !microphoneHears({ ...preset, pool: [pitch] }, offset));
  if (!missed.length) return undefined;
  const low = missed.some(pitch => writtenToConcert(pitch, offset) < 60), high = missed.some(pitch => writtenToConcert(pitch, offset) >= 60);
  const where = low && high ? 'too low or too high' : low ? 'too low' : 'too high';
  return {
    text: `${maybeBells ? 'If you play bells, some' : 'Some'} of these notes are ${where} for the mic to hear.`,
    ...(fingerings ? { mode: 'instrument', action: 'Answer with fingerings' } : { mode: 'names', action: 'Answer with note names' }),
  };
}

export function micGapNotice(choose: (mode: InputMode) => void, announce = true) {
  const node = el('div', 'mic-gap'), text = el('p');
  if (announce) text.setAttribute('role', 'status');
  let gap: MicGap | undefined;
  const action = button('', () => { if (gap) choose(gap.mode); });
  node.append(text, action); node.hidden = true;
  return { node, show(next: MicGap | undefined, disabled = false) {
    gap = next;
    node.hidden = !next; action.disabled = disabled;
    // Repeating the same words would read them aloud again.
    if (text.textContent !== (next?.text ?? '')) text.textContent = next?.text ?? '';
    if (next) action.textContent = next.action;
  } };
}
