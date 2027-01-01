import type { Buddy } from '../../theme/buddy.ts';
import type { ThemeId } from '../../theme/registry.ts';

function tile(symbol: string, fill: string) {
  const drawing = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 100">
    <circle cx="60" cy="50" r="45" fill="${fill}"/>
    <text x="60" y="66" fill="#14334a" font-family="sans-serif" font-weight="bold" font-size="46" text-anchor="middle">${symbol}</text>
  </svg>`;
  return 'data:image/svg+xml,' + encodeURIComponent(drawing);
}

const symbols = {
  'note-sheet': '♪', 'rhythm-sheet': '♫', 'staff-sheet': '≡', 'color-sheet': '✎',
  zoomies: '⚑', memory: '↻', 'hot-dog': '→', 'yard-guard': '◇', 'double-whole': '+',
  'yard-sweeper': '?', 'rhythm-craft': '▦', 'fingering-explorer': '♩',
};
export type Badge = keyof typeof symbols;
export function arcadeBadge(game: Badge, _theme: ThemeId, _face?: string) {
  return tile(symbols[game], '#ffc45c');
}
export const illustrations = ([
  ['tune', 'A', '#83d6cc'], ['notes', '♫', '#ffc45c'],
  ['rhythm', '4/4', '#b9baf6'], ['arcade', '▶', '#ffa78e'],
] as const).map(([id, symbol, fill]) => ({ id, source: (_compact: boolean, _theme: ThemeId, _id?: Buddy) => tile(symbol, fill) }));

export function mountLandscape(header: HTMLElement) {
  header.classList.add('community-heading');
}

export function homeDisplay(_id: Buddy, original: string) { return original; }

export function resourceArt(_theme: ThemeId, _id?: Buddy) {
  return tile('♫', '#83d6cc');
}
