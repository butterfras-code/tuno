import { buildGrid, type PixelCanvas, type PixelGrid } from '../../../../apps/rhythm-craft/art/pixel-engine.ts';

export const CREW_BUILD_WIDTH = 64;
export const CREW_BUILD_HEIGHT = 36;
export const CREW_CELEBRATE_WIDTH = 64;
export const CREW_CELEBRATE_HEIGHT = 16;

function drawHammer(
  c: PixelCanvas,
  mouthX: number,
  mouthY: number,
  dir: 1 | -1,
  swing: number,
): void {
  // Handle held in jaws pointing toward the work pile, angled up/down across frames
  const tipX = mouthX + dir * 4;
  const tipY = mouthY + swing;
  c.line(mouthX, mouthY, tipX, tipY, 'w');
  c.px(mouthX + dir, mouthY, 'b');
  // Steel hammer head perpendicular to tip with bright silver gleam
  c.rect(tipX - (dir > 0 ? 0 : 1), tipY - 2, 2, 4, 'S');
  c.rect(tipX, tipY - 2, 1, 2, 's');
  c.px(tipX + dir, tipY - 1, 'W');
  c.px(tipX + dir, tipY, 's');
}

function drawDustPuff(c: PixelCanvas, cx: number, cy: number, rx: number, ry: number): void {
  c.oval(cx, cy, rx, ry, 'C');
  c.oval(cx - Math.round(rx * 0.2), cy - Math.round(ry * 0.25), Math.max(1, rx - 1), Math.max(1, ry - 1), 'W');
  c.hline(cx - Math.max(1, rx - 1), cy + ry, Math.max(2, rx * 2 - 2), 'z');
}

function drawForemanUno(c: PixelCanvas, ox: number, oy: number, frame: number): void {
  const bob = frame % 2 === 1 ? -1 : 0;
  const x = ox;
  const y = oy + bob;

  // Tail wag
  const tailY = frame % 2 === 0 ? y + 10 : y + 9;
  c.line(x, y + 12, x - 2, tailY, 'k');
  c.px(x - 2, tailY, 'K');

  // Body & legs (charcoal-brown dog with teal foreman vest & yellow reflective band)
  c.rect(x + 2, y + 8, 7, 7, 'k');
  c.rect(x + 3, y + 8, 5, 5, 'e');
  c.rect(x + 3, y + 8, 2, 4, 'E');
  c.hline(x + 3, y + 11, 5, 'y');
  c.hline(x + 6, y + 8, 2, 'W'); // cream chest peeking above vest
  c.rect(x + 2, y + 15, 2, 2 - bob, 'k');
  c.rect(x + 6, y + 15, 2, 2 - bob, 'k');
  c.px(x + 3, oy + 16, 'm');
  c.px(x + 7, oy + 16, 'm');

  // Red collar + gold tag
  c.hline(x + 4, y + 7, 4, 'r');
  c.px(x + 7, y + 8, 'y');

  // Head facing right
  c.rect(x + 2, y + 2, 7, 5, 'k');
  c.rect(x + 8, y + 4, 3, 3, 'k'); // snout
  c.px(x + 10, y + 4, 'K'); // nose
  c.px(x + 9, y + 6, 'W'); // mouth highlight
  c.px(x + 7, y + 3, 'W'); // eye
  c.px(x + 8, y + 3, 'K'); // pupil
  // Floppy ear on left side of head
  c.rect(x + 1, y + 3, 2, 4, 'K');
  c.px(x + 2, y + 3, 'k');

  // Foreman yellow hard hat with teal band
  c.hline(x + 3, y, 5, 'y');
  c.hline(x + 4, y, 3, 'h');
  c.hline(x + 2, y + 1, 7, 'y');
  c.hline(x + 2, y + 2, 8, 'Y');
  c.hline(x + 3, y + 1, 5, 'e');

  // Clipboard held in front paw
  const boardY = y + 6 + (frame === 2 ? -1 : 0);
  c.rect(x + 10, boardY, 5, 6, 'b');
  c.rect(x + 11, boardY + 1, 3, 4, 'W');
  c.hline(x + 12, boardY, 1, 'S'); // metal clip
  c.hline(x + 11, boardY + 2, 2, 'e');
  c.hline(x + 11, boardY + 4, 2, 'w');
  c.hline(x + 8, y + 10, 3, 'k'); // paw reaching to clipboard
}

