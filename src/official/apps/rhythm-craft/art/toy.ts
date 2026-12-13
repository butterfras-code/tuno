import { MINI_TENNIS_BALL } from './motifs.ts';
import { buildGrid, type PixelGrid } from '../../../../apps/rhythm-craft/art/pixel-engine.ts';

// Level 0: Stick — simple chunky wooden stick with a few small branches and leaf bud.
const toy0 = buildGrid(c => {
  c.groundShadow(24, 30, 14, 2);

  // Main diagonal stick body (thick 3px core)
  for (let i = 0; i <= 26; i++) {
    const x = 10 + i;
    const y = 24 - Math.round(i * 0.44);
    c.px(x, y - 1, 'n');
    c.px(x, y, 'w');
    c.px(x, y + 1, 'b');
    c.px(x, y + 2, 'd');
  }
  // Cut log ends
  c.rect(9, 23, 2, 3, 'm');
  c.rect(36, 11, 2, 3, 'm');

  // Forked small branch upper-left
  for (let i = 0; i <= 6; i++) {
    const x = 21 - Math.round(i * 0.6);
    const y = 18 - i;
    c.px(x, y, 'w');
    c.px(x + 1, y, 'b');
  }
  // Forked small branch lower-right
  for (let i = 0; i <= 6; i++) {
    const x = 26 + i;
    const y = 18 + Math.round(i * 0.65);
    c.px(x, y, 'b');
    c.px(x, y + 1, 'd');
  }
  // Tiny twig near top
  c.px(30, 13, 'w').px(31, 12, 'w').px(32, 11, 'b');

  c.outline('K');

  // Fresh green leaf sprout on the upper twig
  c.px(16, 10, 'g').px(15, 9, 'l').px(16, 9, 'g').px(15, 10, 'G');
  c.px(17, 10, 'l');
});

// Level 1: Chew Bone — clean, plump recognizable dog chew bone.
const toy1 = buildGrid(c => {
  c.groundShadow(24, 30, 13, 2);

  // Shaft
  for (let x = 14; x <= 33; x++) {
    const y = 19 - Math.round((x - 14) * 0.22);
    c.px(x, y - 2, 'W');
    c.px(x, y - 1, 'W');
    c.px(x, y, 'C');
    c.px(x, y + 1, 'C');
    c.px(x, y + 2, 'n');
  }

  // Left pair of rounded bone knobs
  c.oval(12, 17, 3.2, 3.0, 'W');
  c.oval(13, 23, 3.2, 3.0, 'C');
  c.px(11, 16, 'W').px(12, 24, 'n').px(13, 24, 'n');

  // Right pair of rounded bone knobs
  c.oval(34, 13, 3.2, 3.0, 'W');
  c.oval(35, 19, 3.2, 3.0, 'C');
  c.px(35, 20, 'n').px(36, 20, 'n');

  c.outline('K');
});

// Level 2: Tennis Ball — bright green ball with iconic curved white hourglass seams.
const toy2 = buildGrid(c => {
  c.groundShadow(24, 31, 10, 2);

  // Optic green sphere with sunlit upper-left & deep shade lower-right
  c.oval(24, 18, 9.8, 9.8, 'T');
  for (let y = 9; y <= 28; y++) {
    for (let x = 14; x <= 34; x++) {
      if (c.get(x, y) !== 'T') continue;
      const dist = Math.hypot(x - 21, y - 14);
      if (dist <= 4.2) c.px(x, y, 'l');
      const shade = (x - 24) * 0.65 + (y - 18) * 0.75;
      if (shade > 5.5) c.px(x, y, 't');
      if (shade > 9.5) c.px(x, y, 'G');
    }
  }

  // Crisp curved white seams forming the tennis-ball hourglass
  for (let dy = -8; dy <= 8; dy++) {
    const y = 18 + dy;
    const curve = Math.round(3.6 - (dy * dy) / 22);
    const lx = 17 + curve;
    const rx = 31 - curve;
    if (c.get(lx, y) !== '.') {
      c.px(lx, y, 'W');
      if (c.get(lx + 1, y) !== '.') c.px(lx + 1, y, 'C');
    }
    if (c.get(rx, y) !== '.') {
      c.px(rx, y, 'W');
      if (c.get(rx - 1, y) !== '.') c.px(rx - 1, y, 'C');
    }
  }

  c.outline('K');
});

