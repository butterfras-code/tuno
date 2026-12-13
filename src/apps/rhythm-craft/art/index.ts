import type { CraftPathId } from '../crafting.ts';
import { bedArtworks } from '../../../official/apps/rhythm-craft/art/bed.ts';
import { crewBuildFrames, crewCelebrateGrid } from '../../../official/apps/rhythm-craft/art/crew.ts';
import { foodArtworks } from '../../../official/apps/rhythm-craft/art/food.ts';
import { houseArtworks } from '../../../official/apps/rhythm-craft/art/house.ts';
import { createPixelSvg, type PixelGrid } from './pixel-engine.ts';
import { toyArtworks } from '../../../official/apps/rhythm-craft/art/toy.ts';

export { crewBuildFrames, crewCelebrateGrid };

export const itemArtworkGrids: Readonly<Record<CraftPathId, readonly PixelGrid[]>> = {
  house: houseArtworks,
  toy: toyArtworks,
  food: foodArtworks,
  bed: bedArtworks,
};

const svgCache = new Map<string, SVGSVGElement>();

function renderCachedSvg(cacheKey: string, grid: PixelGrid): SVGSVGElement {
  let template = svgCache.get(cacheKey);
  if (!template) {
    template = createPixelSvg(grid);
    svgCache.set(cacheKey, template);
  }
  return template.cloneNode(true) as SVGSVGElement;
}

export function getItemPixelGrid(pathId: CraftPathId, level: number): PixelGrid {
  const levels = itemArtworkGrids[pathId];
  const clamped = Math.max(0, Math.min(levels.length - 1, Math.trunc(level)));
  return levels[clamped]!;
}

export function renderItemArtwork(pathId: CraftPathId, level: number): SVGSVGElement {
  const levels = itemArtworkGrids[pathId];
  const clamped = Math.max(0, Math.min(levels.length - 1, Math.trunc(level)));
  return renderCachedSvg(`${pathId}:${clamped}`, levels[clamped]!);
}

export function renderCrewBuildFrame(frameIndex: number): SVGSVGElement {
  const idx = ((Math.trunc(frameIndex) % crewBuildFrames.length) + crewBuildFrames.length) % crewBuildFrames.length;
  return renderCachedSvg(`crew-build:${idx}`, crewBuildFrames[idx]!);
}

export function renderCrewCelebrateStrip(): SVGSVGElement {
  return renderCachedSvg('crew-celebrate', crewCelebrateGrid);
}
