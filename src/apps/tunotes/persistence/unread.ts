/** Stored rows this version cannot read: a range, practice history or a result.
 * They stay out of every screen and calculation, and go back into storage and backups exactly as found.
 * `Snapshot.unread` and `Profile.unread` exist in memory only. `stored()` never writes those names.
 */
import type { Profile, Snapshot } from './store.ts';

export interface Unread {
  /** Place in the stored list, and its time when it has one. */
  readonly index: number; readonly time?: number;
  readonly raw: unknown;
  readonly id?: string; readonly name?: string;
  /** True when it uses fields this version does not know. False when the content itself is wrong. */
  readonly newer: boolean;
  /** Same ID or context as a row that was read first. It must stay after that row, or the two would trade places. */
  readonly repeat?: true;
}
/** The row uses something a later version may understand. */
export class UnknownFormat extends Error {}
class Repeated extends Error {}

const field = (raw: unknown, key: string): unknown => raw && typeof raw === 'object' ? (raw as Record<string, unknown>)[key] : undefined;
const text = (value: unknown) => typeof value === 'string' && value.length > 0 && value.length <= 80 ? value : undefined;
export const rowId = (raw: unknown) => { const id = text(field(raw, 'id')); return id && /^[a-zA-Z0-9_-]+$/.test(id) ? id : undefined; };

/** Reads each row. `lenient` sets a failing or repeated row aside. Otherwise the first failure throws. */
export function sift<T>(values: readonly unknown[], lenient: boolean, read: (raw: unknown) => T, key: (row: T) => string | undefined = () => undefined, taken: readonly string[] = []) {
  const rows: T[] = [], from: number[] = [], unread: Unread[] = [], seen = new Set(taken);
  values.forEach((raw, index) => {
    try {
      const row = read(raw), name = key(row);
      if (name !== undefined && seen.has(name)) throw new Repeated('Duplicate IDs or contexts.');
      if (name !== undefined) seen.add(name);
      rows.push(row); from.push(index);
    } catch (error) {
      if (!lenient) throw error;
      const time = field(raw, 'updated') ?? field(raw, 'at'), id = rowId(raw), title = text(field(raw, 'name'));
      unread.push({ index, raw, newer: error instanceof UnknownFormat, ...(error instanceof Repeated ? { repeat: true as const } : {}), ...(typeof time === 'number' ? { time } : {}), ...(id ? { id } : {}), ...(title ? { name: title } : {}) });
    }
  });
  // A shared ID belongs to the row that can be read.
  return { rows, from, unread: unread.map(({ id, ...entry }): Unread => id === undefined || seen.has(id) ? entry : { ...entry, id }) };
}
/** History returns to its place in time, and a repeated entry goes last. Ranges return to their place in the list. */
function weave<T>(rows: readonly T[], unread: readonly Unread[] = [], time?: (row: T) => number): T[] {
  const result = [...rows], times = time && result.map(time);
  for (const entry of unread) {
    const later = times && entry.repeat ? -1 : times && entry.time !== undefined ? times.findIndex(value => value > entry.time!) : entry.index;
    const index = later < 0 ? result.length : Math.min(later, result.length);
    result.splice(index, 0, entry.raw as T); times?.splice(index, 0, entry.time ?? times[index] ?? Infinity);
  }
  return result;
}
export function storedPresets(data: Snapshot) { return weave(data.customPresets, data.unread); }
export function storedProfile(profile: Profile): Profile {
  if (!profile.unread) return profile;
  const { unread, ...rest } = profile;
  return { ...rest, results: weave(profile.results, unread.results, row => row.at), contexts: weave(profile.contexts, unread.contexts, row => row.updated) };
}
/** The only form that may be saved or exported. Without unread rows it is the snapshot itself. */
export function stored(data: Snapshot): Snapshot {
  const { unread, ...rest } = data;
  return { ...rest, profiles: data.profiles.map(storedProfile), customPresets: storedPresets(data) };
}
export function unreadPreset(data: Snapshot, id: string | undefined) { return id === undefined ? undefined : data.unread?.find(entry => entry.id === id); }
/** An ID for a new range that cannot replace an unread one. The same ID gives the same answer each time. */
export function freeId(data: Snapshot, id: string) { while (unreadPreset(data, id)) id = `${id}-local`; return id; }
export function unreadHistory(data: Snapshot) { return data.profiles.reduce((sum, profile) => sum + (profile.unread?.contexts.length ?? 0) + (profile.unread?.results.length ?? 0), 0); }

/** One plain sentence for a set-aside range, used wherever it appears. Show it as text only: names can come from a file. */
export function unreadMessage(entry: Unread, app: string) {
  return `${entry.name ? `“${entry.name}”` : 'A saved range'} ${entry.newer ? `needs a newer version of ${app}` : 'can’t be opened'}.`;
}
export function unreadMessages(data: Snapshot, app: string) { return (data.unread ?? []).map(entry => unreadMessage(entry, app)); }
/** What was set aside and what happens to it, or an empty string. */
export function unreadNotice(data: Snapshot, app: string, outcome = 'Nothing was removed. Backups include it.') {
  const ranges = unreadMessages(data, app), history = unreadHistory(data);
  if (!ranges.length && !history) return '';
  return [
    ...ranges.slice(0, 3),
    ...(ranges.length > 3 ? [`${ranges.length - 3} more saved ${ranges.length === 4 ? 'range' : 'ranges'} can’t be used here.`] : []),
    ...(history ? [`${history} practice ${history === 1 ? 'record' : 'records'} can’t be opened here.`] : []),
    outcome,
  ].join(' ');
}
