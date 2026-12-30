import { el } from '../../../shared/ui/components.ts';
import { treat } from '../../../official/ui/tuner-art.ts';
import type { Fraction } from '../../../music/fraction.ts';
import { asMusic, beatsLabel, type BoardLayout } from '../engine/double-whole.ts';

/** Room for nearly every game: totals rarely pass 30 beats on the small board or 72 on the large one. */
const rooms = { 3: { across: 3, down: 11 }, 4: { across: 4, down: 18 } } as const;
/** The art is centered on its origin and about this size in both editions. */
const art = { width: 126, height: 72 };

/** Treats stacked from the bottom, always in the same places. */
function heap(id: string, width: number, height: number, across: number, down: number) {
  // Treats overlap their neighbors and lean every way, so they heap up.
  const gap = width / across, size = gap * 1.5, tall = size * art.height / art.width, step = (height - tall * 1.05) / (down - 1);
  const spots = Array.from({ length: across * down }, (_, i) => {
    const row = Math.floor(i / across), col = i % across;
    // Each row fills from the middle out, and every other row is shifted.
    const place = (across - 1) / 2 + (col % 2 ? 1 : -1) * Math.ceil(col / 2) - (across % 2 ? 0 : .5);
    const x = (place + .5 + (row % 2 ? .13 : -.13)) * gap, y = height - tall * .55 - row * step - (i * 7 % 5 - 2) * step * .1;
    return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${i * 29 % 71 - 35}) scale(${(size / art.width).toFixed(3)})"><use href="#${id}"/></g>`;
  });
  return { markup: `<svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><defs><g id="${id}">${treat()}</g></defs>${spots.join('')}</svg>` };
}

/**
 * Uno's stash: one treat for each beat on the board, and part of one for part of a beat.
 * It only shows the score. It is an open pit without a rest in it, so it does not look like a hole to fill.
 */
export function treatStash() {
  const node = el('div', 'dw-stash');
  node.setAttribute('role', 'img');
  const pit = el('span', 'dw-pit');
  const score = el('strong', 'dw-score');
  node.append(pit, score);
  /** The same total as measures and playing time. Small screens have room for it only when the game is over. */
  const music = el('p', 'dw-music');
  let shape: { layout: BoardLayout; heaps: { spots: SVGUseElement[]; each: number }[] } | undefined;
  function build(layout: BoardLayout) {
    const { across, down } = rooms[layout];
    const large = heap('dw-treat', 88, 184, across, down);
    // Small screens show how full the stash is, not each beat.
    const small = heap('dw-treat-small', 52, 30, 3, 4);
    pit.innerHTML = large.markup + small.markup;
    shape = { layout, heaps: [{ ...large, each: 1 }, { ...small, each: across * down / 12 }].map(({ each }, i) => ({
      each, spots: Array.from(pit.children[i]!.querySelectorAll<SVGUseElement>('use')),
    })) };
    return shape.heaps;
  }
  return {
    node, music,
    show(beats: Fraction, layout: BoardLayout, best: Fraction, over: boolean) {
      const heaps = shape?.layout === layout ? shape.heaps : build(layout);
      for (const { spots, each } of heaps) spots.forEach((spot, i) => {
        const part = Math.min(1, Math.max(0, beats[0] / beats[1] / each - i));
        spot.parentElement!.classList.toggle('dw-treat-in', part > 0);
        spot.style.clipPath = part < 1 ? 'inset(0 ' + (1 - part) * 100 + '% 0 0)' : '';
      });
      score.textContent = beatsLabel(beats);
      const { measures, time } = asMusic(over ? best : beats);
      music.replaceChildren(el('strong', '', (over ? 'Your best: ' : '') + measures), ' ', el('span', '', time));
      node.setAttribute('aria-label', 'Beat treats: ' + beatsLabel(beats) + ' on the board');
    },
  };
}
