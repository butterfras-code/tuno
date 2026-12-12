import { buildGrid } from '../../../apps/rhythm-craft/art/pixel-engine.ts';

// Each earned level adds a block. Keep the public pixel renderer and puzzle logic.
function blocks(color: string, count: number) {
  return buildGrid(c => {
    for (let i = 0; i < count; i++) {
      const x = 3 + (i % 4) * 11, y = 26 - Math.floor(i / 4) * 9;
      c.rect(x, y, 10, 8, 'K').rect(x + 1, y + 1, 8, 6, color);
    }
  });
}
const levels = (color: string) => Array.from({ length: 6 }, (_, i) => blocks(color, i + 1));
export const houseArtworks = levels('U');
export const foodArtworks = levels('Y');
export const toyArtworks = levels('R');
export const bedArtworks = levels('G');
export const crewBuildFrames = [1, 2, 3, 4].map(n => blocks('T', n));
export const crewCelebrateGrid = blocks('T', 12);
