import { PressGate } from '../engine/practice.ts';
import { memoryTiming } from '../engine/memory.ts';
import { typedAccidental } from '../domain/keyboard-guidance.ts';
import type { Letter, Spelling } from '../domain/notation.ts';
import type { noteEntry } from './note-entry.ts';

/** Uno Says spelling shortcuts and bounded accidental window, shared by arcade games. */
export function arcadeKeys(entry: ReturnType<typeof noteEntry>, enabled: () => boolean, deadline: () => number,
  score: (answer: Spelling, onset: number) => void, signal: AbortSignal, openedAt: () => number = () => 0) {
  const options = {signal};
  const gate = new PressGate();
  const arrows = new Set<string>();
  // Read from each event, so a release outside the page cannot leave Shift on.
  let shift = false;
  let pendingLetter: {letter: Letter; onset: number; timer: number} | undefined;

  function clearLetter() {
    if (pendingLetter) window.clearTimeout(pendingLetter.timer);
    pendingLetter = undefined;
  }
  function finishLetter(modifier: Spelling['accidental'] = 0) {
    if (!pendingLetter) return;
    const {letter, onset} = pendingLetter;
    clearLetter();
    const inWindow = performance.now() - onset <= memoryTiming.keyboardAccidental;
    const answer = {letter, accidental: inWindow ? modifier : 0} as const;
    if (entry.allowsSpelling(answer)) score(answer, onset);
  }
  document.addEventListener('keydown', event => {
    const fresh = gate.down(event.code || event.key, event.repeat);
    shift = event.shiftKey;
    if (!enabled() || event.timeStamp < openedAt() || event.metaKey || event.ctrlKey || event.altKey) return;
    if (entry.syllableKey(event,fresh,arrows)) return;
    if (entry.isFingering) { if (fresh) entry.heldKeydown(event); return; }
    if (!entry.isSolfege && entry.getInputState().mode !== 'names') return;
    if (event.key === 'Shift') { showModifier(); return; }
    if (['ArrowUp','ArrowRight','ArrowDown'].includes(event.key)) {
      event.preventDefault();
      if (fresh) {
        arrows.add(event.key);
        showModifier();
        if (arrows.size === 1) finishLetter(accidental());
      }
      return;
    }
    if (!entry.isSolfege && /^[a-g]$/i.test(event.key)) {
      event.preventDefault();
      if (!fresh) return;
      finishLetter();
      if (!enabled() || arrows.size > 1) return;
      const letter = event.key.toUpperCase() as Letter;
      const onset = performance.now();
      if (arrows.size || onset >= deadline()) entry.letter(letter, accidental());
      else pendingLetter = {letter, onset, timer: window.setTimeout(finishLetter, memoryTiming.keyboardAccidental)};
    } else entry.focusedKey(event, fresh);
  }, options);
  const accidental = () => typedAccidental(arrows, shift, entry.doubles());
  const showModifier = () => entry.modifier(arrows.size === 1 ? accidental() : undefined);
  document.addEventListener('keyup', event => {
    shift = event.shiftKey; entry.heldKeyup(event); gate.up(event.code || event.key); arrows.delete(event.key); showModifier();
  }, options);
  window.addEventListener('blur', () => { clearLetter(); gate.reset(); arrows.clear(); shift = false; showModifier(); entry.resetGestures(); }, options);
  return { finishLetter, get onset() { return pendingLetter?.onset; },
    clear() { clearLetter(); arrows.clear(); showModifier(); }, reset() { this.clear(); gate.reset(); } };
}
