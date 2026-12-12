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

// Match the workshop stage and celebration strip used by the upgrade dialog.
export const crewBuildFrames = [1, 2, 3, 4].map(count => buildGrid(c => {
  for (let i = 0; i < count; i++) c.rect(5 + i * 14, 12, 12, 12, 'G');
}, 64, 36));
export const crewCelebrateGrid = buildGrid(c => {
  for (let i = 0; i < 8; i++) c.rect(1 + i * 8, i % 2 ? 7 : 3, 6, 6, i % 2 ? 'Y' : 'U');
}, 64, 16);
