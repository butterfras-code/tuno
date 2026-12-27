/** Where things go in the Tuner's stage. Both views share it, so switching moves only the gauge. */
export type Layout = 'wide' | 'tall' | 'small';
export interface Room {
  w: number; h: number;
  wide: boolean;
  /** Tall enough on a phone for the hint to go under the note. */
  roomy: boolean;
  /** Wide but very low, like a phone on its side. */
  short: boolean;
  layout: Layout;
  /** The words start here and have this much width. */
  left: number; column: number;
  /** Top of the gauge, and of the treat bar under it on a phone. */
  top: number; holdTop: number;
  /** The gauge's left edge and width. */
  x: number; width: number;
}
export function roomFor(w: number, h: number): Room {
  const wide = w > 620 && w / h > 1.7, roomy = !wide && h >= 350, short = wide && h < 280;
  const left = wide ? 46 : 16, column = wide ? Math.min(330, w * .32) : w - 32;
  return {
    w, h, wide, roomy, short, left, column, layout: wide ? 'wide' : roomy ? 'tall' : 'small',
    holdTop: h - (wide ? short ? 40 : 66 : 47),
    top: wide ? 0 : roomy ? h * .275 : h * .215,
    x: wide ? left + column + 24 : 0, width: wide ? w - left - column - 24 : w,
  };
}

/**
 * How much to enlarge the stage for a panel of this size. The stage is laid out for a laptop or a phone, so a
 * projector shows that drawing bigger and the smallest panel shows it a little smaller.
 */
export function stageScale(w: number, h: number) {
  const wide = w / h > 1.7;
  const grow = wide ? Math.min(w / 1150, h / 500) : Math.min(w / 430, h / 560);
  const shrink = wide ? Math.min(w / 640, h / 200) : Math.min(w / 300, h / 236);
  return Math.max(1, grow) * Math.min(1, shrink);
}

/** What changes only when the player changes something. A gauge redraws its fixed parts for these. */
export interface Setting {
  enter: number; leave: number;
  /** Cents from the note's center. */
  target: number;
  moving: boolean;
}
/** What changes with the sound. */
export interface Sound {
  /** True cents from the note's center, or null with no pitch. */
  cents: number | null;
  tuned: boolean;
  mode: 'asleep' | 'quiet' | 'live';
}
export interface Grip { x: number; y: number; at(x: number, y: number): number }

export const n = (value: number) => +value.toFixed(1);
export const clamp = (value: number, low = -50, high = 50) => Math.max(low, Math.min(high, value));
export const signed = (value: number) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value)}`;
export const place = (x: number, y: number, scale: number, art: string, more = '') =>
  `<g transform="translate(${n(x)} ${n(y)}) scale(${+scale.toFixed(3)})"${more}>${art}</g>`;

let pen: CanvasRenderingContext2D | null | undefined;
export function textWidth(text: string, size: number, weight = 900, tracking = 0) {
  pen ??= document.createElement('canvas').getContext('2d');
  if (!pen) return text.length * size * .6;
  pen.font = `${weight} ${size}px Nunito, sans-serif`;
  return pen.measureText(text).width + tracking * size * text.length;
}
export function label(x: number, y: number, size: number, text: string, { anchor = 'middle', weight = 800, name = '' } = {}) {
  return `<text x="${n(x)}" y="${n(y)}" text-anchor="${anchor}" font-size="${n(size)}" font-weight="${weight}"${name && ` class="${name}"`}>${text}</text>`;
}
/** The number the house wears. */
export function plate(x: number, y: number, size: number, { target, moving }: Setting) {
  const text = signed(target), h = size * 1.64, w = Math.max(h, textWidth(text, size + 1, 1000) + size * .8);
  return `<rect class="tuner-plate" x="${n(x - w / 2)}" y="${n(y - h / 2)}" width="${n(w)}" height="${n(h)}" rx="${n(h / 2)}"${moving ? ' data-moving' : ''}/>` +
    label(x, y + size * .37, size + 1, text, { weight: 1000, name: 'tuner-on-face' });
}
/** The gold marker: a paw while looking, a check mark in tune. */
export const marker = (name: string, radius: number, print: string, turn = 0) =>
  `<g class="${name}"><circle class="tuner-coin-edge" cy="${n(radius * .13)}" r="${radius}"/><circle class="tuner-coin" r="${radius}"/><g class="tuner-coin-paw" transform="rotate(${turn}) scale(${+(radius / 27).toFixed(2)})">${print}</g><path class="tuner-coin-check" transform="scale(${+(radius / 31).toFixed(2)})" d="M-12 1L-4 10L13-9"/></g>`;
