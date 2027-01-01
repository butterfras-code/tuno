import { community, names } from '../shared/brand/names.ts';

/** The library at /learn/ holds the lessons and the Tour's demonstrations. Its page and both players share these rules, so a
 * visitor who goes in and comes out again is where they were. */
const origins = {
  arcade: { href: '/arcade/', name: names.arcade },
  resources: { href: '/resources/', name: 'Teacher Resources' },
  home: { href: '/', name: names.tuno },
} as const;
export type Origin = keyof typeof origins;
/** How someone came to the library, and whether the squirrels come on. */
export interface Visit { from: Origin; cutscenes: boolean }

const key = 'tuno:squirrel-cutscenes';
/** Kept on this device. Community has no squirrels, so there the answer is always no. */
export function readCutscenes(): boolean {
  if (community) return false;
  try { return localStorage.getItem(key) !== 'off'; } catch { return true; }
}
export function saveCutscenes(on: boolean) {
  try { if (on) localStorage.removeItem(key); else localStorage.setItem(key, 'off'); } catch { /* The links still carry it. */ }
}

/** The address decides, for a browser that keeps nothing. Without a word there, the device does. */
export function readVisit(search: string, saved: () => boolean = readCutscenes): Visit {
  const asked = new URLSearchParams(search), from = asked.get('from');
  return {
    from: from && Object.hasOwn(origins, from) ? from as Origin : 'home',
    cutscenes: !community && (asked.has('cutscenes') ? asked.get('cutscenes') !== 'off' : saved()),
  };
}
/** The part of an address that carries a visit along. */
export const visitParameters = ({ from, cutscenes }: Visit): Record<string, string> => ({
  ...(from === 'home' ? {} : { from }), ...(cutscenes || community ? {} : { cutscenes: 'off' }),
});
const address = (path: string, parameters: Record<string, string>) => {
  const search = new URLSearchParams(parameters);
  return path + (search.size ? '?' + search : '');
};

/** Back to the place someone came from. */
export const wayBack = ({ from }: Visit) => ({ href: origins[from].href, label: `Back to ${origins[from].name}` });
/** With an id, that card has the focus again. */
export const libraryAddress = (visit: Visit, card = '') => address('/learn/', visitParameters(visit)) + (card && '#' + card);
export const lessonAddress = (id: string, visit: Visit) => address('/watch/lesson/', { lesson: id, ...visitParameters(visit) });
export const demonstrationAddress = (id: string, visit: Visit) => address('/watch/', { mode: 'library', journey: id, ...visitParameters(visit) });

/** The Tour has a card of its own in the library. It plays on by itself, so its address says that the way out leads back there. */
export const tour = { id: 'grand-tour', title: 'The Grand Tour', about: `See what ${names.tuno} can do, one highlight after another.` } as const;
const leadKey = 'tuno:learn-lead';
/** Pick the next lesson for the hero card, cycling across visits without repeating. */
export function nextLeadLesson<T extends { id: string }>(available: readonly T[], lastId?: string | null): T | undefined {
  if (!available.length) return undefined;
  const index = lastId ? available.findIndex(item => item.id === lastId) : -1;
  return available[(index + 1) % available.length];
}
export function pickLeadLesson<T extends { id: string }>(available: readonly T[]): T | undefined {
  let last: string | null = null;
  try { last = localStorage.getItem(leadKey); } catch { /* Private visit. */ }
  const chosen = nextLeadLesson(available, last);
  if (chosen) {
    try { localStorage.setItem(leadKey, chosen.id); } catch { /* Private visit. */ }
  }
  return chosen;
}
const via = { via: 'learn' };
export const openedHere = (search: string) => new URLSearchParams(search).get('via') === via.via;
export const tourParameters = (visit: Visit) => ({ ...via, ...visitParameters(visit) });
export const tourAddress = (visit: Visit) => address('/watch/', tourParameters(visit));

/** An app that a lesson or a demonstration opened has a way back to that card. The browser says which page that was, also after
 * a reload, and once someone goes on inside tUno it is another one. */
export function tutorialReturn(referrer: string, origin: string): string | undefined {
  if (!URL.canParse(referrer)) return undefined;
  const { origin: from, pathname, search, searchParams: asked } = new URL(referrer);
  if (from !== origin) return undefined;
  const card = pathname === '/watch/lesson/' ? asked.get('lesson')
    : pathname !== '/watch/' ? undefined
    : asked.get('mode') === 'library' ? asked.get('journey') : openedHere(search) ? tour.id : undefined;
  return card ? libraryAddress(readVisit(search), card) : undefined;
}
