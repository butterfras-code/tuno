import { ROYAL_CROWN, SQUIRREL_PEEK_LEFT, SQUIRREL_PEEK_RIGHT } from './motifs.ts';
import { buildGrid, type PixelGrid } from '../../../../apps/rhythm-craft/art/pixel-engine.ts';

// Level 0: Blanket — clean, soft, neatly folded blanket for Uno.
const bed0 = buildGrid(c => {
  c.groundShadow(24, 30, 16, 2);

  // Lower blanket fold
  c.oval(24, 26, 15.2, 4.2, 'e');
  c.rect(10, 23, 28, 5, 'e');
  c.hline(10, 27, 28, 'E');
  c.hline(11, 25, 26, 'a');
  // Clean cream ribbon stripe near edge
  c.hline(11, 26, 26, 'C');

  // Top folded flap stacked cleanly
  c.oval(24, 20, 12.2, 3.4, 'a');
  c.rect(13, 18, 22, 5, 'a');
  c.hline(14, 17, 20, 'W');
  c.hline(14, 18, 19, 'a');
  c.hline(13, 22, 22, 'e');
  // Smooth rounded fold pleat on right
  c.rect(34, 19, 2, 4, 'e');
  c.px(34, 18, 'C').px(35, 20, 'a');

  c.outline('K');
});

// Level 1: Cushion — thick, comfortable tufted plush cushion.
const bed1 = buildGrid(c => {
  c.groundShadow(24, 30, 16, 2);

  // Plump cushion base & side gusset
  c.oval(24, 24, 15.5, 5.2, 'P');
  c.oval(24, 20, 15.5, 5.5, 'p');
  c.oval(23, 18, 13.0, 3.8, 'v');

  // Cream decorative piping around upper cushion seam
  for (let x = 11; x <= 37; x++) {
    const dx = (x - 24) / 15.5;
    const dy = Math.round(Math.sqrt(Math.max(0, 1 - dx * dx)) * 4.5);
    c.px(x, 20 + dy, 'C');
    c.px(x, 20 - dy, 'W');
  }

  // Deep quilted center tuft button
  c.oval(24, 19, 2.2, 1.4, 'P');
  c.px(24, 19, 'y');
  // Radial tuft creases
  c.px(20, 18, 'P').px(28, 18, 'P').px(21, 21, 'P').px(27, 21, 'P');

  c.outline('K');
});

// Level 2: Bolstered Dog Bed — cozy dog bed with padded raised wrap-around sides.
const bed2 = buildGrid(c => {
  c.groundShadow(24, 31, 17, 2);

  // Outer padded teal bolster frame
  c.oval(24, 22, 17.0, 8.2, 'E');
  c.oval(24, 20, 17.0, 8.0, 'e');
  // Sunlit top rim of back & side bolsters
  c.oval(24, 17, 15.0, 5.5, 'a');

  // Recessed plush warm cream sleeping pillow inside
  c.oval(24, 21, 11.5, 4.8, 'W');
  c.oval(24, 22, 10.5, 3.6, 'C');
  c.hline(17, 24, 14, 'n');

  // Lower front step-in lip so Uno can walk right in
  c.rect(17, 24, 14, 5, 'e');
  c.hline(17, 24, 14, 'a');
  c.hline(17, 28, 14, 'E');

  c.outline('K');
});

// Level 3: Orthopedic Bed — large supportive memory-foam bed with premium look.
const bed3 = buildGrid(c => {
  c.groundShadow(24, 31, 19, 2);

  // Tall supportive contoured back & side bolsters (plum velvet)
  c.rect(6, 13, 36, 11, 'P');
  c.rect(7, 11, 34, 8, 'p');
  c.hline(8, 11, 32, 'v');
  // Thick rolled side armrests
  c.rect(5, 16, 6, 12, 'p');
  c.hline(6, 16, 4, 'v');
  c.rect(37, 16, 6, 12, 'p');
  c.hline(38, 16, 4, 'v');

  // Thick supportive memory-foam mattress base (quilted slate & cream)
  c.rect(6, 23, 36, 7, 'k');
  c.rect(10, 19, 28, 6, 'W');
  c.hline(10, 23, 28, 'C');
  c.hline(10, 24, 28, 's');
  // Diamond quilting lines on mattress front & golden tag
  for (const x of [13, 19, 25, 31, 35]) {
    c.px(x, 26, 'S').px(x + 2, 27, 'S');
  }
  c.rect(31, 25, 3, 2, 'y');

  // Accent golden neck bolster pillow tucked against back wall
  c.rect(14, 16, 18, 4, 'y');
  c.hline(15, 16, 16, 'h');
  c.hline(14, 19, 18, 'Y');

  c.outline('K');
});