// Level 3: Squirrel Plushie — cute stuffed tUno squirrel with bushy tail & plush stitches.
const toy3 = buildGrid(c => {
  c.groundShadow(24, 31, 12, 2);

  // Giant curled bushy tail rising on the right
  c.oval(31, 19, 5.2, 6.8, 'q');
  c.oval(33, 12, 4.4, 4.2, 'f');
  c.oval(31, 14, 2.5, 2.5, 'Q');
  c.oval(30, 21, 3.0, 4.0, 'Q');
  c.rect(25, 24, 6, 3, 'q');

  // Plump seated plush body
  c.oval(20, 23, 6.2, 5.8, 'q');
  c.oval(19, 23, 3.8, 4.5, 'm');

  // Plush round head + tufted ears
  c.oval(19, 13, 6.2, 5.4, 'q');
  c.oval(18, 11, 4.4, 3.0, 'f');
  // Tall tufted squirrel ears
  c.rect(14, 5, 3, 5, 'q').px(15, 4, 'f').px(15, 7, 'Q');
  c.rect(21, 5, 3, 5, 'q').px(22, 4, 'f').px(22, 7, 'Q');

  // Cute cream plush muzzle/cheeks
  c.oval(18, 15, 4.2, 2.2, 'm');
  // Stubby stuffed plush feet & little arms
  c.oval(14, 27, 2.6, 2.0, 'q');
  c.oval(23, 27, 2.6, 2.0, 'q');
  c.oval(15, 22, 1.8, 1.4, 'f');
  c.oval(23, 22, 1.8, 1.4, 'f');

  // Little white plush fabric tag sticking out on left hip
  c.rect(11, 23, 3, 2, 'W');

  c.outline('K');

  // Glossy plush button eyes, button nose, and stitched belly seam
  c.rect(15, 11, 2, 2, 'K').px(15, 11, 'W');
  c.rect(21, 11, 2, 2, 'K').px(21, 11, 'W');
  c.px(18, 14, 'K').px(19, 14, 'K');
  c.px(18, 16, 'Q').px(19, 16, 'Q');
  // Plush belly stitching
  for (const y of [20, 22, 24, 26]) {
    c.px(19, y, 'Q');
  }
});

// Level 4: Treat Puzzle Toy — colorful interactive puzzle board with compartments & treats.
const toy4 = buildGrid(c => {
  c.groundShadow(24, 31, 16, 2);

  // Sturdy 3D teal puzzle base tray
  c.oval(24, 23, 16.5, 7.5, 'E');
  c.oval(24, 21, 16.5, 7.5, 'e');
  c.oval(24, 20, 14.5, 6.2, 'a');

  // Recessed dark compartments
  c.rect(13, 17, 7, 4, 'd');
  c.rect(28, 17, 7, 4, 'd');
  c.rect(15, 22, 6, 4, 'd');
  c.rect(27, 22, 6, 4, 'd');

  // Crunchy bone/biscuit treats peeking out of compartments
  c.rect(14, 18, 5, 2, 'y').hline(14, 17, 5, 'm').px(15, 18, 'n').px(17, 18, 'n');
  c.rect(29, 18, 5, 2, 'y').hline(29, 17, 5, 'm').px(30, 18, 'n').px(32, 18, 'n');
  c.oval(30, 24, 2.2, 1.5, 'y').px(29, 23, 'm').px(31, 23, 'm');

  // Colorful sliding cover tiles & raised pegs
  c.rect(15, 21, 5, 4, 'r');
  c.hline(15, 21, 5, 'o');
  c.rect(17, 20, 2, 2, 'y');

  c.rect(21, 14, 6, 4, 'p');
  c.hline(21, 14, 6, 'v');
  c.rect(23, 13, 2, 2, 'h');

  // Center golden spin wheel
  c.oval(24, 20, 3.2, 2.4, 'Y');
  c.oval(24, 19, 3.0, 2.0, 'y');
  c.px(24, 18, 'h').px(23, 19, 'h');

  c.outline('K');
});

// Level 5: Automatic Ball Launcher — mechanical launcher with basket of balls & airborne shot!
const toy5 = buildGrid(c => {
  c.groundShadow(26, 31, 15, 2);

  // Basket/hopper heaped with bright green tennis balls on top-right
  c.stamp(24, 9, MINI_TENNIS_BALL);
  c.stamp(29, 8, MINI_TENNIS_BALL);
  c.stamp(34, 9, MINI_TENNIS_BALL);
  c.stamp(26, 12, MINI_TENNIS_BALL);
  c.stamp(32, 12, MINI_TENNIS_BALL);

  // Hopper rim & clear funnel
  c.rect(23, 14, 16, 4, 'W');
  c.hline(23, 14, 16, 's');
  c.rect(25, 17, 12, 3, 'u');

  // Main machine housing (tUno teal + cream front + gold feet)
  c.rect(17, 19, 22, 11, 'e');
  c.rect(18, 20, 20, 9, 'a');
  c.rect(24, 21, 12, 6, 'W');
  c.hline(17, 29, 22, 'E');
  // Rubber feet
  c.rect(18, 30, 4, 2, 'k');
  c.rect(34, 30, 4, 2, 'k');

  // Front gauge, power LED & paw dial
  c.rect(26, 22, 4, 3, 'y').px(27, 22, 'h');
  c.rect(32, 22, 2, 2, 'T');
  c.hline(26, 26, 8, 'S');

  // Angled launch barrel pointing up-left
  for (let i = 0; i <= 7; i++) {
    const bx = 13 + i;
    const by = 14 + Math.round(i * 0.75);
    c.rect(bx, by, 4, 4, 'S');
    c.px(bx, by, 'W');
    c.px(bx + 3, by + 3, 'k');
  }
  // Golden striped muzzle ring
  c.rect(12, 13, 3, 5, 'y');
  c.hline(12, 13, 3, 'h');

  c.outline('K');

  // Airborne launched tennis ball soaring top-left with motion trails!
  c.stamp(4, 4, MINI_TENNIS_BALL);
  c.px(10, 9, 'W').px(11, 10, 'y').px(9, 10, 'h');
  c.px(3, 3, 'h').px(9, 4, 'W');
});

export const toyArtworks: readonly PixelGrid[] = [
  toy0,
  toy1,
  toy2,
  toy3,
  toy4,
  toy5,
];
