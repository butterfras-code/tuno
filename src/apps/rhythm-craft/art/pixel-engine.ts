export const ART_WIDTH = 48;
export const ART_HEIGHT = 36;

export const PALETTE: Readonly<Record<string, string>> = {
  // Neutrals & ink
  K: '#2B2422', // crisp warm dark outline
  k: '#4D433F', // dark charcoal / slate
  S: '#7D736C', // medium gray / stone
  s: '#B8B0A6', // light gray / shaded white plastic
  W: '#FFFCF7', // crisp warm white
  C: '#EDE6DA', // warm cream
  z: '#D6CCBE', // soft ground shadow
  // Woods
  d: '#6B432B', // dark walnut
  b: '#96613D', // medium oak / kibble
  w: '#C78A55', // warm pine
  n: '#E3B47E', // light tan / biscuit
  // Grass & tennis ball
  G: '#3C6E47', // deep hedge green
  g: '#649A58', // meadow green
  l: '#94C46B', // bright leaf highlight
  T: '#B8E036', // optic tennis-ball green
  t: '#8BB826', // tennis-ball shade
  // tUno teal & water
  E: '#245957', // deep teal
  e: '#397A78', // primary tUno teal
  a: '#74ACA7', // light seafoam
  U: '#4994C2', // pool / water blue
  u: '#96D5EE', // water / glass highlight
  // Plum & velvet
  P: '#543952', // deep plum
  p: '#73556F', // primary tUno plum
  v: '#A48AB2', // lavender highlight
  // Terracotta / red / coral
  R: '#8A3429', // deep brick / crimson
  r: '#C74B3B', // terracotta / diner red
  o: '#E87C52', // warm coral highlight
  // Gold / brass / glow
  Y: '#B87D1E', // antique brass
  y: '#F2C14E', // bright gold
  h: '#FCE588', // warm glow / gold highlight
  // Squirrel fur & treats
  Q: '#7C3F27', // russet shadow
  q: '#B86538', // squirrel auburn fur
  f: '#E39C5C', // squirrel fur highlight
  m: '#F5D6A8', // cream belly / cheek
};

export type PixelGrid = readonly string[];

const SVG_NS = 'http://www.w3.org/2000/svg';

export class PixelCanvas {
  readonly width: number;
  readonly height: number;
  private readonly rows: string[][];

  constructor(width = ART_WIDTH, height = ART_HEIGHT) {
    this.width = width;
    this.height = height;
    this.rows = Array.from({ length: this.height }, () => Array(this.width).fill('.'));
  }

  px(x: number, y: number, ch: string): this {
    const ix = Math.trunc(x);
    const iy = Math.trunc(y);
    if (ix >= 0 && ix < this.width && iy >= 0 && iy < this.height) {
      this.rows[iy]![ix] = ch;
    }
    return this;
  }

  get(x: number, y: number): string {
    const ix = Math.trunc(x);
    const iy = Math.trunc(y);
    if (ix < 0 || ix >= this.width || iy < 0 || iy >= this.height) return '.';
    return this.rows[iy]![ix]!;
  }

