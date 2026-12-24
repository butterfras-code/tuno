import { el } from '../../../shared/ui/components.ts';
import { control } from './preset-picker.ts';
import { inlineSharps, scalePitch, included, toggleModifier, toggleSpelling, blank, type Collection } from '../domain/collection.ts';
import { letters, keyAccidental, spelling, type AnswerSpelling } from '../domain/notation.ts';
import type { Span } from '../domain/tug-range.ts';

export function spellingGrid(apply: (rule: Collection) => void) {
  const node = el('section', 'tug-grid');
  let span: Span, showSignature: boolean;
  const reset = control('Use notes in key', () => apply(blank(span.rule.linked)));
  node.setAttribute('aria-label', 'Choose spellings');
  reset.classList.add('tug-restore');
  const defaults = new Set<string>();
  const base = (n: AnswerSpelling) => defaults.has(spelling(n));
  const updates: (() => void)[] = [];
  for (const accidental of [1, 0, -1] as const) {
    const notes = letters.map((letter) => ({ letter, accidental }));
    const row = control(['♭', '♮', '♯'][accidental + 1]!, () => apply(toggleModifier(span.rule, accidental)));
    row.setAttribute('aria-label', ['All flats', 'All naturals', 'All sharps'][accidental + 1]!);
    node.append(row);
    updates.push(() => row.setAttribute('aria-pressed', String(!!span.rule.bulk?.includes(accidental))));
    for (const n of notes) {
      const b = control('', () => apply(toggleSpelling(span.rule, n, base(n))));
      node.append(b);
      updates.push(() => {
        const selected = included(span.rule, n, base(n)),
          inKey = inlineSharps(span.first, span.key, span.rule.linked) ? Number(showSignature) : keyAccidental(n.letter, span.key);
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
    update(s: Span, signature: boolean) {
      showSignature = signature;
      span = s;
      defaults.clear();
      for (let i = 0; i < 7; i++) defaults.add(spelling(scalePitch(s.first, s.key, s.rule.linked, i)));
      updates.forEach((f) => f());
    },
  };
}
