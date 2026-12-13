import { CHEF_BUST, PAW_PRINT } from './motifs.ts';
import { buildGrid, type PixelGrid } from '../../../../apps/rhythm-craft/art/pixel-engine.ts';

// Level 0: Plastic Bowls — STRICTLY two plain white plastic bowls (food & water).
// Zero decorations, zero paw prints, zero colored trim.
const food0 = buildGrid(c => {
  c.groundShadow(13, 29, 8.5, 2);
  c.groundShadow(34, 29, 8.5, 2);

  // Left bowl: plain white plastic with mound of brown kibble
  c.oval(13, 21, 7.2, 2.2, 's');
  c.oval(13, 20, 6.2, 1.5, 'b');
  c.px(10, 19, 'w').px(12, 18, 'n').px(14, 19, 'w').px(16, 19, 'd');
  c.px(11, 20, 'd').px(13, 19, 'n').px(15, 20, 'b');
  // Plain white plastic body
  for (let row = 0; row < 7; row++) {
    const halfW = 7 - Math.floor(row / 4);
    c.hline(13 - halfW, 22 + row, halfW * 2 + 1, 'W');
    c.hline(13 + halfW - 2, 22 + row, 3, 'C');
  }
  c.hline(8, 28, 11, 's');
  c.hline(6, 22, 15, 'C');
  c.hline(7, 23, 11, 'W');

  // Right bowl: plain white plastic with clear blue water
  c.oval(34, 21, 7.2, 2.2, 's');
  c.oval(34, 21, 5.8, 1.4, 'U');
  c.hline(31, 21, 3, 'u');
  c.px(36, 20, 'u');
  for (let row = 0; row < 7; row++) {
    const halfW = 7 - Math.floor(row / 4);
    c.hline(34 - halfW, 22 + row, halfW * 2 + 1, 'W');
    c.hline(34 + halfW - 2, 22 + row, 3, 'C');
  }
  c.hline(29, 28, 11, 's');
  c.hline(27, 22, 15, 'C');
  c.hline(28, 23, 11, 'W');

  c.outline('K');
});

// Level 1: Matching Bowls — colorful teal bowls with gold rim & paw-print details.
const food1 = buildGrid(c => {
  c.groundShadow(13, 30, 8.8, 2);
  c.groundShadow(34, 30, 8.8, 2);

  const drawDecoratedBowl = (cx: number, isWater: boolean) => {
    // Rim & contents
    c.oval(cx, 20, 7.6, 2.4, 'y');
    c.hline(cx - 5, 18, 5, 'h');
    if (isWater) {
      c.oval(cx, 20, 5.8, 1.4, 'U');
      c.hline(cx - 3, 20, 3, 'u');
    } else {
      c.oval(cx, 19, 5.8, 1.8, 'b');
      c.px(cx - 3, 18, 'n').px(cx - 1, 17, 'w').px(cx + 1, 18, 'n').px(cx + 3, 18, 'd');
      c.px(cx - 2, 19, 'd').px(cx, 19, 'n').px(cx + 2, 19, 'b');
    }
    // Deep teal bowl body
    for (let row = 0; row < 8; row++) {
      const halfW = 8 - Math.floor(row / 4);
      c.hline(cx - halfW, 21 + row, halfW * 2 + 1, 'e');
      c.hline(cx - halfW, 21 + row, 3, 'a');
      c.hline(cx + halfW - 2, 21 + row, 3, 'E');
    }
    c.hline(cx - 7, 21, 15, 'y');
    c.hline(cx - 6, 29, 13, 'E');
    // Cream paw-print centered on bowl front
    c.stamp(cx - 2, 23, PAW_PRINT);
  };

  drawDecoratedBowl(13, false);
  drawDecoratedBowl(34, true);

  c.outline('K');
});

