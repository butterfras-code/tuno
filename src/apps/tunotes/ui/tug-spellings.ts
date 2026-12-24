import { el } from '../../../shared/ui/components.ts';
import { control } from './preset-picker.ts';
import { step, type Collection } from '../domain/collection.ts';
import { included, toggleModifier, toggleSpelling, blank } from '../domain/tug-edits.ts';
import { letters, keyAccidental, spelling, spokenSpelling, type Spelling } from '../domain/notation.ts';
import type { Span } from '../domain/tug-range.ts';

export function spellingGrid(apply: (rule: Collection) => void) {
  const node = el('section', 'tug-grid');
  let span: Span;
  const reset = control('Use notes in key', () => apply(blank(span.rule.linked)));
  node.setAttribute('aria-label', 'Choose spellings');
  reset.classList.add('tug-restore');
  const defaults = new Set<string>();
  const base = (n: Spelling) => defaults.has(spelling(n));
  const updates: (() => void)[] = [];
  for (const accidental of [2, 1, 0, -1, -2] as const) {
    const notes = letters.map((letter) => ({ letter, accidental }));
    if (accidental === 2 || accidental === -2) {
      // Only the doubles that this key uses, or that a respelling brought along. Ordinary keys show no extra row.
      const cells = [el('span', 'tug-double', accidental === 2 ? '𝄪' : '𝄫'), ...notes.map((n) => {
        const b = control(spelling(n), () => apply(toggleSpelling(span.rule, n, base(n))));
        b.setAttribute('aria-label', spokenSpelling(n));
        return b;
      })];
      node.append(...cells);
      updates.push(() => {
        const offered = notes.map((n) => base(n) || keyAccidental(n.letter, span.key) === accidental || span.rule.include.includes(spelling(n)));
        cells[0]!.hidden = !offered.some(Boolean);
        notes.forEach((n, i) => {
          const b = cells[i + 1] as HTMLButtonElement, selected = included(span.rule, n, base(n));
          b.hidden = !offered.some(Boolean);
          b.disabled = !offered[i];
          b.classList.toggle('tug-unused', !offered[i]);
          b.classList.toggle('in-key', offered[i]! && (span.rule.linked ? base(n) : true));
          b.classList.toggle('added', selected && !base(n));
          b.setAttribute('aria-pressed', String(selected));
          b.title = (selected ? 'Remove ' : 'Add ') + spelling(n) + ' in every octave';
        });
      });
      continue;
    }
    const row = control(['♭', '♮', '♯'][accidental + 1]!, () => apply(toggleModifier(span.rule, accidental)));
    row.setAttribute('aria-label', ['All flats', 'All naturals', 'All sharps'][accidental + 1]!);
    node.append(row);
    updates.push(() => row.setAttribute('aria-pressed', String(!!span.rule.bulk?.includes(accidental))));
    for (const n of notes) {
      const b = control('', () => apply(toggleSpelling(span.rule, n, base(n))));
      node.append(b);
      updates.push(() => {
        const selected = included(span.rule, n, base(n)),
          inKey = keyAccidental(n.letter, span.key);
        b.textContent = spelling(n) + (accidental === 0 && inKey ? '♮' : '');
        b.setAttribute('aria-label', b.textContent);
        b.classList.toggle('in-key', span.rule.linked ? base(n) : inKey === accidental);
        b.classList.toggle('added', selected && !base(n));
        b.setAttribute('aria-pressed', String(selected));
        b.title = (selected ? 'Remove ' : 'Add ') + b.textContent + ' in every octave';
      });
    }
  }
  node.append(el('small', '', 'Tap to change every octave. Underlined = in key. + = added.'));
  return {
    node, reset,
    update(s: Span) {
      span = s;
      defaults.clear();
      for (let i = 0; i < 7; i++) defaults.add(spelling(step(s.first, s.key, i)));
      updates.forEach((f) => f());
    },
  };
}