function drawDaisyWorker(c: PixelCanvas, ox: number, oy: number, frame: number): void {
  const bob = frame % 2 === 0 ? -1 : 0;
  const x = ox;
  const y = oy + bob;

  // Tail wag
  c.line(x + 1, y + 10, x - 1, y + (frame % 2 === 0 ? 8 : 9), 'w');

  // Small golden-tan body + orange safety vest
  c.rect(x + 2, y + 8, 6, 5, 'w');
  c.rect(x + 3, y + 8, 4, 4, 'o');
  c.hline(x + 3, y + 10, 4, 'y');
  c.px(x + 3, y + 8, 'r');
  c.vline(x + 2, y + 13, 2 - bob, 'w');
  c.vline(x + 7, y + 13, 2 - bob, 'w');
  c.px(x + 2, oy + 14, 'n');
  c.px(x + 7, oy + 14, 'n');

  // Head facing right
  c.rect(x + 3, y + 3, 6, 5, 'w');
  c.rect(x + 8, y + 5, 2, 3, 'n'); // tan snout
  c.px(x + 9, y + 5, 'K'); // nose
  c.px(x + 7, y + 4, 'K'); // eye
  c.px(x + 6, y + 4, 'W');

  // Hard hat nestled between Daisy's tall upright pointed ears
  c.hline(x + 3, y + 1, 5, 'y');
  c.hline(x + 4, y + 1, 3, 'h');
  c.hline(x + 2, y + 2, 7, 'Y');
  c.rect(x + 2, y - 1, 2, 3, 'w'); // tall left ear
  c.px(x + 2, y - 2, 'd');
  c.rect(x + 7, y - 1, 2, 3, 'w'); // tall right ear
  c.px(x + 8, y - 2, 'd');

  // Hammer held in mouth swinging into the dust cloud
  const swings = [-2, 1, -1, 2] as const;
  drawHammer(c, x + 10, y + 6, 1, swings[frame % swings.length]!);
}

function drawTrooperWorker(c: PixelCanvas, ox: number, oy: number, frame: number): void {
  const bob = frame === 0 || frame === 2 ? -1 : 0;
  const x = ox;
  const y = oy + bob;

  // Medium caramel-brown body + white chest + orange safety vest
  c.rect(x + 2, y + 8, 7, 5, 'b');
  c.rect(x + 3, y + 8, 5, 4, 'o');
  c.hline(x + 3, y + 10, 5, 'y');
  c.rect(x + 2, y + 8, 2, 3, 'W'); // white chest peeking on left

  // Head facing left-down toward the pile: caramel with a dark mask
  c.rect(x + 2, y + 3, 7, 5, 'b');
  c.rect(x, y + 5, 4, 3, 'd'); // dark mask over a short muzzle
  c.px(x, y + 5, 'K'); // nose
  c.px(x + 4, y + 4, 'K'); // eye
  c.rect(x + 7, y + 3, 2, 4, 'w'); // caramel folded ear

  // Yellow hard hat
  c.hline(x + 3, y + 1, 5, 'y');
  c.hline(x + 4, y + 1, 3, 'h');
  c.hline(x + 2, y + 2, 7, 'y');
  c.hline(x + 1, y + 2, 2, 'Y');

  // Hammer held in mouth swinging left/down
  const swings = [1, -1, 2, -2] as const;
  drawHammer(c, x, y + 6, -1, swings[frame % swings.length]!);
}