// Level 2: Raised Feeder — two bowls mounted in a sturdy wooden stand.
const food2 = buildGrid(c => {
  c.groundShadow(24, 31, 18, 2);

  // Four stout wooden legs
  c.rect(7, 17, 4, 13, 'b');
  c.vline(7, 17, 13, 'w');
  c.rect(37, 17, 4, 13, 'b');
  c.vline(40, 17, 13, 'd');
  c.rect(12, 19, 3, 9, 'd');
  c.rect(33, 19, 3, 9, 'd');

  // Front wooden apron & carved bone motif
  c.rect(7, 16, 34, 7, 'w');
  c.hline(7, 22, 34, 'd');
  c.rect(8, 17, 32, 4, 'w');
  // Small dark bone cutout centered on front apron
  c.rect(20, 19, 8, 2, 'd');
  c.px(20, 18, 'd').px(20, 21, 'd').px(27, 18, 'd').px(27, 21, 'd');

  // Tabletop wooden rim
  c.rect(5, 13, 38, 4, 'n');
  c.hline(5, 16, 38, 'b');

  // Left inset bowl (food)
  c.oval(15, 13, 6.4, 2.1, 'W');
  c.oval(15, 12.5, 5.0, 1.6, 'b');
  c.px(12, 12, 'n').px(14, 11, 'w').px(16, 12, 'n').px(18, 12, 'd');

  // Right inset bowl (water)
  c.oval(33, 13, 6.4, 2.1, 'W');
  c.oval(33, 13, 5.0, 1.5, 'U');
  c.hline(30, 12, 3, 'u');
  c.px(35, 13, 'u');

  c.outline('K');
});

// Level 3: Automatic Feeder — modern dispenser with visible kibble hopper.
const food3 = buildGrid(c => {
  c.groundShadow(24, 31, 14, 2);

  // Hopper lid
  c.rect(15, 5, 18, 3, 'e');
  c.hline(16, 5, 16, 'a');

  // Translucent storage tank with visible kibble mound inside!
  c.rect(16, 8, 16, 11, 'u');
  c.vline(16, 8, 11, 'W');
  c.vline(31, 8, 11, 's');
  // Kibble packed inside lower 2/3 of hopper
  c.rect(17, 11, 14, 8, 'b');
  for (let y = 11; y <= 17; y += 2) {
    for (let x = 18; x <= 29; x += 3) {
      c.px(x, y, 'n').px(x + 1, y + 1, 'd');
    }
  }
  c.hline(18, 10, 4, 'w');
  // Glass shine streak
  c.vline(18, 9, 8, 'W');

  // Modern white-and-teal dispenser body
  c.rect(14, 19, 20, 8, 'W');
  c.vline(33, 19, 8, 'C');
  c.rect(18, 20, 12, 5, 'e');
  c.px(20, 22, 'T').px(23, 22, 'y').px(26, 22, 'a');
  // Dispensing chute shadow
  c.rect(20, 25, 8, 2, 'k');

  // Projecting front tray bowl heaped with fresh kibble
  c.rect(13, 27, 22, 4, 's');
  c.hline(13, 27, 22, 'W');
  c.rect(15, 25, 18, 3, 'e');
  c.oval(24, 25, 6.2, 1.6, 'b');
  c.px(21, 24, 'n').px(24, 24, 'w').px(26, 25, 'n');

  c.outline('K');
});

