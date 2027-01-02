import type { CountingPreferences } from '../../music/counting/preferences.ts';

const text = (value: string, x: number, y: number, size: number) => `<text x="${x}" y="${y}" font-size="${size}" font-weight="700" text-anchor="middle">${value}</text>`;

/** What Rest or Connect writes, in the chosen counting style. The counts are always 1 and 2, whatever is selected. */
export function markPicture(control: 'restMarked' | 'durationIndicated', prefs: CountingPreferences): SVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const wide = control === 'durationIndicated' ? 62 : 36;
  for (const [key, value] of Object.entries({ viewBox: `0 0 ${wide} 32`, width: wide, height: 32, class: 'mark-picture', fill: 'currentColor', 'aria-hidden': 'true' })) svg.setAttribute(key, String(value));
  if (control === 'restMarked') {
    // Rests left blank have no count to mark. A faint rest says so.
    if (!prefs.includeRests) { svg.dataset.mark = 'blank'; svg.innerHTML = '<path d="m15 4 7 7q-5 4 1 10-9-2-5 5-9-7 0-8l-5-5q4-4 2-9Z" opacity=".4"/>'; }
    else if (prefs.restAppearance === 'slashes') { svg.dataset.mark = 'slashes'; svg.innerHTML = text('1', 18, 22, 20) + '<path d="M9 26 27 4" stroke="currentColor" stroke-width="2"/>'; }
    else { svg.dataset.mark = 'parentheses'; svg.innerHTML = text('(', 7, 21, 20) + text('1', 18, 22, 20) + text(')', 29, 21, 20); }
    return svg;
  }
  const { internalAppearance: held, linePlacement: place, showDurationLine: line } = prefs;
  const second = held === 'raised' ? 15 : held === 'lowered' ? 26 : 22;
  svg.dataset.mark = `${held} ${line ? place : 'no-line'}`;
  svg.innerHTML = text('1', 10, 22, 19) + text('2', 51, second, held === 'unchanged' ? 19 : 15)
    + (line ? place === 'beside' ? '<path d="M19 16H43" stroke="currentColor" stroke-width="2"/>' : `<path d="M6 ${place === 'above' ? 2 : 31}H56" stroke="currentColor" stroke-width="2"/>` : '');
  return svg;
}