function drawPercyWorker(c: PixelCanvas, ox: number, oy: number, frame: number): void {
  const bob = frame % 2 === 1 ? -1 : 0;
  const x = ox;
  const y = oy + bob;

  // Tail wag on far right
  c.line(x + 10, y + 11, x + 12, y + (frame % 2 === 0 ? 8 : 9), 'K');

  // Largest jet-black coat + bright orange vest + orange collar hint
  c.rect(x + 2, y + 8, 8, 8, 'K');
  c.rect(x + 4, y + 9, 4, 5, 'k');
  c.rect(x + 3, y + 9, 6, 5, 'o');
  c.hline(x + 3, y + 12, 6, 'y');
  c.hline(x + 3, y + 8, 4, 'r'); // orange collar shade
  c.px(x + 4, y + 8, 'o');
  c.rect(x + 2, y + 16, 2, 2 - bob, 'K');
  c.rect(x + 7, y + 16, 2, 2 - bob, 'K');

  // Big block head facing left
  c.rect(x + 2, y + 2, 8, 6, 'K');
  c.rect(x + 4, y + 3, 4, 4, 'k');
  c.rect(x, y + 4, 3, 4, 'K'); // wide snout
  c.px(x, y + 4, 'k');
  c.px(x + 1, y + 6, 's'); // spotted muzzle highlight
  c.px(x + 3, y + 3, 'W'); // eye
  c.px(x + 2, y + 3, 'k');
  c.rect(x + 8, y + 3, 2, 5, 'K'); // heavy floppy ear

  // Yellow hard hat
  c.hline(x + 3, y, 6, 'y');
  c.hline(x + 4, y, 4, 'h');
  c.hline(x + 2, y + 1, 8, 'y');
  c.hline(x + 1, y + 2, 9, 'Y');

  // Heavy hammer in mouth swinging left into dust pile
  const swings = [-2, 1, -1, 2] as const;
  drawHammer(c, x, y + 6, -1, swings[frame % swings.length]!);
}

const DUST_FRAME_CONFIGS = [
  {
    puffs: [
      [34, 28, 5, 4],
      [41, 27, 4, 4],
      [37, 23, 5, 3],
      [30, 30, 3, 2],
      [44, 30, 3, 2],
    ],
    chips: [
      [32, 20, 'b'],
      [42, 19, 'w'],
      [36, 17, 'n'],
    ],
    sparks: [
      [31, 23, 'h'],
      [43, 22, 'y'],
      [38, 25, 'h'],
    ],
  },
  {
    puffs: [
      [33, 27, 6, 4],
      [42, 28, 5, 4],
      [38, 22, 6, 4],
      [29, 29, 3, 3],
      [45, 29, 3, 3],
    ],
    chips: [
      [30, 17, 'w'],
      [44, 18, 'b'],
      [39, 15, 'w'],
    ],
    sparks: [
      [35, 20, 'h'],
      [41, 24, 'h'],
      [32, 26, 'y'],
    ],
  },
  {
    puffs: [
      [35, 28, 5, 4],
      [40, 26, 5, 4],
      [37, 21, 5, 4],
      [30, 28, 4, 3],
      [44, 30, 3, 2],
    ],
    chips: [
      [33, 16, 'n'],
      [43, 17, 'w'],
      [37, 14, 'b'],
    ],
    sparks: [
      [31, 21, 'y'],
      [42, 20, 'h'],
      [36, 24, 'h'],
    ],
  },
  {
    puffs: [
      [34, 29, 5, 3],
      [41, 28, 4, 4],
      [37, 24, 5, 3],
      [29, 30, 3, 2],
      [45, 30, 3, 2],
    ],
    chips: [
      [31, 19, 'b'],
      [43, 20, 'n'],
      [38, 16, 'w'],
    ],
    sparks: [
      [33, 22, 'h'],
      [40, 22, 'y'],
      [36, 26, 'h'],
    ],
  },
] as const;

export const crewBuildFrames: readonly PixelGrid[] = DUST_FRAME_CONFIGS.map((cfg, frame) =>
  buildGrid(c => {
    // Ground shadows beneath crew and work cloud
    c.groundShadow(9, 32, 7, 2, 'z');
    c.groundShadow(23, 32, 5, 2, 'z');
    c.groundShadow(37, 32, 10, 2, 'z');
    c.groundShadow(53, 32, 7, 2, 'z');

    // Timber stack behind cloud
    c.rect(32, 24, 11, 6, 'd');
    c.hline(32, 24, 11, 'w');
    c.hline(33, 27, 9, 'b');

    // Trooper perched on the upper pile behind the dust cloud
    drawTrooperWorker(c, 32, 8, frame);

    // Foreman Uno supervising with clipboard on the left
    drawForemanUno(c, 3, 15, frame);

    // Daisy and Percy flanking the work cloud with hard hats, orange vests & hammers
    drawDaisyWorker(c, 18, 17, frame);
    drawPercyWorker(c, 49, 14, frame);

    // Cartoon dust cloud in center foreground
    for (const [cx, cy, rx, ry] of cfg.puffs) {
      drawDustPuff(c, cx, cy, rx, ry);
    }

    // Flying wood chips & impact sparks
    for (const [cx, cy, ch] of cfg.chips) {
      c.rect(cx, cy, 2, 1, ch);
    }
    for (const [sx, sy, ch] of cfg.sparks) {
      c.px(sx, sy, ch);
      c.px(sx - 1, sy, 'y');
      c.px(sx, sy - 1, 'y');
    }

    // Crisp outline around silhouette while preserving dust/shadow/spark highlights
    c.outline('K', new Set(['.', 'z', 'C', 'W', 'h']));
  }, CREW_BUILD_WIDTH, CREW_BUILD_HEIGHT),
);

