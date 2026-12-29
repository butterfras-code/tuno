import { catalog, journeyById, type Journey, type Variant } from './catalog.ts';

/** `howto` plays the same journeys slowly. It has an address and no button until it has lessons of its own. */
export const modes = ['tour', 'explore', 'showcase', 'howto'] as const;
export type Mode = typeof modes[number];
export interface Address { mode: Mode; journey?: Journey; variant?: Variant; locked: boolean }

export const playlist = (mode: Mode): readonly Journey[] => mode === 'tour' ? catalog.filter(item => item.tour) : catalog;

/** Anything unknown falls back to the nearest thing that works: a bad variant to the journey, a bad journey to the mode. */
export function readAddress(search: string): Address {
  const asked = new URLSearchParams(search), wanted = asked.get('mode');
  const journey = journeyById(asked.get('journey'));
  const variant = journey?.variants.find(item => item.id === asked.get('variant'));
  let mode = modes.find(item => item === wanted) ?? (journey ? 'explore' : 'tour');
  // The Tour leaves some out. A direct link still opens them.
  if (journey && !playlist(mode).includes(journey)) mode = 'explore';
  return { mode, ...(journey ? { journey } : {}), ...(variant ? { variant } : {}), locked: mode === 'showcase' && asked.get('lock') === '1' };
}
export function writeAddress({ mode, journey, variant, locked }: Address): string {
  const search = new URLSearchParams();
  if (mode !== 'tour') search.set('mode', mode);
  if (journey) search.set('journey', journey.id);
  if (variant && variant !== journey?.variants[0]) search.set('variant', variant.id);
  if (locked) search.set('lock', '1');
  return search.size ? '?' + search : '';
}
export function neighbor(list: readonly Journey[], from: Journey, by: 1 | -1): Journey {
  const at = list.indexOf(from);
  return at < 0 ? list[0]! : list[(at + by + list.length) % list.length]!;
}
/** The first variant first, then the others in turn each time the journey comes round. */
export const variantFor = (journey: Journey, plays: number) => journey.variants[plays % journey.variants.length]!;
