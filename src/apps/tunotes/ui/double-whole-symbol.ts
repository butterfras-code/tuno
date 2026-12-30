const ns = 'http://www.w3.org/2000/svg';
type Shape = { d: string; stroke?: number };

/** Shapes for one isolated note, including the barred oval breve. */
function noteShapes(rank: number): Shape[] {
  if (rank >= 6) return [
    { d: 'M32 23c20 0 20 23 0 23s-20-23 0-23z M28 27c-6 2-1 17 7 15s0-18-7-15z' },
    ...(rank === 7 ? [{ d: 'M12 21h3v27h-3z M49 21h3v27h-3z' }] : []),
  ];
  return [
    { d: 'M19 49c4-5 14-8 18-3s-1 12-7 14c-10 4-17-2-11-11z' + (rank === 5 ? ' M21 54c0 4 14-3 13-6s-13 2-13 6z' : '') },
    { d: 'M35 50V6h3v45z' },
    ...Array.from({ length: Math.max(0, 4 - rank) }, (_, flag) => ({ d: 'M38 ' + (6 + flag * 9) + 'c1 8 19 12 9 28 3-12-6-14-10-17z' })),
  ];
}
function restShapes(rank: number): Shape[] {
  // A half rest sits on the line. A whole rest hangs below it.
  if (rank >= 5) return [{ d: 'M8 33h48v2H8z' }, { d: rank === 5 ? 'M19 23h26v11H19z' : 'M19 34h26v11H19z' }];
  if (rank === 4) return [{ d: 'M24 6l17 15-8 11 9 10c-8-4-14-4-16 0-2 5 2 11 7 17-12-5-19-13-15-21 3-5 9-6 15-4l-9-10 8-10z' }];
  return [{ d: 'M26 55l15-41M39 20C24 31 18 14 30 14c8 0 10 6 9 6z', stroke: 3 }];
}
function draw(viewBox: string, groups: readonly { at?: number; shapes: readonly Shape[] }[]) {
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('aria-hidden', 'true');
  for (const { at = 0, shapes } of groups) {
    const group = document.createElementNS(ns, 'g');
    if (at) group.setAttribute('transform', 'translate(' + at + ' 0)');
    group.setAttribute('fill', 'currentColor');
    group.setAttribute('fill-rule', 'evenodd');
    for (const { d, stroke } of shapes) {
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', d);
      if (stroke) { path.setAttribute('stroke', 'currentColor'); path.setAttribute('stroke-width', String(stroke)); }
      group.append(path);
    }
    svg.append(group);
  }
  return svg;
}

// Notes take their tile's ink and color. Marking them data-music would put paper over the tile.
export const doubleWholeSymbol = (rank: number, rest = false) =>
  draw('2 4 60 60', [{ shapes: rest ? restShapes(rank) : noteShapes(rank) }]);

/** Two tied notes and the one note they equal, on notation paper. The tie curves away from the stems. */
export function tiedSymbol(rank: number) {
  const y = rank < 6 ? 64 : 50;
  const svg = draw('10 2 176 74', [
    { shapes: noteShapes(rank) }, { at: 50, shapes: noteShapes(rank) },
    { shapes: [{ d: `M29 ${y}Q53 ${y + 14} 77 ${y}Q53 ${y + 8} 29 ${y}Z` }, { d: 'M115 32h12v4h-12zM115 41h12v4h-12z' }] },
    { at: 125, shapes: noteShapes(rank + 1) },
  ]);
  svg.setAttribute('data-music', 'symbol');
  return svg;
}
