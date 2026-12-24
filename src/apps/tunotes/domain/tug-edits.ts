import { collectionRule, type Collection } from './collection.ts';
import { letters, spelling, type Accidental, type AnswerSpelling, type WrittenPitch } from './notation.ts';

export const blank = (linked = true): Collection => ({ version: 1, linked, include: [], exclude: [] });
export const naturalAt = (i: number): WrittenPitch => ({
  letter: letters[i % 7]!,
  octave: Math.floor(i / 7),
  accidental: 0,
});
export function included(rule: Collection, note: AnswerSpelling, byDefault: boolean) {
  const id = spelling(note);
  return !rule.exclude.includes(id) && (byDefault || rule.include.includes(id) || !!rule.bulk?.includes(note.accidental));
}
export function toggleModifier(rule: Collection, accidental: Accidental): Collection {
  const bulk = new Set(rule.bulk);
  if (!bulk.delete(accidental)) bulk.add(accidental);
  return collectionRule({ ...rule, bulk: [...bulk] });
}
export function toggleSpelling(rule: Collection, note: AnswerSpelling, byDefault: boolean): Collection {
  const id = spelling(note);
  const include = new Set(rule.include),
    exclude = new Set(rule.exclude);
  include.delete(id);
  exclude.delete(id);
  if (included(rule, note, byDefault)) {
    if (byDefault || rule.bulk?.includes(note.accidental)) exclude.add(id);
  } else if (!byDefault) include.add(id);
  return { ...rule, include: [...include], exclude: [...exclude] };
}