// Level 4: Luxury Four-Poster Bed — posts, curtains, plush bedding & curious peeking squirrel!
const bed4 = buildGrid(c => {
  c.groundShadow(21, 32, 18, 2);

  // Back canopy frame & posts (shifted slightly left so squirrel peeks cleanly at right)
  c.rect(5, 6, 31, 3, 'd');
  c.hline(6, 6, 29, 'w');
  // Left & right carved wooden bedposts + gold finials
  for (const px of [5, 34]) {
    c.rect(px, 6, 3, 25, 'b');
    c.vline(px, 7, 23, 'w');
    c.rect(px, 3, 3, 3, 'y');
    c.px(px + 1, 3, 'h');
  }
  // Ornate plum headboard
  c.rect(8, 12, 26, 8, 'P');
  c.rect(10, 13, 22, 6, 'p');
  c.hline(11, 13, 20, 'v');

  // Draped side curtains tied back with gold tassels
  c.rect(7, 8, 5, 16, 'p');
  c.vline(8, 9, 13, 'v');
  c.hline(7, 17, 5, 'y');
  c.rect(30, 8, 5, 16, 'p');
  c.vline(31, 9, 13, 'v');
  c.hline(30, 17, 5, 'y');
  // Upper canopy valance swags
  c.rect(8, 8, 26, 3, 'p');
  c.hline(9, 8, 24, 'v');
  c.hline(8, 10, 26, 'y');

  // Plush pillows + quilted royal teal duvet + wooden bed frame
  c.rect(12, 16, 8, 4, 'W');
  c.rect(21, 16, 8, 4, 'W');
  c.hline(12, 19, 17, 'C');
  c.rect(8, 20, 26, 7, 'a');
  c.rect(8, 22, 26, 5, 'e');
  c.hline(8, 20, 26, 'W');
  c.rect(7, 26, 28, 4, 'b');
  c.hline(8, 26, 26, 'n');

  c.outline('K');

  // Curious secondary squirrel peeking in from the right!
  c.stamp(34, 21, SQUIRREL_PEEK_RIGHT);
});

// Level 5: Royal Throne — absurdly luxurious golden throne, velvet cushion, crown & two jealous squirrels!
const bed5 = buildGrid(c => {
  c.groundShadow(24, 33, 18, 2);

  // Royal red carpet runner underneath
  c.rect(14, 30, 20, 4, 'r');
  c.hline(15, 30, 18, 'y');
  c.hline(15, 33, 18, 'y');

  // Towering ornate golden throne back + royal crown crest
  c.rect(14, 8, 20, 16, 'Y');
  c.rect(15, 7, 18, 15, 'y');
  c.hline(16, 7, 16, 'h');
  // Deep plum/crimson tufted velvet backrest
  c.rect(17, 10, 14, 12, 'R');
  c.rect(18, 11, 12, 10, 'r');
  c.px(21, 13, 'y').px(26, 13, 'y').px(23, 17, 'y');
  c.px(24, 17, 'y').px(21, 19, 'y').px(26, 19, 'y');

  // Oversized sculpted golden armrests
  c.rect(10, 17, 6, 11, 'y');
  c.rect(10, 16, 5, 4, 'h');
  c.vline(10, 17, 11, 'Y');
  c.rect(32, 17, 6, 11, 'y');
  c.rect(33, 16, 5, 4, 'h');
  c.vline(37, 17, 11, 'Y');

  // Plush oversized velvet seat cushion + jeweled gold apron
  c.rect(14, 21, 20, 6, 'p');
  c.rect(15, 21, 18, 3, 'r');
  c.hline(16, 21, 16, 'o');
  c.rect(13, 26, 22, 4, 'y');
  c.hline(14, 26, 20, 'h');
  c.px(23, 27, 'r').px(24, 27, 'r');
  // Lion-paw golden feet
  c.rect(12, 29, 4, 3, 'Y');
  c.rect(32, 29, 4, 3, 'Y');

  c.outline('K');

  // Top crown jewel crest (keeps exact crisp crown outline)
  c.stamp(19, 2, ROYAL_CROWN);

  // Two small squirrels peeking in curiously/jealously from left & right!
  c.stamp(0, 22, SQUIRREL_PEEK_LEFT);
  c.stamp(35, 22, SQUIRREL_PEEK_RIGHT);
});

export const bedArtworks: readonly PixelGrid[] = [
  bed0,
  bed1,
  bed2,
  bed3,
  bed4,
  bed5,
];
