import { community, names } from '../shared/brand/names.ts';
import { arrange } from './geometry.ts';
import { fresh, nextClass, portable, tools, restoreBoard, type Board, type Kind } from './model.ts';

export type Entry = { id: string; name: string };
export type Library = { entries: Entry[]; visible: Kind[]; revision: string; putAway?: Kind[] };
export type Named = { name: string; board: Board };
export const kinds = Object.keys(tools) as Kind[];
// Earlier versions refuse a library that lists a tool they do not know. Newer tools are in the dock until a
// teacher puts them away, and only that choice is stored, where earlier versions do not look.
const newer: readonly Kind[] = ['ticket'];
export const docked = ({ visible, putAway = [] }: Library) =>
  kinds.filter((k) => (newer.includes(k) ? !putAway.includes(k) : visible.includes(k)));
export function dock(library: Library, shown: readonly Kind[]): Library {
  const { putAway: _, ...rest } = library;
  const away = newer.filter((k) => !shown.includes(k));
  return {
    ...rest,
    visible: kinds.filter((k) => shown.includes(k) && !newer.includes(k)),
    ...(away.length ? { putAway: away } : {}),
  };
}
export const titleLimit = 80;
export function uniqueName(value: string, entries: Entry[]) {
  const base =
    value
      .replace(/[\x00-\x1f]/g, ' ')
      .trim()
      .slice(0, titleLimit)
      .trim() || 'My board';
  const taken = new Set(entries.map((e) => e.name.toLowerCase()));
  let name = base;
  for (let n = 2; taken.has(name.toLowerCase()); n++) {
    const suffix = ' (' + n + ')';
    name = base.slice(0, titleLimit - suffix.length).trim() + suffix;
  }
  return name;
}
/** “Period 3” copies to “Period 3 copy”, and that copies to “Period 3 copy (2)”. */
export function copyName(value: string, entries: Entry[]) {
  const suffix = ' copy',
    base = value.replace(/ copy(?: \(\d+\))?$/, '');
  return uniqueName(base.slice(0, titleLimit - suffix.length).trim() + suffix, entries);
}
export function entry(name: string, others: Entry[] = []): Entry {
  return { id: crypto.randomUUID(), name: uniqueName(name, others) };
}
export function initialLibrary(): Library {
  return { entries: [entry('My board')], visible: kinds.filter((k) => !newer.includes(k)), revision: crypto.randomUUID() };
}
function validTitle(name: unknown): name is string {
  return typeof name === 'string' && name.length <= titleLimit && !!name.trim() && !/[\x00-\x1f]/.test(name);
}
export function checkLibrary(l: Library) {
  if (
    !l ||
    !Array.isArray(l.entries) ||
    !l.entries.length ||
    typeof l.revision !== 'string' ||
    l.entries.some((e) => !e || !validTitle(e.name) || typeof e.id !== 'string' || !/^[0-9a-f-]{36}$/.test(e.id)) ||
    new Set(l.entries.map((e) => e.id)).size !== l.entries.length ||
    !Array.isArray(l.visible) ||
    !l.visible.every((k) => kinds.includes(k)) ||
    new Set(l.visible).size !== l.visible.length ||
    (l.putAway !== undefined && !Array.isArray(l.putAway))
  )
    throw Error('Invalid library');
  return l;
}
export function duplicate(board: Board, mode: 'all' | 'anonymous' | 'clean') {
  const copy = portable(board, mode === 'all');
  if (mode === 'clean') nextClass(copy);
  return copy;
}
const timeStarter = { name: names.timeStarter, kinds: ['timer'], text: '' } as const;
export const templates = [
  { name: 'Blank board', kinds: [], text: '' },
  timeStarter,
  {
    name: 'Beginning Band',
    kinds: ['announcement', 'timer', 'metronome', 'whiteboard'],
    text: 'Instruments ready.\nClap the rhythm, then play.',
  },
  {
    name: 'Full Rehearsal',
    kinds: ['announcement', 'tuner', 'metronome', 'whiteboard'],
    text: 'Concert B♭ • Listen across the room.',
  },
  {
    name: 'Independent Practice',
    kinds: ['announcement', 'timer', 'qr', 'picker'],
    text: 'Choose four measures.\nPlay slowly, then repeat at tempo.',
  },
  {
    name: 'Sectionals',
    kinds: ['metronome', 'timer', 'tuner', 'announcement'],
    text: 'Match the first note.\nAgree on breaths and releases.',
  },
] as const satisfies readonly { name: string; kinds: readonly Kind[]; text: string }[];
export function starter(template: (typeof templates)[number], width: number, height: number) {
  const board = fresh();
  for (const [i, k] of template.kinds.entries()) {
    const data = tools[k].initial();
    if (data.kind === 'announcement') data.text = template.text;
    if (data.kind === 'whiteboard') data.staff = true;
    if (data.kind === 'picker') data.names = ['Woodwinds', 'Brass', 'Percussion'];
    board.items.push({ data, box: { x: 0, y: i / 4, w: 1, h: 0.25 } });
  }
  if (template === timeStarter) {
    const clock = board.items[0]!;
    if (clock.data.kind === 'timer') clock.data.alarm = '12:00';
    const w = width < 600 ? 0.9 : 0.54;
    const h = Math.min(1, Math.max(height > width ? 0.46 : 0.41, tools.timer.minH / Math.max(1, height)));
    clock.box = { x: (1 - w) / 2, y: (1 - h) / 2, w, h };
    board.cast = community ? ['Uno'] : ['Uno', 'Percy', 'Trooper', 'Daisy', 'Ollie'];
    board.spots = { Uno: { x: 0.5, y: 0.865 } };
    if (!community) Object.assign(board.spots, {
      Daisy: { x: 0.16, y: 0.14 }, Trooper: { x: 0.84, y: 0.14 },
      Percy: { x: 0.16, y: 0.86 }, Ollie: { x: 0.84, y: 0.86 },
    });
    return board;
  }
  const small = width < 800 || height < 440;
  for (const [i, r] of arrange(board.items, small ? 1320 : width, small ? 610 : height)) i.box = r;
  return board;
}
export const backupLimit = 64 * 1024 * 1024;
export function imported(raw: unknown, filename: string): Named[] {
  const input = raw as { format: string; version: number; boards: Named[] };
  const parse = (value: unknown) => {
    const board = restoreBoard(value);
    for (const { data } of board.items) {
      if (data.kind !== 'timer') continue;
      data.since = 0;
      delete data.missedAt;
    }
    return board;
  };
  if (input?.format === 'tuno.boards') {
    if (
      input.version !== 1 ||
      Object.keys(input).length !== 3 ||
      !Array.isArray(input.boards) ||
      !input.boards.length
    )
      throw Error();
    return input.boards.map((item) => {
      if (!item || Object.keys(item).length !== 2 || !validTitle(item.name)) throw Error();
      return { name: item.name, board: parse(item.board) };
    });
  }
  const name = filename
    .replace(/(?:\.board)?\.json$/i, '')
    .replace(/[\x00-\x1f]/g, ' ')
    .slice(0, titleLimit);
  return [{ name: name || 'Imported board', board: parse(raw) }];
}
