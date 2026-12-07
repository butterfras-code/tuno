import { note } from '../../music/measure.ts';
import type { WrittenType } from '../../music/written.ts';
import { renderRhythmSymbol } from '../rhythm-walk/shared/notation.ts';
import type { PieceCategory, PieceKey } from './model.ts';
import { pieceCategory } from './model.ts';

export interface PieceMeta {
  readonly key: PieceKey;
  readonly label: string;
  readonly shortLabel: string;
  readonly category: PieceCategory;
  readonly hint: string;
}

const metaTable: Record<PieceKey, Omit<PieceMeta, 'key' | 'category'>> = {
  'note:whole': { label: 'Whole Note', shortLabel: 'Whole', hint: 'Place on Beat 1 of an empty measure' },
  'note:half': { label: 'Half Note', shortLabel: 'Half', hint: 'Place in a valid beat slot' },
  'note:quarter': { label: 'Quarter Note', shortLabel: 'Quarter', hint: 'Place in a valid beat slot' },
  'note:eighth': { label: 'Eighth Note', shortLabel: 'Eighth', hint: 'Place in a valid rhythmic slot' },
  'note:16th': { label: 'Sixteenth Note', shortLabel: '16th', hint: 'Place in a valid sixteenth slot' },
  'rest:whole': { label: 'Whole Rest', shortLabel: 'W. Rest', hint: 'Place on Beat 1 of an empty measure' },
  'rest:half': { label: 'Half Rest', shortLabel: 'H. Rest', hint: 'Place in a valid beat slot' },
  'rest:quarter': { label: 'Quarter Rest', shortLabel: 'Q. Rest', hint: 'Place in a valid beat slot' },
  'rest:eighth': { label: 'Eighth Rest', shortLabel: '8th Rest', hint: 'Place in a valid rhythmic slot' },
  'rest:16th': { label: 'Sixteenth Rest', shortLabel: '16th Rest', hint: 'Place in a valid sixteenth slot' },
  'mod:dot': { label: 'Augmentation Dot', shortLabel: 'Dot', hint: 'Attach to a placed note (+½ duration)' },
  'mod:tie': { label: 'Tie', shortLabel: 'Tie', hint: 'Connect two adjacent placed notes' },
  'dyn:p': { label: 'Piano (p)', shortLabel: 'p', hint: 'Attach soft dynamic (p) to a placed note' },
  'dyn:mp': { label: 'Mezzo-piano (mp)', shortLabel: 'mp', hint: 'Attach medium-soft dynamic (mp) to a placed note' },
  'dyn:mf': { label: 'Mezzo-forte (mf)', shortLabel: 'mf', hint: 'Attach medium-loud dynamic (mf) to a placed note' },
  'dyn:f': { label: 'Forte (f)', shortLabel: 'f', hint: 'Attach loud dynamic (f) to a placed note' },
  'art:accent': { label: 'Accent (>)', shortLabel: 'Accent', hint: 'Attach an accent (>) to a placed note' },
  'art:staccato': { label: 'Staccato (·)', shortLabel: 'Staccato', hint: 'Attach a staccato mark to a placed note' },
};

export function pieceMetadata(key: PieceKey): PieceMeta {
  return {
    key,
    category: pieceCategory(key),
    ...metaTable[key],
  };
}

const ns = 'http://www.w3.org/2000/svg';

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(ns, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

/** Render crisp notation icon for any Rhythm Craft palette or workspace piece. */
export function renderPieceIcon(key: PieceKey): SVGSVGElement {
  if (key.startsWith('note:') || key.startsWith('rest:')) {
    const [kind, type] = key.split(':') as ['note' | 'rest', WrittenType];
    return renderRhythmSymbol(note(type, { kind })) as SVGSVGElement;
  }

  const svg = svgEl('svg', {
    viewBox: '0 0 56 48',
    class: 'rhythm-symbol-preview rc-custom-symbol',
    'aria-hidden': 'true',
    focusable: 'false',
  });

  if (key === 'mod:dot') {
    svg.append(
      svgEl('ellipse', {
        cx: 20,
        cy: 26,
        rx: 10,
        ry: 7,
        transform: 'rotate(-20 20 26)',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': 2,
        opacity: '0.35',
      }),
      svgEl('circle', { cx: 39, cy: 25, r: 5, fill: 'currentColor' }),
    );
    return svg;
  }

  if (key === 'mod:tie') {
    svg.append(
      svgEl('ellipse', {
        cx: 13,
        cy: 16,
        rx: 7,
        ry: 5,
        transform: 'rotate(-18 13 16)',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': 2,
        opacity: '0.38',
      }),
      svgEl('ellipse', {
        cx: 43,
        cy: 16,
        rx: 7,
        ry: 5,
        transform: 'rotate(-18 43 16)',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': 2,
        opacity: '0.38',
      }),
      svgEl('path', {
        d: 'M 14 27 C 21 38 35 38 42 27 C 35 34 21 34 14 27 Z',
        fill: 'currentColor',
        stroke: 'currentColor',
        'stroke-width': 1.2,
      }),
    );
    return svg;
  }

  if (key === 'art:accent') {
    svg.append(
      svgEl('path', {
        d: 'M 15 11 L 41 18 L 15 25',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': 4,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      }),
      svgEl('ellipse', {
        cx: 28,
        cy: 36,
        rx: 8,
        ry: 5.5,
        transform: 'rotate(-18 28 36)',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': 2,
        opacity: '0.35',
      }),
    );
    return svg;
  }

  if (key === 'art:staccato') {
    svg.append(
      svgEl('ellipse', {
        cx: 28,
        cy: 17,
        rx: 8.5,
        ry: 6,
        transform: 'rotate(-18 28 17)',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': 2,
        opacity: '0.35',
      }),
      svgEl('circle', { cx: 28, cy: 33, r: 4.5, fill: 'currentColor' }),
    );
    return svg;
  }

  const dyn = key.slice(4);
  const text = svgEl('text', {
    x: 28,
    y: 33,
    'text-anchor': 'middle',
    'font-family': 'Georgia, serif',
    'font-style': 'italic',
    'font-weight': 'bold',
    'font-size': dyn.length > 1 ? 26 : 30,
    fill: 'currentColor',
  });
  text.textContent = dyn;
  svg.append(text);
  return svg;
}
