import { community, companionNames, names } from '../brand/names.ts';

const original = ['Uno', 'Percy', 'Trooper', 'Daisy', 'Ollie'] as const;
// Boards travel between editions. An unavailable buddy is still a valid saved choice.
export const buddyIds = [...original, 'Squirrels'] as const;
export type Buddy = typeof buddyIds[number];
export const buddies: readonly Buddy[] = community ? original : buddyIds;
export const isPair = (id: Buddy) => id === 'Squirrels';
export const BUDDY_KEY = 'tuno.buddy.v1';
export function resolveBuddy(value: unknown): Buddy {
  return buddies.find(id => id === value) ?? 'Uno';
}
export function buddyFamily(theme: string) {
  return theme === 'classic' ? 'classic' : 'storybook';
}

let selected: Buddy = 'Uno';
const listeners = new Set<() => void>();
function apply(value: unknown) {
  const next = resolveBuddy(value);
  if (next === selected) return;
  selected = next;
  listeners.forEach(update => update());
}
if (!community && typeof window !== 'undefined') {
  try { apply(localStorage.getItem(BUDDY_KEY)); } catch { /* Page-local choice. */ }
  window.addEventListener('storage', event => {
    if (event.key === BUDDY_KEY || event.key === null) apply(event.newValue);
  });
}
export const getBuddy = () => selected;
export const buddyName = (id: Buddy = selected) => companionNames[id] ?? names.character;
export const buddyForm = (singular: string, plural: string) => isPair(selected) ? plural : singular;
export function chooseBuddy(id: Buddy) {
  if (community) return;
  apply(id);
  try { localStorage.setItem(BUDDY_KEY, selected); } catch { /* Page-local choice. */ }
}
export function subscribeBuddy(update: () => void) {
  listeners.add(update);
  return () => { listeners.delete(update); };
}
