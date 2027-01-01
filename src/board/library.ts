import { buddies } from '../shared/theme/buddy.ts';
import { shares } from './edges.ts';
import { community, names } from '../shared/brand/names.ts';
import { arrange } from './geometry.ts';
import { fresh, nextClass, portable, tools, relative, restoreBoard, type Board, type Item, type Kind } from './model.ts';

export type Entry = { id: string; name: string };
export type Library = { entries: Entry[]; visible: Kind[]; revision: string; putAway?: Kind[] };
export type Named = { name: string; board: Board };
export const kinds = Object.keys(tools) as Kind[];
// Earlier versions refuse a library that lists a tool they do not know. Newer tools are in the dock until a
// teacher puts them away, and only that choice is stored, where earlier versions do not look.
const newer: readonly Kind[] = ['ticket', 'noise'];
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
const advisory = {
  name: 'Advisory',
  kinds: ['noise', 'timer', 'announcement'],
  text: 'Welcome to advisory.\nSettle in and find a quiet task.',
} as const;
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
  advisory,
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
    board.cast = community ? ['Uno'] : [...buddies];
    const plan = shares([clock], board.cast, {}, width, height);
    if (plan) {
      clock.box = plan.boxes.get(clock)!;
      board.spots = plan.spots;
      if (plan.compact) clock.compact = true;
    } else clock.box = { x: 0.05, y: 0.25, w: 0.9, h: 0.5 };
    return board;
  }
  const small = width < 800 || height < 440,
    W = small ? 1320 : width,
    H = small ? 610 : height;
  if (template === advisory) {
    // The meter and the clock side by side, over a message as wide as the board. The meter brings its own buddies.
    board.cast = [];
    const gap = 10,
      low = Math.max(tools.announcement.minH, Math.round(H * 0.33)),
      high = H - low - gap,
      left = Math.round((W - gap) * 0.6);
    const [noise, clock, message] = board.items as [Item, Item, Item];
    if (clock.data.kind === 'timer') clock.data.alarm = '12:00';
    noise.box = relative({ x: 0, y: 0, w: left, h: high }, W, H);
    clock.box = relative({ x: left + gap, y: 0, w: W - left - gap, h: high }, W, H);
    message.box = relative({ x: 0, y: H - low, w: W, h: low }, W, H);
    return board;
  }
  for (const [i, r] of arrange(board.items, W, H)) i.box = r;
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