  rect(x: number, y: number, w: number, h: number, ch: string): this {
    const x0 = Math.trunc(x);
    const y0 = Math.trunc(y);
    const x1 = x0 + Math.trunc(w);
    const y1 = y0 + Math.trunc(h);
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        this.px(px, py, ch);
      }
    }
    return this;
  }

  hline(x: number, y: number, w: number, ch: string): this {
    return this.rect(x, y, w, 1, ch);
  }

  vline(x: number, y: number, h: number, ch: string): this {
    return this.rect(x, y, 1, h, ch);
  }

  line(x0: number, y0: number, x1: number, y1: number, ch: string): this {
    let cx = Math.trunc(x0);
    let cy = Math.trunc(y0);
    const tx = Math.trunc(x1);
    const ty = Math.trunc(y1);
    const dx = Math.abs(tx - cx);
    const sx = cx < tx ? 1 : -1;
    const dy = -Math.abs(ty - cy);
    const sy = cy < ty ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.px(cx, cy, ch);
      if (cx === tx && cy === ty) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        cx += sx;
      }
      if (e2 <= dx) {
        err += dx;
        cy += sy;
      }
    }
    return this;
  }

  oval(cx: number, cy: number, rx: number, ry: number, ch: string): this {
    if (rx <= 0 || ry <= 0) return this;
    const minX = Math.floor(cx - rx);
    const maxX = Math.ceil(cx + rx);
    const minY = Math.floor(cy - ry);
    const maxY = Math.ceil(cy + ry);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const nx = (x - cx) / rx;
        const ny = (y - cy) / ry;
        if (nx * nx + ny * ny <= 1.02) {
          this.px(x, y, ch);
        }
      }
    }
    return this;
  }

  groundShadow(cx: number, cy: number, rx: number, ry: number, ch = 'z'): this {
    return this.oval(cx, cy, rx, ry, ch);
  }

  stamp(x: number, y: number, sprite: readonly string[]): this {
    const ox = Math.trunc(x);
    const oy = Math.trunc(y);
    for (let r = 0; r < sprite.length; r++) {
      const row = sprite[r]!;
      for (let c = 0; c < row.length; c++) {
        const ch = row[c]!;
        if (ch !== '.') this.px(ox + c, oy + r, ch);
      }
    }
    return this;
  }

  outline(outlineChar = 'K', skipChars: ReadonlySet<string> = new Set(['.', 'z'])): this {
    const copy = this.rows.map(r => [...r]);
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const;
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const current = copy[y]![x]!;
        if (!skipChars.has(current)) continue;
        for (const [dx, dy] of dirs) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || nx >= this.width || ny < 0 || ny >= this.height) continue;
          const neighbor = copy[ny]![nx]!;
          if (!skipChars.has(neighbor) && neighbor !== outlineChar) {
            this.rows[y]![x] = outlineChar;
            break;
          }
        }
      }
    }
    return this;
  }

  toGrid(): PixelGrid {
    return Object.freeze(this.rows.map(r => r.join('')));
  }
}

export function buildGrid(
  draw: (c: PixelCanvas) => void,
  width = ART_WIDTH,
  height = ART_HEIGHT,
): PixelGrid {
  const canvas = new PixelCanvas(width, height);
  draw(canvas);
  return canvas.toGrid();
}

export function collectRuns(grid: PixelGrid): Array<{ x: number; y: number; width: number; fill: string }> {
  const runs: Array<{ x: number; y: number; width: number; fill: string }> = [];
  for (let y = 0; y < grid.length; y++) {
    const row = grid[y]!;
    let x = 0;
    while (x < row.length) {
      const ch = row[x]!;
      if (ch === '.') {
        x++;
        continue;
      }
      const fill = PALETTE[ch];
      if (!fill) {
        throw new Error(`Unknown pixel palette code "${ch}" at (${x}, ${y})`);
      }
      let end = x + 1;
      while (end < row.length && row[end] === ch) end++;
      runs.push({ x, y, width: end - x, fill });
      x = end;
    }
  }
  return runs;
}

export function gridToSvgMarkup(grid: PixelGrid): string {
  const width = grid[0]?.length ?? ART_WIDTH;
  const height = grid.length || ART_HEIGHT;
  const runs = collectRuns(grid);
  const rects = runs
    .map(r => `<rect x="${r.x}" y="${r.y}" width="${r.width}" height="1" fill="${r.fill}"/>`)
    .join('');
  return `<svg xmlns="${SVG_NS}" class="rc-pixel-art" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" shape-rendering="crispEdges" aria-hidden="true" focusable="false">${rects}</svg>`;
}

export function createPixelSvg(grid: PixelGrid): SVGSVGElement {
  const width = grid[0]?.length ?? ART_WIDTH;
  const height = grid.length || ART_HEIGHT;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'rc-pixel-art');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(height));
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');

  for (const r of collectRuns(grid)) {
    const rect = document.createElementNS(SVG_NS, 'rect');
    rect.setAttribute('x', String(r.x));
    rect.setAttribute('y', String(r.y));
    rect.setAttribute('width', String(r.width));
    rect.setAttribute('height', '1');
    rect.setAttribute('fill', r.fill);
    svg.append(rect);
  }
  return svg;
}