export const crewCelebrateGrid: PixelGrid = buildGrid(c => {
  // Compact 64x16 celebratory strip: Uno, Daisy, Trooper, and Percy cheering together
  c.groundShadow(11, 14, 6, 1, 'z');
  c.groundShadow(24, 14, 4, 1, 'z');
  c.groundShadow(38, 14, 5, 1, 'z');
  c.groundShadow(52, 14, 6, 1, 'z');

  // 1. Uno (x=7)
  c.rect(7, 8, 7, 6, 'k');
  c.rect(8, 8, 5, 5, 'e');
  c.hline(8, 11, 5, 'y');
  c.hline(9, 7, 4, 'r');
  c.rect(7, 3, 7, 5, 'k');
  c.rect(12, 5, 3, 2, 'k');
  c.px(14, 5, 'K');
  c.px(11, 4, 'W');
  c.rect(6, 4, 2, 3, 'K');
  c.hline(8, 1, 5, 'y');
  c.hline(9, 1, 3, 'h');
  c.hline(7, 2, 7, 'e');
  c.rect(14, 7, 3, 4, 'b'); // raised clipboard
  c.rect(15, 8, 1, 2, 'W');

  // 2. Daisy (x=21)
  c.rect(21, 9, 5, 5, 'w');
  c.rect(22, 9, 3, 4, 'o');
  c.hline(22, 11, 3, 'y');
  c.rect(21, 4, 5, 5, 'w');
  c.px(23, 5, 'K');
  c.hline(22, 2, 4, 'y');
  c.rect(20, 1, 2, 3, 'w'); // tall upright ears
  c.rect(25, 1, 2, 3, 'w');

  // 3. Trooper (x=34)
  c.rect(34, 8, 7, 6, 'b');
  c.rect(35, 8, 5, 5, 'o');
  c.hline(35, 11, 5, 'y');
  c.rect(34, 3, 7, 5, 'b');
  c.vline(37, 3, 2, 'W'); // his blaze stops between the eyes
  c.rect(36, 5, 3, 3, 'd'); // dark mask
  c.px(37, 5, 'K');
  c.px(35, 4, 'K');
  c.px(39, 4, 'K');
  c.rect(33, 4, 2, 3, 'w'); // caramel folded ears
  c.rect(40, 4, 2, 3, 'w');
  c.px(37, 8, 'W'); // white chest above the vest
  c.hline(35, 1, 5, 'y');
  c.hline(36, 1, 3, 'h');
  c.hline(34, 2, 7, 'Y');

  // 4. Percy (x=48)
  c.rect(48, 7, 8, 7, 'K');
  c.rect(49, 8, 6, 5, 'o');
  c.hline(49, 11, 6, 'y');
  c.hline(50, 7, 4, 'o'); // orange collar
  c.rect(48, 2, 8, 5, 'K');
  c.px(50, 4, 'W');
  c.px(53, 4, 'W');
  c.rect(47, 3, 2, 4, 'K');
  c.rect(55, 3, 2, 4, 'K');
  c.hline(49, 0, 6, 'y');
  c.hline(50, 0, 4, 'h');
  c.hline(48, 1, 8, 'Y');

  // Confetti sparkles above the crew
  const confetti: ReadonlyArray<readonly [number, number, string]> = [
    [4, 2, 'h'],
    [17, 1, 'o'],
    [18, 4, 'a'],
    [29, 1, 'y'],
    [30, 5, 'l'],
    [44, 1, 'o'],
    [45, 4, 'h'],
    [59, 2, 'a'],
    [60, 5, 'y'],
  ];
  for (const [cx, cy, ch] of confetti) {
    c.px(cx, cy, ch);
  }
}, CREW_CELEBRATE_WIDTH, CREW_CELEBRATE_HEIGHT);
