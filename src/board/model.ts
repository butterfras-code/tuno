import { validFavorite, type Favorite } from '../shared/classroom/lessons.ts';
import { actions, destination, maxResources, modes, resource, types, type Resources } from './resource.ts';
export { destination } from './resource.ts';
import { CLICK_SOUNDS, type ClickSound } from '../music/click-sounds.ts';
import {
  METERS,
  TRANSPOSITIONS,
  TUNER_ACCURACIES,
  TUNER_VIEWS,
  type TunerAccuracy,
  type TunerView,
  LIMITS,
  beatAccentCount,
  type Meter,
} from '../music/tool-options.ts';
import { validTicketPart, type TicketPart } from './ticket-parts.ts';
import { maxText, validFormat, type Format } from './rich-text.ts';
import { buddyIds, type Buddy } from '../shared/theme/buddy.ts';

export const inks = ['#183530', '#b43146', '#1267bd', '#7b439c', '#d37609'];
export const penWidths = [1, 2, 3, 5, 10, 18];
export const marks = ['rectangle', 'ellipse', 'arrow', 'highlight'] as const;
export const stamps = [
  'treble', 'bass', 'c', 'whole', 'half', 'quarter', 'eighth', 'sharp', 'flat', 'natural',
] as const;
export type Stamp = (typeof stamps)[number];
export type Stroke = {
  stamp?: Stamp;
  down?: boolean;
  step?: number | null;
  ink: number;
  width: number;
  points: number[];
  mark?: (typeof marks)[number];
};
export const alarmSounds = ['Chime', 'Bells', 'Beep'] as const;
export type AlarmSound = (typeof alarmSounds)[number];

// Anchor to a local calendar day, including days that are not 24 hours long.
export function nextAlarm(time: string, now: number) {
  const hours = Number(time.slice(0, 2)), minutes = Number(time.slice(3));
  const target = new Date(now);
  target.setHours(hours, minutes, 0, 0);
  if (target.getTime() <= now) {
    target.setDate(target.getDate() + 1);
    target.setHours(hours, minutes, 0, 0);
  }
  return target;
}

/** A time of day as saved in an alarm, such as 08:05. */
export const timeOfDay = (time: Date) =>
  [time.getHours(), time.getMinutes()].map((n) => String(n).padStart(2, '0')).join(':');
/** A timer with an alarm time is a clock. The alarm itself is set only while `since` is. */
export const isClock = ({ data }: Pick<Item, 'data'>) => data.kind === 'timer' && data.alarm !== undefined;

export type Content =
  | {
      kind: 'timer';
      duration: number;
      elapsed: number;
      since: number;
      up: boolean;
      bell: boolean;
      sound?: AlarmSound;
      buddy?: Buddy;
      alarm?: string;
      missedAt?: number;
    }
  | {
      kind: 'announcement';
      text: string;
      bold: boolean;
      italic: boolean;
      align: 'left' | 'center' | 'right';
      size: number;
      /** Written only when parts of the message differ. `text` always holds the plain words. */
      format?: Format;
    }
  | { kind: 'picker'; names: string[]; used: number[]; avoid: boolean; out?: number[] }
  | { kind: 'classroom'; pins: Favorite[]; needsSetup?: true }
  | Resources
  | {
      kind: 'whiteboard';
      aspect?: number;
      spacing?: number;
      strokes: Stroke[];
      staff: boolean;
      width: number;
      ink: number;
    }
  | {
      kind: 'metronome';
      buddy?: Buddy;
      tempo: number;
      meter: Meter;
      subdivision: number;
      clickSound: ClickSound;
      clickVolume: number;
      accent: boolean;
      /** Accented beats after the first, counted from 0. Written only once a teacher accents one. */
      accents?: number[];
    }
  | { kind: 'ticket'; buddy?: Buddy; parts: TicketPart[] }
  /** `line` is the loudest level that counts as quiet, and `wait` the seconds of quiet that bring a buddy. `bare` hides the panel. */
  | { kind: 'noise'; line: number; wait: number; bare?: true }
  | { kind: 'tuner'; buddy?: Buddy | 'off'; view?: TunerView; a4: number; transposition: number; accuracy: TunerAccuracy };
