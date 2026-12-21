import { CLICK_SOUNDS, type ClickSound } from '../music/click-sounds.ts';
import {
  METERS,
  TRANSPOSITIONS,
  TUNER_ACCURACIES,
  type TunerAccuracy,
  LIMITS,
  type Meter,
} from '../music/tool-options.ts';
import { buddies, type Buddy } from '../shared/theme/buddy.ts';

export const inks = ['#183530', '#b43146', '#1267bd', '#7b439c', '#d37609'];
export type Stroke = { ink: number; width: number; points: number[] };
export type Content =
  | { kind: 'timer'; duration: number; elapsed: number; since: number; up: boolean; bell: boolean }
  | {
      kind: 'announcement';
      text: string;
      bold: boolean;
      italic: boolean;
      align: 'left' | 'center' | 'right';
      size: number;
    }
  | { kind: 'picker'; names: string[]; used: number[]; avoid: boolean }
  | { kind: 'qr'; label: string; url: string }
  | { kind: 'whiteboard'; strokes: Stroke[]; staff: boolean; width: number; ink: number }
  | {
      kind: 'metronome';
      tempo: number;
      meter: Meter;
      subdivision: number;
      clickSound: ClickSound;
      clickVolume: number;
      accent: boolean;
    }
  | { kind: 'tuner'; a4: number; transposition: number; accuracy: TunerAccuracy };
