import { el } from '../../../shared/ui/components.ts';
import { control } from './preset-picker.ts';
import { defaultAccidental, included, blank, type Collection } from '../domain/collection.ts';
import { letters, keyAccidental, spelling, type AnswerSpelling } from '../domain/notation.ts';
import type { Span } from '../domain/tug-range.ts';

export function spellingGrid(apply: (rule: Collection) => void) {
  const node = el('section', 'tug-grid');
  let span: Span;
  const reset = control('Use notes in key', () => apply(blank(span.rule.linked)));
  node.append(el('strong', '', 'Choose spellings'), reset);
  function base(n: AnswerSpelling) {
    // With a sharp tonic in an enharmonic flat key, the seventh and
    // the tonic share a letter. Both are selected by default.
    if (span.rule.linked && span.first.letter !== span.key.tonic.letter) {
      if (n.letter === span.key.tonic.letter) return undefined;
      if (n.letter === span.first.letter && n.accidental === span.first.accidental) return n.accidental;
      return keyAccidental(n.letter, span.key);
    }
    return defaultAccidental(n, span.first, span.key);
  }
  function toggle(notes: AnswerSpelling[]) {
    const include = new Set(span.rule.include),
      exclude = new Set(span.rule.exclude);
    const on = !notes.every((n) => included(span.rule, n, base(n)));
    for (const n of notes) {
      const id = spelling(n);
      include.delete(id);
      exclude.delete(id);
      if (on !== (base(n) === n.accidental)) (on ? include : exclude).add(id);
    }
    apply({ ...span.rule, include: [...include], exclude: [...exclude] });
  }
  const updates: (() => void)[] = [];
  for (const accidental of [1, 0, -1] as const) {
    const notes = letters.map((letter) => ({ letter, accidental }));
    const row = control(['♭', '♮', '♯'][accidental + 1]!, () => toggle(notes));
    row.setAttribute('aria-label', ['All flats', 'All naturals', 'All sharps'][accidental + 1]!);
    node.append(row);
    updates.push(() => row.setAttribute('aria-pressed', String(notes.every((n) => included(span.rule, n, base(n))))));
    for (const n of notes) {
      const b = control('', () => toggle([n]));
      node.append(b);
      updates.push(() => {
        const selected = included(span.rule, n, base(n)),
          inKey = keyAccidental(n.letter, span.key);
        b.textContent = spelling(n) + (accidental === 0 && inKey ? '♮' : '');
        b.setAttribute('aria-label', b.textContent);
        b.classList.toggle('in-key', inKey === accidental);
        b.classList.toggle('added', selected && base(n) !== accidental);
        b.setAttribute('aria-pressed', String(selected));
        b.title = (selected ? 'Remove ' : 'Add ') + b.textContent + ' in every octave';
      });
    }
  }
  node.append(el('small', '', 'One tap changes every octave. Underlined notes are in key. + marks additions.'));
  return {
    node,
    update(s: Span) {
      span = s;
      updates.forEach((f) => f());
    },
  };
}
