import { readCountingLink } from '../../music/counting/link.ts';
import { captureCountingPreferences } from '../../music/counting/preferences.ts';
import type { Preferences } from './activity.ts';
import { defaultPreferences, readPreferences } from './activity.ts';

/** Pending settings, saved counting defaults, and Activity's captured plan have separate ownership. */
export function createPreferenceSession(raw: string | null, search: string, fullActivity?: Partial<Preferences>) {
  const preferences = readPreferences(raw);
  // Loading a page also saves preferences. Only an accepted picker or
  // non-default legacy material establishes the local choice.
  let confirmed = false;
  try {
    const saved = JSON.parse(raw ?? 'null');
    confirmed = saved?.version === 1 && saved.rhythmsChosen === true;
  } catch { /* Invalid preferences use defaults. */ }
  confirmed ||= JSON.stringify(preferences.generation) !== JSON.stringify(defaultPreferences().generation);
  const baseline = structuredClone(preferences);
  let savedCounting = preferences.counting;
  const link = readCountingLink(search);
  let linked = Boolean(link.counting);
  if (link.counting) preferences.counting = link.counting;
  if (fullActivity) Object.assign(preferences,fullActivity);
  function serialize(counting = linked || fullActivity ? savedCounting : preferences.counting) {
    return JSON.stringify({ ...(fullActivity ? baseline : preferences), rhythmsChosen: confirmed || undefined, counting, countingSystem: undefined, offbeat: undefined, presentation: undefined, convention: undefined });
  }
  return {
    preferences,
    rhythmsChosen: () => confirmed || !!fullActivity,
    confirmRhythms() { if (!fullActivity) confirmed = true; },
    notice: link.notice,
    isLinked: () => linked || Boolean(fullActivity),
    serialize: () => serialize(),
    /** A failed browser write leaves the session isolated and can be retried. */
    saveAsDefaults(write: (raw: string) => void) {
      const counting = captureCountingPreferences(preferences.counting);
      write(serialize(counting));
      savedCounting = counting;
      linked = false;
    },
  };
}
