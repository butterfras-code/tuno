import type { CraftPathId } from '../crafting.ts';
import { bedArtworks } from './bed.ts';
import { foodArtworks } from './food.ts';
import { houseArtworks } from './house.ts';
import { createPixelSvg, type PixelGrid } from './pixel-engine.ts';
import { toyArtworks } from './toy.ts';

export const itemArtworkGrids: Readonly<Record<CraftPathId, readonly PixelGrid[]>> = {
  house: houseArtworks,
  toy: toyArtworks,
  food: foodArtworks,
  bed: bedArtworks,
};

const svgCache = new Map<string, SVGSVGElement>();

export function getItemPixelGrid(pathId: CraftPathId, level: number): PixelGrid {
  const levels = itemArtworkGrids[pathId];
  const clamped = Math.max(0, Math.min(levels.length - 1, Math.trunc(level)));
  return levels[clamped]!;
}

export function renderItemArtwork(pathId: CraftPathId, level: number): SVGSVGElement {
  const levels = itemArtworkGrids[pathId];
  const clamped = Math.max(0, Math.min(levels.length - 1, Math.trunc(level)));
  const cacheKey = `${pathId}:${clamped}`;
  let template = svgCache.get(cacheKey);
  if (!template) {
    template = createPixelSvg(levels[clamped]!);
    svgCache.set(cacheKey, template);
  }
  return template.cloneNode(true) as SVGSVGElement;
}