// Level 4: Deluxe Feeding Station — dual-tower automatic kibble dispenser & bubbling fountain.
const food4 = buildGrid(c => {
  c.groundShadow(24, 31, 20, 2);

  // Polished two-bay base mat & platform
  c.rect(4, 26, 40, 5, 'E');
  c.hline(4, 26, 40, 'a');
  c.rect(5, 27, 38, 3, 'e');

  // Left tower: Smart kibble dispenser with visible hopper & brass accents
  c.rect(7, 6, 15, 3, 'e');
  c.hline(8, 6, 13, 'y');
  c.rect(8, 9, 13, 9, 'u');
  c.rect(9, 11, 11, 7, 'b');
  c.px(10, 11, 'n').px(13, 12, 'd').px(16, 11, 'w').px(18, 13, 'n');
  c.vline(10, 10, 5, 'W');
  c.rect(7, 18, 15, 8, 'W');
  c.rect(9, 19, 11, 4, 'e');
  c.px(11, 20, 'h').px(13, 20, 'h').px(15, 20, 'T');
  c.rect(8, 24, 13, 4, 'y');
  c.oval(14, 24, 4.8, 1.5, 'b');
  c.px(13, 23, 'n').px(15, 23, 'w');

  // Right unit: Sparkling recirculating pet water fountain!
  c.rect(25, 19, 17, 7, 'W');
  c.rect(26, 20, 15, 5, 'a');
  // Fountain basin water
  c.oval(33, 20, 6.2, 1.8, 'U');
  c.hline(30, 20, 4, 'u');
  // Central chrome spout & arching water streams
  c.rect(32, 13, 3, 7, 's');
  c.vline(32, 13, 7, 'W');
  c.hline(32, 12, 3, 'y');
  // Bubbling blue water arcs pouring left & right
  c.px(30, 13, 'u').px(29, 14, 'U').px(29, 16, 'u').px(29, 18, 'U');
  c.px(36, 13, 'u').px(37, 14, 'U').px(37, 16, 'u').px(37, 18, 'U');

  c.outline('K');
});

// Level 5: Doggy Diner — miniature restaurant with striped awning, menu, dining table & personal chef!
const food5 = buildGrid(c => {
  c.groundShadow(24, 32, 22, 2);

  // Diner building on left/center (x=4..30)
  c.rect(5, 11, 25, 19, 'C');
  c.rect(6, 21, 23, 9, 'e');
  c.hline(6, 21, 23, 'y');

  // Roof signboard with golden star/bone
  c.rect(7, 3, 21, 4, 'E');
  c.hline(8, 4, 19, 'y');
  c.hline(14, 4, 7, 'h');

  // Bright red-and-white striped diner awning!
  for (let x = 3; x <= 31; x++) {
    const stripe = Math.floor((x - 3) / 3) % 2 === 0 ? 'r' : 'W';
    for (let y = 7; y <= 11; y++) {
      c.px(x, y, stripe);
    }
    // Scalloped awning valance along bottom
    c.px(x, 12, stripe === 'r' ? 'R' : 'C');
  }

  // Open kitchen window framing the personal chef!
  c.rect(7, 13, 13, 8, 'k');
  c.stamp(9, 13, CHEF_BUST);
  // Shiny silver serving cloche/pan on counter
  c.hline(7, 21, 13, 'W');
  c.rect(17, 18, 3, 2, 's').px(18, 17, 'W');

  // Upright menu chalkboard on the right side of the storefront
  c.rect(22, 15, 8, 13, 'd');
  c.rect(23, 16, 6, 9, 'k');
  c.hline(24, 17, 4, 'y');
  c.hline(24, 19, 4, 'W');
  c.hline(24, 21, 3, 'W');
  c.hline(24, 23, 4, 'a');

  // Charming outdoor dining table on the right (x=33..45)
  c.rect(38, 25, 2, 5, 'd');
  c.hline(36, 30, 6, 'd');
  // Red & white table skirt & cloth
  c.rect(33, 22, 12, 4, 'r');
  c.rect(33, 21, 12, 3, 'W');
  c.hline(33, 23, 12, 'C');
  // Plated gourmet meal + golden bone dome on table
  c.hline(36, 20, 6, 's');
  c.rect(37, 18, 4, 2, 'y').px(38, 17, 'h');

  c.outline('K');
});

export const foodArtworks: readonly PixelGrid[] = [
  food0,
  food1,
  food2,
  food3,
  food4,
  food5,
];