export type Kind = Content['kind'];
export type Of<K extends Kind> = Extract<Content, { kind: K }>;
export type Rect = { x: number; y: number; w: number; h: number };
export type Item = { box: Rect; data: Content };
export type Board = { version: 1; locked: boolean; cast: Buddy[]; items: Item[] };
export const fresh = (): Board => ({ version: 1, locked: false, cast: ['Uno', 'Percy'], items: [] });
type Tool<K extends Kind> = {
  name: string;
  width: number;
  height: number;
  minW: number;
  minH: number;
  single?: boolean;
  initial: () => Of<K>;
};
export const tools: { [K in Kind]: Tool<K> } = {
  announcement: {
    name: 'Announcement',
    width: 0.42,
    height: 0.45,
    minW: 240,
    minH: 155,
    initial: () => ({ kind: 'announcement', text: '', align: 'center', size: 0, bold: true, italic: false }),
  },
  timer: {
    name: 'Timer',
    width: 0.26,
    height: 0.45,
    minW: 265,
    minH: 218,
    initial: () => ({ kind: 'timer', duration: 120000, elapsed: 0, since: 0, up: false, bell: false }),
  },
  metronome: {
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
    name: 'Tuner',
    width: 0.28,
    height: 0.46,
    minW: 260,
    minH: 212,
    single: true,
    initial: () => ({ kind: 'tuner', a4: 440, transposition: 0, accuracy: 'beginner' }),
  },
  whiteboard: {
    name: 'Whiteboard',
    width: 0.44,
    height: 0.5,
    minW: 290,
    minH: 218,
    initial: () => ({ kind: 'whiteboard', staff: false, strokes: [], width: 5, ink: 0 }),
  },
  picker: {
    name: 'Name picker',
    width: 0.26,
    height: 0.45,
    minW: 246,
    minH: 184,
    initial: () => ({ kind: 'picker', names: [], used: [], avoid: true }),
  },
  qr: {
    name: 'Link & QR',
    width: 0.21,
    height: 0.49,
    minW: 205,
    minH: 230,
    initial: () => ({ kind: 'qr', url: '', label: '' }),
  },
};
export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
// Fractions are never rewritten by a viewport change. Only a deliberate edit
// commits a new rectangle, so a round trip through a phone is lossless.
export function fit({ box, data }: Item, W: number, H: number): Rect {
  const t = tools[data.kind],
    w = clamp(box.w * W, t.minW, W),
    h = clamp(box.h * H, t.minH, H);
  return { x: clamp(box.x * W, 0, W - w), y: clamp(box.y * H, 0, H - h), w, h };
}
export const relative = ({ x, y, w, h }: Rect, W: number, H: number) => ({
  x: x / W,
  y: y / H,
  w: w / W,
  h: h / H,
});
// Preserve deliberate overlaps. Where a minimum size introduces a new one,
// use adjacent free space if available. Never persist this temporary shift.
export function layout(items: Item[], W: number, H: number) {
  const result = new Map<Item, Rect>();
  const sorted = items.slice().sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x);
  for (const item of sorted) {
    const r = fit(item, W, H);
    for (const [other, p] of result) {
      const a = other.box,
        b = item.box;
      if (r.x >= p.x + p.w || r.x + r.w <= p.x || r.y >= p.y + p.h || r.y + r.h <= p.y) continue;
      if (a.x + a.w <= b.x && p.x + p.w + 8 + r.w <= W) r.x = p.x + p.w + 8;
      else if (a.y + a.h <= b.y && p.y + p.h + 8 + r.h <= H) r.y = p.y + p.h + 8;
    }
    result.set(item, r);
  }
  return result;
}
export function place(items: Item[], kind: Kind, W: number, H: number): Item {
  const t = tools[kind],
    item = { data: t.initial(), box: { x: 0, y: 0, w: t.width, h: t.height } };
  const { w, h } = fit(item, W, H),
    others = items.map((i) => fit(i, W, H));
  let best = Infinity;
  for (const top of [0, ...others.map((r) => r.y + r.h + 12), H - h]) {
    for (const left of [0, ...others.map((r) => r.x + r.w + 12), W - w]) {
      const x = clamp(left, 0, W - w),
        y = clamp(top, 0, H - h);
      const overlap = others.reduce(
        (total, r) =>
          total +
          Math.max(0, Math.min(x + w, r.x + r.w + 8) - Math.max(x, r.x - 8)) *
            Math.max(0, Math.min(y + h, r.y + r.h + 8) - Math.max(y, r.y - 8)),
        0,
      );
      if (overlap < best) {
        best = overlap;
        item.box = relative({ x, y, w, h }, W, H);
      }
    }
  }
  return item;
}
export const elapsed = (t: Of<'timer'>, now = Date.now()) => t.elapsed + (t.since ? Math.max(0, now - t.since) : 0);
export function nextClass(board: Board) {
  for (const { data: d } of board.items) {
    if (d.kind === 'timer') d.since = d.elapsed = 0;
    if (d.kind === 'picker') d.used = [];
    if (d.kind === 'whiteboard') d.strokes = [];
  }
}
export function portable(board: Board, include: boolean): Board {
  const copy = structuredClone(board);
  for (const { data: d } of copy.items) {
    if (d.kind === 'picker' && !include) {
      d.names = [];
      d.used = [];
    }
    if (d.kind === 'timer') {
      d.elapsed = elapsed(d);
      d.since = 0;
    }
  }
  return copy;
}
export function destination(value: string) {
  if (value.length > 512 || !/^https:\/\/[^/]/i.test(value) || /[\s\\]/.test(value)) return '';
  try {
    const url = new URL(value);
    return url.hostname && !url.username && !url.password && url.href.length <= 512 ? url.href : '';
  } catch {
    return '';
  }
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
function valid(d: Content) {
  if (
    !d ||
    typeof d.kind !== 'string' ||
    !Object.hasOwn(tools, d.kind) ||
    !shape(d, Object.keys(tools[d.kind].initial()).join(' '))
  )
    return false;
  switch (d.kind) {
    case 'announcement':
      return (
        str(d.text, 4000) &&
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
        bool(d.up) &&
        bool(d.bell)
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
        new Set(d.used).size === d.used.length
      );
    case 'qr':
      return str(d.label, 80) && str(d.url, 512) && (!d.url || !!destination(d.url));
    case 'tuner':
      return (
        range(d.a4, LIMITS.a4.min, LIMITS.a4.max) &&
        TUNER_ACCURACIES.some((t) => t.value === d.accuracy) &&
        TRANSPOSITIONS.some((t) => t.value === d.transposition)
      );
    case 'metronome':
      return (
        integer(d.tempo, LIMITS.tempo.min, LIMITS.tempo.max) &&
        METERS.some((m) => m.value === d.meter) &&
        integer(d.subdivision, 1, 7) &&
        CLICK_SOUNDS.some((s) => s.value === d.clickSound) &&
        integer(d.clickVolume, 0, 100) &&
        bool(d.accent)
      );
    case 'whiteboard': {
      let count = 0;
      const pen = (p: { ink: number; width: number }) =>
        integer(p.ink, -1, inks.length - 1) && [3, 5, 10, 18].includes(p.width);
      return (
        bool(d.staff) &&
        pen(d) &&
        Array.isArray(d.strokes) &&
        d.strokes.length <= maxStrokes &&
        d.strokes.every(
          (s) =>
            shape(s, 'ink width points') &&
            pen(s) &&
            Array.isArray(s.points) &&
            s.points.length >= 2 &&
            s.points.length % 2 === 0 &&
            (count += s.points.length / 2) <= maxPoints &&
            s.points.every((n) => integer(n, 0, 10000)),
        )
      );
    }
  }
}
export function validate(raw: unknown): Board {
  const b = raw as Board;
  const error = new Error('This isn’t a valid version 1 board. Your board is unchanged.');
  if (
    !shape(b, 'version items cast locked') ||
    b.version !== 1 ||
    !bool(b.locked) ||
    !Array.isArray(b.cast) ||
    b.cast.length > buddies.length ||
    !b.cast.every((id) => buddies.includes(id)) ||
    new Set(b.cast).size !== b.cast.length ||
    !Array.isArray(b.items) ||
    b.items.length > maxItems
  )
    throw error;
  const seen = new Set();
  for (const item of b.items) {
    if (!shape(item, 'data box') || !shape(item.box, 'x y w h') || !valid(item.data)) throw error;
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
