import { openedHere, readVisit, tourParameters, visitParameters, type Visit } from './library.ts';
import { catalog, journeyById, rotation, type Journey, type Variant } from './catalog.ts';

/** `howto` plays the same journeys slowly. It has an address and no button until it has lessons of its own.
 * `library` plays one demonstration of the Tour for someone who chose it at /learn/, and then goes back there. */
export const modes = ['tour', 'explore', 'showcase', 'howto', 'library'] as const;
export type Mode = typeof modes[number];
/** The button goes round these. */
export const speeds = [.5, 1, 1.5, 2] as const;
export type Speed = typeof speeds[number];
export const nextSpeed = (speed: Speed): Speed => speeds[(speeds.indexOf(speed) + 1) % speeds.length]!;
export interface Address { mode: Mode; journey?: Journey; variant?: Variant; locked: boolean; speed: Speed; /** For someone who came from the library. */ visit?: Visit }

/** The Tour and the Showcase go round these, in an order of their own each time. */
const inTurn = rotation.flatMap(id => journeyById(id) ?? []);
export const playlist = (mode: Mode): readonly Journey[] => mode === 'tour' || mode === 'showcase' || mode === 'library' ? inTurn : catalog;
/** A new order in which two of the same kind never follow each other, also from the last one back to the first. It can begin
 * with one that was asked for, or follow the last round, whose final demonstration it must not resemble. */
export function shuffled(list: readonly Journey[], { first, after }: { first?: Journey | undefined; after?: Journey | undefined } = {}, chance: () => number = Math.random): readonly Journey[] {
  for (let tries = 0; tries < 500; tries++) {
    const order = [...list];
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(chance() * (i + 1)); [order[i], order[j]] = [order[j]!, order[i]!]; }
    if (order.some(item => item.experience === neighbor(order, item, 1).experience)) continue;
    const at = first ? order.indexOf(first) : -1;
    if (at > 0) return [...order.slice(at), ...order.slice(0, at)];
    if (at < 0 && order[0]?.experience === after?.experience) continue;
    return order;
  }
  return list;
}

/** Anything unknown falls back to the nearest thing that works: a bad variant to the journey, a bad journey to the mode. */
export function readAddress(search: string): Address {
  const asked = new URLSearchParams(search), wanted = asked.get('mode');
  const journey = journeyById(asked.get('journey'));
  const variant = journey?.variants.find(item => item.id === asked.get('variant'));
  let mode = modes.find(item => item === wanted) ?? (journey ? 'explore' : 'tour');
  // The rotation leaves some out. A direct link still opens them, and a Showcase then goes back to its own.
  if (journey && mode !== 'showcase' && !playlist(mode).includes(journey)) mode = 'explore';
  // The library shows what it plays. Without one of those there is nothing to come back from.
  if (mode === 'library' && !journey) mode = 'tour';
  const speed = speeds.find(item => String(item) === asked.get('speed')) ?? 1;
  return { mode, speed, ...(journey ? { journey } : {}), ...(variant ? { variant } : {}), locked: mode === 'showcase' && asked.get('lock') === '1',
    ...(mode === 'library' || openedHere(search) ? { visit: readVisit(search) } : {}) };
}
export function writeAddress({ mode, journey, variant, locked, speed, visit }: Address): string {
  const search = new URLSearchParams();
  if (mode !== 'tour') search.set('mode', mode);
  if (journey) search.set('journey', journey.id);
  if (variant && variant !== journey?.variants[0]) search.set('variant', variant.id);
  if (speed !== 1) search.set('speed', String(speed));
  if (locked) search.set('lock', '1');
  if (visit) for (const [name, value] of Object.entries(mode === 'library' ? visitParameters(visit) : tourParameters(visit))) search.set(name, value);
  return search.size ? '?' + search : '';
}
export function neighbor(list: readonly Journey[], from: Journey, by: 1 | -1): Journey {
  const at = list.indexOf(from);
  return at < 0 ? list[0]! : list[(at + by + list.length) % list.length]!;
}
/** The first variant first, then the others in turn each time the journey comes round. */
export const variantFor = (journey: Journey, plays: number) => journey.variants[plays % journey.variants.length]!;