export type Kind = Content['kind'];
export type Of<K extends Kind> = Extract<Content, { kind: K }>;
export type Rect = { x: number; y: number; w: number; h: number };
export type Item = { box: Rect; pinned?: true; data: Content; hidden?: true; compact?: true; auto?: true };
export const maxBuddyScale = 4;
/** The middle of a resting place, in fractions of the board. */
export type Spot = { x: number; y: number; scale?: number; auto?: true; hidden?: true };
/** `spots` holds saved positions. A spot without auto is pinned, including spots on older boards. */
export type Board = {
  version: 1;
  locked: boolean;
  cast: Buddy[];
  items: Item[];
  spots?: Partial<Record<Buddy, Spot>>;
};
export const fresh = (): Board => ({ version: 1, locked: false, cast: ['Uno', 'Percy'], items: [] });
type Tool<K extends Kind> = {
  name: string;
  width: number;
  height: number;
  minW: number;
  minH: number;
  single?: boolean;
  short?: string;
  // Width per unit height and the value of extra area in an arranged board.
  ratio: number;
  grow: number;
  initial: () => Of<K>;
};
export const tools: { [K in Kind]: Tool<K> } = {
  announcement: {
    ratio: 2.65,
    grow: 1,
    name: 'Announcement',
    short: 'Message',
    width: 0.42,
    height: 0.45,
    minW: 240,
    minH: 155,
    initial: () => ({ kind: 'announcement', text: '', align: 'center', size: 0, bold: true, italic: false }),
  },
  timer: {
    ratio: 1.42,
    grow: 1,
    name: 'Clock & timer',
    short: 'Timer',
    width: 0.26,
    height: 0.45,
    minW: 265,
    minH: 218,
    initial: () => ({ kind: 'timer', duration: 120000, elapsed: 0, since: 0, up: false, bell: false }),
  },
  metronome: {
    ratio: 1.62,
    grow: 1.32,
    name: 'Metronome',
    width: 0.28,
    height: 0.45,
    minW: 278,
    minH: 216,
    single: true,
    initial: () => ({
      kind: 'metronome',
      tempo: 96,
      meter: '4/4',
      subdivision: 1,
      clickSound: 'wood',
      clickVolume: 60,
      accent: true,
    }),
  },
  tuner: {
    ratio: 1.36,
    grow: 1.1,
    name: 'Tuner',
    width: 0.28,
    height: 0.46,
    minW: 260,
    minH: 212,
    single: true,
    initial: () => ({ kind: 'tuner', a4: 440, transposition: 0, accuracy: 'beginner' }),
  },
  whiteboard: {
    ratio: 1.86,
    grow: 1.95,
    name: 'Whiteboard',
    width: 0.44,
    height: 0.5,
    minW: 290,
    minH: 218,
    initial: () => ({ kind: 'whiteboard', staff: false, strokes: [], width: 2, ink: 0 }),
  },
  picker: {
    ratio: 1.28,
    grow: 1,
    name: 'Name picker',
    short: 'Picker',
    width: 0.26,
    height: 0.45,
    minW: 246,
    minH: 184,
    initial: () => ({ kind: 'picker', names: [], used: [], avoid: true }),
  },
  classroom: {
    ratio: 1.25, grow: 1.2, name: 'Classroom', width: 0.4, height: 0.72, minW: 260, minH: 200,
    initial: () => ({ kind: 'classroom', pins: [] }),
  },
  qr: {
    ratio: 0.94,
    grow: 0.82,
    name: 'Resources',
    width: 0.21,
    height: 0.56,
    minW: 205,
    minH: 118,
    initial: () => ({ kind: 'qr', mode: 'Link', heading: '', entries: [] }),
  },
  ticket: {
    ratio: 1.3,
    grow: 1.5,
    name: 'Entry Ticket',
    short: 'Ticket',
    width: 0.5,
    height: 0.75,
    // Seven answers side by side, each wide enough to touch.
    minW: 322,
    minH: 340,
    initial: () => ({ kind: 'ticket', parts: [] }),
  },
  noise: {
    ratio: 1.7,
    grow: 1.3,
    name: 'Noise meter',
    short: 'Noise',
    width: 0.5,
    height: 0.72,
    minW: 300,
    minH: 220,
    single: true,
    initial: () => ({ kind: 'noise', line: 45, wait: 60 }),
  },
};
/** Seconds of quiet a teacher can ask for between buddies. */
export const noiseWaits = [15, 30, 60, 120, 300];
export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
// Fractions are never rewritten by a viewport change. Only a deliberate edit
// commits a new rectangle, so a round trip through a phone is lossless.
export function fit({ box, data, compact }: Item, W: number, H: number): Rect {
  const t = tools[data.kind],
    w = clamp(box.w * W, compact ? 0 : t.minW, W),
    h = clamp(box.h * H, compact ? 0 : t.minH, H);
  return { x: clamp(box.x * W, 0, W - w), y: clamp(box.y * H, 0, H - h), w, h };
}
export const relative = ({ x, y, w, h }: Rect, W: number, H: number) => ({
  x: x / W,
  y: y / H,
  w: w / W,
  h: h / H,
});
// A finish the teacher missed by more than an hour returns without its sound.
export const missedQuietly = (overdue: number) => overdue > 60 * 60000;
export const elapsed = (t: Of<'timer'>, now = Date.now()) => t.elapsed + (t.since ? Math.max(0, now - t.since) : 0);
export function nextClass(board: Board) {
  for (const { data: d } of board.items) {
    if (d.kind === 'timer') {
      d.since = d.elapsed = 0;
      delete d.missedAt;
    }
    if (d.kind === 'picker') {
      d.used = [];
      delete d.out;
    }
    if (d.kind === 'whiteboard') {
      d.strokes = [];
      delete d.aspect;
    }
  }
}
export function portable(board: Board, include: boolean): Board {
  const copy = structuredClone(board);
  for (const { data: d } of copy.items) {
    if (d.kind === 'picker' && !include) {
      d.names = [];
      delete d.out;
      d.used = [];
    }
    if (d.kind === 'timer') {
      delete d.missedAt;
      d.elapsed = d.alarm ? 0 : elapsed(d);
      d.since = 0;
    }
  }
  return copy;
}
export const maxBytes = 8 * 1024 * 1024;
export const maxItems = 24;
export const maxPoints = 100000;
export const maxStrokes = 2000;
const range = (n: unknown, a: number, b: number) => typeof n === 'number' && Number.isFinite(n) && n >= a && n <= b;
const integer = (n: unknown, a: number, b: number) => Number.isInteger(n) && range(n, a, b);
const str = (s: unknown, max: number) => typeof s === 'string' && s.length <= max;
const bool = (v: unknown) => typeof v === 'boolean';
function shape(obj: object, keys: string) {
  const required = keys.split(' ');
  return (
    !!obj &&
    typeof obj === 'object' &&
    !Array.isArray(obj) &&
    Object.keys(obj).length === required.length &&
    required.every((k) => Object.hasOwn(obj, k))
  );
}
// The logical sheet spans 10,000 units. Four spaces make eight steps.
export const stepY = (step: number, spacing: number) => Math.round(5000 + step * spacing * 1250);

