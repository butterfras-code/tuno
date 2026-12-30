// Draw isolated notes at a consistent optical size, including the barred oval breve.
// They take their tile's ink and color. Marking them data-music would put paper over the tile.
export function doubleWholeSymbol(rank: number, rest = false) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '2 4 60 60');
  svg.setAttribute('aria-hidden', 'true');
  function path(d: string) {
    const shape = document.createElementNS(ns, 'path');
    shape.setAttribute('d', d);
    shape.setAttribute('fill', 'currentColor');
    shape.setAttribute('fill-rule', 'evenodd');
    svg.append(shape);
  }
  if (rest && (rank === 5 || rank === 6)) {
    // A half rest sits on the line. A whole rest hangs below it.
    path('M8 33h48v2H8z');
    path(rank === 5 ? 'M19 23h26v11H19z' : 'M19 34h26v11H19z');
  } else if (rest) {
    path('M24 6l17 15-8 11 9 10c-8-4-14-4-16 0-2 5 2 11 7 17-12-5-19-13-15-21 3-5 9-6 15-4l-9-10 8-10z');
  } else if (rank >= 6) {
    path('M32 23c20 0 20 23 0 23s-20-23 0-23z M28 27c-6 2-1 17 7 15s0-18-7-15z');
    if (rank === 7) path('M12 21h3v27h-3z M49 21h3v27h-3z');
  } else {
    path('M19 49c4-5 14-8 18-3s-1 12-7 14c-10 4-17-2-11-11z' +
      (rank === 5 ? ' M21 54c0 4 14-3 13-6s-13 2-13 6z' : ''));
    path('M35 50V6h3v45z');
    for (let flag = 0; flag < 4 - rank; flag++) {
      path('M38 ' + (6 + flag * 9) + 'c1 8 19 12 9 28 3-12-6-14-10-17z');
    }
  }
  return svg;
}
