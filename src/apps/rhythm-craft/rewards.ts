import type { MaterialCounts } from './model.ts';

export type MaterialId = keyof MaterialCounts;

export interface MaterialMeta {
  readonly id: MaterialId;
  readonly label: string;
  readonly sourceLabel: string;
  readonly accent: string;
}

export const materialCatalog: readonly MaterialMeta[] = [
  { id: 'structure', label: 'Structure', sourceLabel: 'Notes', accent: '#397A78' },
  { id: 'detail', label: 'Detail', sourceLabel: 'Rests', accent: '#73556F' },
  { id: 'connectors', label: 'Connectors', sourceLabel: 'Dots & ties', accent: '#C88F28' },
  { id: 'decor', label: 'Decor', sourceLabel: 'Dynamics & articulations', accent: '#99482D' },
];

export function zeroMaterials(): MaterialCounts {
  return { structure: 0, detail: 0, connectors: 0, decor: 0 };
}

export function addMaterials(a: MaterialCounts, b: MaterialCounts): MaterialCounts {
  return {
    structure: a.structure + b.structure,
    detail: a.detail + b.detail,
    connectors: a.connectors + b.connectors,
    decor: a.decor + b.decor,
  };
}

const materialsStorageKey = 'tuno:rhythm-craft:materials';

function nonNegativeInt(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : 0;
}

export function loadMaterials(): MaterialCounts {
  try {
    const raw = localStorage.getItem(materialsStorageKey);
    if (!raw) return zeroMaterials();
    const parsed = JSON.parse(raw) as Partial<MaterialCounts>;
    return {
      structure: nonNegativeInt(parsed.structure),
      detail: nonNegativeInt(parsed.detail),
      connectors: nonNegativeInt(parsed.connectors),
      decor: nonNegativeInt(parsed.decor),
    };
  } catch {
    return zeroMaterials();
  }
}

export function saveMaterials(counts: MaterialCounts): void {
  try {
    localStorage.setItem(materialsStorageKey, JSON.stringify(counts));
  } catch {
    /* Memory-only session when storage is blocked. */
  }
}

const ns = 'http://www.w3.org/2000/svg';

function rect(x: number, y: number, width: number, height: number, fill: string): SVGRectElement {
  const r = document.createElementNS(ns, 'rect');
  r.setAttribute('x', String(x));
  r.setAttribute('y', String(y));
  r.setAttribute('width', String(width));
  r.setAttribute('height', String(height));
  r.setAttribute('fill', fill);
  return r;
}

/** 16×16 pixel-art material icon matching the 8-bit construction theme. */
export function renderMaterialIcon(id: MaterialId): SVGSVGElement {
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('rc-material-icon');

  if (id === 'structure') {
    // Timber / brick construction block
    svg.append(
      rect(1, 3, 14, 10, '#397A78'),
      rect(2, 4, 12, 2, '#74ACA7'),
      rect(2, 7, 5, 2, '#F4EFE7'),
      rect(9, 7, 5, 2, '#F4EFE7'),
      rect(2, 10, 12, 2, '#2B5E5C'),
    );
  } else if (id === 'detail') {
    // Blueprint window / chisel frame block
    svg.append(
      rect(2, 2, 12, 12, '#73556F'),
      rect(4, 4, 8, 8, '#EDE3EB'),
      rect(5, 5, 2, 6, '#73556F'),
      rect(9, 5, 2, 6, '#73556F'),
    );
  } else if (id === 'connectors') {
    // Golden clamp / bracket bolt
    svg.append(
      rect(2, 5, 12, 6, '#C88F28'),
      rect(3, 6, 10, 4, '#F2C14E'),
      rect(4, 7, 2, 2, '#342F2D'),
      rect(10, 7, 2, 2, '#342F2D'),
      rect(6, 7, 4, 2, '#FCE28B'),
    );
  } else {
    // Pixel star pennant / decor tile
    svg.append(
      rect(2, 2, 12, 12, '#99482D'),
      rect(3, 3, 10, 10, '#FCE28B'),
      rect(7, 4, 2, 8, '#99482D'),
      rect(4, 7, 8, 2, '#99482D'),
      rect(6, 6, 4, 4, '#F2C14E'),
    );
  }
  return svg;
}