function validStamp(s: Stroke, spacing: number) {
  const { step, stamp } = s;
  if (!stamp || !stamps.includes(stamp) || s.ink < 0 || s.points.length !== 2 || !bool(s.down)) return false;
  if (step === null) return true; // Free placement on blank paper.
  if (step === undefined || !integer(step, -16, 16) || s.points[1] !== stepY(step, spacing)) return false;
  if (stamp === 'treble') return step === 2;
  if (stamp === 'bass') return step === -2;
  if (stamp === 'c') return Math.abs(step) <= 4 && step % 2 === 0;
  return true;
}

function valid(d: Content) {
  if (
    !d ||
    typeof d.kind !== 'string' ||
    !Object.hasOwn(tools, d.kind) ||
    !shape(
      d,
      Object.keys(tools[d.kind].initial()).join(' ') +
        (d.kind === 'picker' && d.out !== undefined ? ' out' : '') +
        (d.kind === 'timer' && d.sound !== undefined ? ' sound' : '') +
        (d.kind === 'timer' && d.missedAt !== undefined ? ' missedAt' : '') +
        (d.kind === 'timer' && d.alarm !== undefined ? ' alarm' : '') +
        (d.kind === 'classroom' && d.needsSetup === true ? ' needsSetup' : '') +
        ((d.kind === 'timer' || d.kind === 'metronome' || d.kind === 'tuner' || d.kind === 'ticket') && d.buddy !== undefined ? ' buddy' : '') +
        (d.kind === 'noise' && d.bare === true ? ' bare' : '') +
        (d.kind === 'tuner' && d.view !== undefined ? ' view' : '') +
        (d.kind === 'announcement' && d.format !== undefined ? ' format' : '') +
        (d.kind === 'metronome' && d.accents !== undefined ? ' accents' : '') +
        (d.kind === 'whiteboard' && d.aspect !== undefined ? ' aspect' : '') +
        (d.kind === 'whiteboard' && d.spacing !== undefined ? ' spacing' : ''),
    )
  )
    return false;
  switch (d.kind) {
    case 'announcement':
      return (
        str(d.text, maxText) &&
        (d.format === undefined || validFormat(d.format, d.text)) &&
        bool(d.bold) &&
        bool(d.italic) &&
        ['left', 'center', 'right'].includes(d.align) &&
        [0, 24, 40, 64, 96].includes(d.size)
      );
    case 'timer':
      return (
        integer(d.duration, 1000, 86399000) &&
        d.duration % 1000 === 0 &&
        integer(d.elapsed, 0, 1e14) &&
        integer(d.since, 0, Date.now() + 86400000) &&
        (d.missedAt === undefined ||
          (integer(d.missedAt, 1, Date.now() + 86400000) &&
            !d.up && !d.since && d.bell && (!!d.alarm || d.elapsed === d.duration))) &&
        bool(d.up) &&
        bool(d.bell) &&
        (d.buddy === undefined || buddyIds.includes(d.buddy)) &&
        (d.sound === undefined || alarmSounds.includes(d.sound)) &&
        (d.alarm === undefined ||
          (!d.up && d.elapsed === 0 && typeof d.alarm === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(d.alarm)))
      );
    case 'picker':
      return (
        bool(d.avoid) &&
        Array.isArray(d.names) &&
        d.names.length <= 500 &&
        d.names.every((n) => str(n, 100) && n.trim()) &&
        Array.isArray(d.used) &&
        d.used.length <= d.names.length &&
        d.used.every((i) => integer(i, 0, d.names.length - 1)) &&
        new Set(d.used).size === d.used.length &&
        (d.out === undefined ||
          (Array.isArray(d.out) &&
            d.out.length <= d.names.length &&
            d.out.every((i) => integer(i, 0, d.names.length - 1) && !d.used.includes(i)) &&
            new Set(d.out).size === d.out.length))
      );
    case 'classroom':
      return Array.isArray(d.pins) && d.pins.length <= 24 && d.pins.every(validFavorite);
    case 'qr':
      return (
        modes.includes(d.mode) &&
        str(d.heading, 80) &&
        Array.isArray(d.entries) &&
        d.entries.length <= maxResources &&
        d.entries.every((r) =>
          shape(r, 'title url description type action display showUrl') &&
          str(r.title, 80) && str(r.description, 160) && str(r.display, 80) &&
          types.includes(r.type) && actions.includes(r.action) && bool(r.showUrl) &&
          str(r.url, 512) && !!destination(r.url)
        )
      );
    case 'tuner':
      return (
        (d.buddy === undefined || d.buddy === 'off' || buddyIds.includes(d.buddy)) &&
        (d.view === undefined || TUNER_VIEWS.some((v) => v.value === d.view)) &&
        range(d.a4, LIMITS.a4.min, LIMITS.a4.max) &&
        TUNER_ACCURACIES.some((t) => t.value === d.accuracy) &&
        TRANSPOSITIONS.some((t) => t.value === d.transposition)
      );
    case 'ticket':
      return (
        (d.buddy === undefined || buddyIds.includes(d.buddy)) &&
        Array.isArray(d.parts) &&
        d.parts.every(validTicketPart) &&
        new Set(d.parts.map((part) => part.id)).size === d.parts.length
      );
    case 'noise':
      return integer(d.line, 5, 95) && noiseWaits.includes(d.wait);
    case 'metronome':
      return (
        (d.buddy === undefined || buddyIds.includes(d.buddy)) &&
        integer(d.tempo, LIMITS.tempo.min, LIMITS.tempo.max) &&
        METERS.some((m) => m.value === d.meter) &&
        integer(d.subdivision, 1, 7) &&
        CLICK_SOUNDS.some((s) => s.value === d.clickSound) &&
        integer(d.clickVolume, 0, 100) &&
        bool(d.accent) &&
        (d.accents === undefined ||
          (Array.isArray(d.accents) &&
            d.accents.length > 0 &&
            d.accents.every((beat, i, all) => integer(beat, i ? all[i - 1]! + 1 : 1, beatAccentCount - 1))))
      );
    case 'whiteboard': {
      let count = 0;
      const pen = (p: { ink: number; width: number }) =>
        integer(p.ink, -1, inks.length - 1) && penWidths.includes(p.width);
      return (
        (d.aspect === undefined || range(d.aspect, 0.005, 200)) &&
        (d.spacing === undefined || [0.3, 0.48, 0.7].includes(d.spacing)) &&
        bool(d.staff) &&
        pen(d) &&
        Array.isArray(d.strokes) &&
        d.strokes.length <= maxStrokes &&
        d.strokes.every(
          (s) =>
            shape(
              s,
              s?.stamp !== undefined
                ? 'ink width points stamp down step'
                : s?.mark === undefined
                  ? 'ink width points'
                  : 'ink width points mark',
            ) &&
            pen(s) &&
            Array.isArray(s.points) &&
            (s.stamp === undefined || validStamp(s, d.spacing ?? 0.48)) &&
            (s.mark === undefined ||
              (marks.includes(s.mark) && s.ink >= 0 && (s.mark === 'highlight' || s.points.length === 4))) &&
            s.points.length >= 2 &&
            s.points.length % 2 === 0 &&
            (count += s.points.length / 2) <= maxPoints &&
            s.points.every((n) =>
              d.aspect === undefined ? integer(n, 0, 10000) : integer(n, -10000000, 10000000),
            ),
        )
      );
    }
  }
}
// A retired activity must not make an otherwise readable board inaccessible.
// Never carry unsupported payloads into subsequent downloads or class commands.
export function restoreBoard(raw: unknown): Board {
  const items = (raw as Board)?.items;
  if (Array.isArray(items) && items.length <= maxItems) {
    for (const item of items) {
      const d = item?.data;
      if (d?.kind !== 'classroom' || !Array.isArray(d.pins) || d.pins.length > 24) continue;
      const supported = d.pins.filter(validFavorite);
      if (supported.length !== d.pins.length) {
        d.pins = supported;
        d.needsSetup = true;
      }
    }
  }
  return validate(raw);
}
const validSpots = (spots: object, cast: Buddy[]) =>
  !!spots &&
  typeof spots === 'object' &&
  !Array.isArray(spots) &&
  Object.entries(spots).every(
    ([id, spot]) => cast.includes(id as Buddy) && shape(spot, 'x y' + (spot?.scale === undefined ? '' : ' scale') + (spot?.hidden === true ? ' hidden' : '') + (spot?.auto === true ? ' auto' : '')) &&
      (spot.scale === undefined || range(spot.scale, 0.5, maxBuddyScale)) && range(spot.x, 0, 1) && range(spot.y, 0, 1),
  );
