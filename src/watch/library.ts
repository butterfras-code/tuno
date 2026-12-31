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