export function validate(raw: unknown): Board {
  const b = raw as Board;
  const error = new Error('This isn’t a valid version 1 board. Your board is unchanged.');
  if (
    !shape(b, 'version items cast locked' + (b?.spots === undefined ? '' : ' spots')) ||
    b.version !== 1 ||
    !bool(b.locked) ||
    !Array.isArray(b.cast) ||
    b.cast.length > buddyIds.length ||
    !b.cast.every((id) => buddyIds.includes(id)) ||
    new Set(b.cast).size !== b.cast.length ||
    (b.spots !== undefined && !validSpots(b.spots, b.cast)) ||
    !Array.isArray(b.items) ||
    b.items.length > maxItems
  )
    throw error;
  const seen = new Set();
  for (const item of b.items) {
    // IndexedDB and JSON imports share this boundary. Only upgrade the exact old shape.
    const old = item?.data as unknown as { kind: string; label: string; url: string };
    if (old?.kind === 'qr' && shape(old, 'kind label url')) {
      if (!str(old.label, 80) || !str(old.url, 512) || (old.url && !destination(old.url))) throw error;
      item.data = { kind: 'qr', mode: 'QR code', heading: '', entries:
        old.url ? [resource(old.label, old.url)] : [] };
    }
    if (
      !shape(item, 'data box' + (item?.pinned === true ? ' pinned' : '') + (item?.compact === true ? ' compact' : '') + (item?.auto === true ? ' auto' : '') + (item?.hidden === true ? ' hidden' : '')) ||
      (item.hidden && item.data?.kind === 'timer' && item.data.since !== 0) ||
      !shape(item.box, 'x y w h') ||
      !valid(item.data)
    )
      throw error;
    const { x, y, w, h } = item.box;
    if (
      !range(x, 0, 1) ||
      !range(y, 0, 1) ||
      !range(w, 0.0001, 1) ||
      !range(h, 0.0001, 1) ||
      x + w > 1.00001 ||
      y + h > 1.00001
    )
      throw error;
    if (tools[item.data.kind].single && seen.has(item.data.kind)) throw error;
    seen.add(item.data.kind);
  }
  return b;
}
