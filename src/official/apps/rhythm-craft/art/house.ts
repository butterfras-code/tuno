import { buildGrid, type PixelGrid } from '../../../../apps/rhythm-craft/art/pixel-engine.ts';

// Level 0: Basic Doghouse — sturdy wooden doghouse with sloped roof and arched entrance.
const house0 = buildGrid(c => {
  c.groundShadow(24, 31, 14, 2);

  // Main wooden walls (3/4 angle: bright front gable, shaded right side)
  c.rect(14, 17, 15, 13, 'w');
  c.vline(14, 17, 13, 'n');
  // Gable triangle
  for (let row = 0; row < 6; row++) {
    c.hline(15 + row, 16 - row, 13 - row * 2, 'w');
  }
  // Shaded side wall
  c.rect(29, 17, 7, 12, 'b');
  c.vline(35, 17, 12, 'd');
  // Horizontal plank seams
  for (const y of [20, 24, 28]) {
    c.hline(15, y, 13, 'b');
    c.hline(29, y - 1, 6, 'd');
  }

  // Arched dark entrance + warm threshold
  c.rect(18, 22, 7, 8, 'k');
  c.rect(19, 21, 5, 1, 'k');
  c.rect(19, 22, 5, 7, 'K');
  c.hline(17, 30, 9, 'n');

  // Sturdy wooden pitched roof
  for (let row = 0; row < 8; row++) {
    c.hline(20 - row, 10 + row, 3, 'd');
    c.hline(22 + row, 10 + row, 9, 'b');
    c.hline(21, 10, 8, 'w');
  }
  c.line(12, 18, 21, 9, 'w');
  c.line(22, 9, 30, 17, 'd');
  c.rect(29, 10, 9, 7, 'b');
  for (let row = 0; row < 7; row++) {
    c.hline(23 + row, 10 + row, 8, 'b');
    c.px(30 + row, 10 + row, 'd');
  }
  // Clean side roof block
  c.rect(21, 9, 8, 2, 'w');
  for (let row = 0; row < 7; row++) {
    c.hline(22 + row, 11 + row, 9, 'b');
  }
  c.line(21, 9, 13, 17, 'd');
  c.line(21, 10, 14, 17, 'w');
  c.line(21, 9, 29, 17, 'd');
  c.line(29, 9, 37, 17, 'd');

  c.outline('K');

  // Cheerful grass tufts beside the house
  c.px(11, 29, 'g').px(12, 28, 'l').px(12, 29, 'g').px(13, 29, 'G');
  c.px(35, 29, 'g').px(36, 28, 'l').px(36, 29, 'g').px(37, 29, 'G');
});

// Level 1: Painted Doghouse — fresh paint, contrasting teal roof, bone-shaped nameplate.
const house1 = buildGrid(c => {
  c.groundShadow(24, 31, 15, 2);

  // Cream painted walls + seafoam corner trim
  c.rect(13, 17, 16, 13, 'W');
  c.rect(14, 17, 14, 12, 'C');
  c.rect(15, 17, 12, 11, 'W');
  for (let row = 0; row < 7; row++) {
    c.hline(14 + row, 16 - row, 14 - row * 2, 'W');
  }
  c.vline(13, 17, 13, 'a');
  c.vline(28, 17, 13, 'a');
  // Shaded side wall
  c.rect(29, 17, 8, 12, 'C');
  c.rect(30, 18, 6, 10, 's');
  c.vline(36, 17, 12, 'a');

  // Doorway with teal trim
  c.rect(18, 22, 6, 8, 'k');
  c.hline(19, 21, 4, 'k');
  c.rect(19, 22, 4, 8, 'K');
  c.vline(17, 22, 8, 'e');
  c.vline(24, 22, 8, 'e');
  c.hline(17, 30, 8, 'e');

  // Contrasting tUno teal roof
  for (let row = 0; row < 8; row++) {
    c.hline(21 + row, 9 + row, 9, 'e');
    c.px(21 - row, 9 + row, 'a');
    c.px(22 - row, 9 + row, 'E');
    c.px(29 + row, 9 + row, 'E');
  }
  c.hline(21, 8, 9, 'a');
  c.hline(21, 9, 9, 'e');

  // Bone-shaped golden nameplate on front gable
  c.rect(17, 13, 2, 3, 'y');
  c.rect(23, 13, 2, 3, 'y');
  c.hline(18, 14, 6, 'h');
  c.hline(18, 15, 6, 'y');

  c.outline('K');
  c.px(10, 29, 'g').px(11, 28, 'l').px(11, 29, 'g');
  c.px(38, 29, 'g').px(39, 28, 'l').px(39, 29, 'g');
});

// Level 2: Deluxe Doghouse — larger structure with a small front porch and decorative details.
const house2 = buildGrid(c => {
  c.groundShadow(24, 32, 19, 2);

  // Main painted house body (right-center)
  c.rect(18, 15, 16, 15, 'W');
  c.rect(19, 16, 14, 13, 'C');
  for (let row = 0; row < 7; row++) {
    c.hline(19 + row, 14 - row, 14 - row * 2, 'W');
  }
  c.rect(34, 15, 7, 14, 's');
  c.vline(34, 15, 14, 'a');
  c.vline(40, 15, 14, 'a');

  // Warm terracotta roof
  for (let row = 0; row < 8; row++) {
    c.hline(26 + row, 7 + row, 9, 'r');
    c.px(26 - row, 7 + row, 'o');
    c.px(27 - row, 7 + row, 'R');
    c.px(34 + row, 7 + row, 'R');
  }
  c.hline(26, 7, 9, 'o');

  // Bone plaque & doorway
  c.rect(23, 12, 2, 2, 'y').rect(27, 12, 2, 2, 'y').hline(24, 12, 4, 'h').hline(24, 13, 4, 'y');
  c.rect(23, 20, 6, 9, 'k');
  c.hline(24, 19, 4, 'k');
  c.rect(24, 20, 4, 9, 'K');

  // Side round glowing window
  c.rect(36, 19, 3, 4, 'd');
  c.rect(37, 20, 1, 2, 'h');

  // Small covered wooden front porch on the left
  c.rect(7, 27, 14, 3, 'b');
  c.hline(7, 27, 14, 'n');
  c.rect(8, 30, 12, 1, 'd');
  // Porch steps
  c.rect(11, 29, 6, 2, 'w');
  c.hline(11, 29, 6, 'n');
  // Porch posts + railing + gold brackets
  c.vline(8, 19, 9, 'w');
  c.vline(17, 19, 9, 'w');
  c.px(9, 20, 'y').px(16, 20, 'y');
  c.hline(8, 24, 10, 'w');
  c.px(10, 25, 'b').px(13, 25, 'b').px(15, 25, 'b');
  // Hanging porch lantern
  c.px(12, 20, 'd').px(12, 21, 'y').px(12, 22, 'h');
  // Porch sloped awning roof
  for (let row = 0; row < 4; row++) {
    c.hline(7 + row, 19 - row, 12 - row, 'r');
  }
  c.hline(7, 19, 11, 'R');

  c.outline('K');
  c.px(5, 30, 'g').px(6, 29, 'l').px(6, 30, 'g');
  c.px(42, 30, 'g').px(43, 29, 'l').px(43, 30, 'g');
});

// Level 3: Dog Cottage — windows, chimney, flowerbeds, and landscaping.
const house3 = buildGrid(c => {
  c.groundShadow(24, 32, 20, 2);

  // Brick chimney + curling white smoke
  c.rect(12, 6, 4, 9, 'r');
  c.vline(15, 6, 9, 'R');
  c.hline(11, 6, 6, 'R');
  c.px(13, 4, 'C').px(14, 3, 'W').px(15, 2, 'W');

  // Cottage body (warm cream stucco + wood timber)
  c.rect(9, 15, 24, 15, 'W');
  c.rect(10, 16, 22, 13, 'C');
  for (let row = 0; row < 7; row++) {
    c.hline(15 + row, 14 - row, 14 - row * 2, 'W');
  }
  c.rect(33, 15, 6, 15, 's');
  // Teal shingle roof
  for (let row = 0; row < 8; row++) {
    c.hline(22 + row, 7 + row, 13, 'e');
    c.px(22 - row, 7 + row, 'a');
    c.px(23 - row, 7 + row, 'E');
    c.px(34 + row, 7 + row, 'E');
  }
  c.hline(22, 7, 12, 'a');
  c.hline(8, 15, 25, 'E');

  // Cozy oak door + bone crest + brass knob
  c.rect(19, 20, 5, 10, 'b');
  c.hline(20, 19, 3, 'b');
  c.vline(23, 20, 10, 'd');
  c.px(22, 25, 'y');
  c.hline(20, 15, 3, 'y');

  // Glowing paned windows with teal shutters
  for (const wx of [11, 27]) {
    c.rect(wx, 19, 4, 5, 'h');
    c.vline(wx + 1, 19, 5, 'd');
    c.hline(wx, 21, 4, 'd');
    c.vline(wx - 1, 19, 5, 'e');
    c.vline(wx + 4, 19, 5, 'e');
  }

  // Side window
  c.rect(35, 19, 3, 4, 'h');
  c.hline(35, 21, 3, 'd');

  // Flowerbeds along front wall + landscaped bushes
  c.rect(9, 27, 8, 3, 'G');
  c.hline(9, 27, 8, 'g');
  c.px(10, 26, 'r').px(13, 26, 'y').px(15, 26, 'o');
  c.rect(26, 27, 8, 3, 'G');
  c.hline(26, 27, 8, 'g');
  c.px(27, 26, 'y').px(30, 26, 'r').px(32, 26, 'o');

  // Rounded corner shrubs
  c.oval(6, 27, 3, 3, 'G');
  c.oval(6, 26, 2, 2, 'g');
  c.px(5, 25, 'l');
  c.oval(41, 27, 3, 3, 'G');
  c.oval(41, 26, 2, 2, 'g');
  c.px(40, 25, 'l');

  c.outline('K');
});

// Level 4: Luxury Dog Villa — two-story upscale home with patio & architectural details.
const house4 = buildGrid(c => {
  c.groundShadow(24, 33, 22, 2);

  // Upper wing & balcony
  c.rect(12, 10, 24, 9, 'W');
  c.rect(13, 11, 22, 7, 'C');
  // Upper terracotta hip roof + gold finial
  for (let row = 0; row < 5; row++) {
    c.hline(14 - row, 9 - row, 20 + row * 2, 'r');
  }
  c.hline(14, 5, 20, 'o');
  c.hline(10, 9, 28, 'R');
  c.px(24, 3, 'y').px(24, 4, 'y');

  // Upper arched French windows
  for (const wx of [16, 22, 29]) {
    c.rect(wx, 12, 3, 5, 'h');
    c.hline(wx, 11, 3, 'y');
  }
  // Ornate upper balcony rail
  c.hline(14, 17, 20, 'y');
  c.hline(14, 18, 20, 'd');

  // Ground floor main villa facade
  c.rect(7, 19, 34, 10, 'W');
  c.rect(8, 20, 32, 8, 'C');
  // Side eaves
  c.hline(6, 19, 36, 'R');
  c.hline(7, 18, 34, 'r');
  // Architectural columns
  for (const cx of [8, 19, 28, 39]) {
    c.vline(cx, 20, 9, 'W');
    c.px(cx, 20, 'y');
  }
  // Grand arched oak double-doors
  c.rect(21, 21, 6, 8, 'b');
  c.hline(22, 20, 4, 'b');
  c.vline(24, 20, 9, 'd');
  c.px(23, 25, 'y').px(25, 25, 'y');
  // Warm arched ground windows
  for (const wx of [11, 15, 31, 35]) {
    c.rect(wx, 21, 3, 5, 'h');
    c.hline(wx, 20, 3, 'e');
  }

  // Flagstone patio & wide entrance steps
  c.rect(5, 29, 38, 3, 's');
  c.hline(5, 29, 38, 'W');
  c.rect(19, 29, 10, 4, 'C');
  c.hline(19, 30, 10, 's');
  c.hline(19, 32, 10, 'S');

  // Sculpted cypress trees & garden beds
  for (const tx of [4, 43]) {
    c.rect(tx - 1, 18, 3, 10, 'G');
    c.vline(tx, 16, 11, 'g');
    c.px(tx, 15, 'l');
  }
  c.hline(8, 28, 10, 'g');
  c.px(10, 27, 'r').px(14, 27, 'y');
  c.hline(30, 28, 10, 'g');
  c.px(33, 27, 'r').px(36, 27, 'y');

  c.outline('K');
});

// Level 5: Uno Manor — extravagant mansion with columns, landscaping & bone-shaped pool.
const house5 = buildGrid(c => {
  c.groundShadow(24, 34, 23, 1.5);

  // Grand manor wings (left & right) + central colonnade set high to leave lawn for the pool
  c.rect(4, 10, 40, 11, 'W');
  c.rect(5, 11, 38, 9, 'C');

  // Teal mansard side roofs + tall central pediment
  c.rect(3, 7, 13, 3, 'e');
  c.hline(4, 6, 11, 'a');
  c.rect(32, 7, 13, 3, 'e');
  c.hline(33, 6, 11, 'a');
  for (let row = 0; row < 6; row++) {
    c.hline(15 + row, 9 - row, 18 - row * 2, 'e');
  }
  c.hline(21, 3, 6, 'h');
  // Golden crest atop pediment
  c.px(23, 1, 'y').px(24, 1, 'h').px(25, 1, 'y');
  c.hline(22, 2, 4, 'y');
  // Pediment face + golden bone medallion
  for (let row = 0; row < 4; row++) {
    c.hline(17 + row, 9 - row, 14 - row * 2, 'W');
  }
  c.hline(22, 7, 4, 'y');
  c.px(21, 7, 'h').px(26, 7, 'h');

  // Four tall classical white columns across portico
  for (const cx of [16, 20, 27, 31]) {
    c.rect(cx, 10, 2, 11, 'W');
    c.vline(cx + 1, 11, 9, 's');
    c.hline(cx, 10, 2, 'y');
  }
  // Golden grand manor doors
  c.rect(22, 12, 4, 9, 'b');
  c.hline(22, 11, 4, 'y');
  c.px(23, 16, 'h').px(24, 16, 'h');

  // Lit palace windows on wings
  for (const wx of [6, 10, 35, 39]) {
    c.rect(wx, 12, 2, 5, 'h');
    c.hline(wx, 11, 2, 'y');
  }

  // Stone terrace apron + landscaping hedges
  c.rect(3, 21, 42, 2, 's');
  c.hline(3, 21, 42, 'W');
  for (const hx of [3, 6, 9, 38, 41]) {
    c.rect(hx, 18, 3, 3, 'G');
    c.px(hx + 1, 18, 'l');
  }
  c.px(4, 19, 'r').px(10, 19, 'y').px(39, 19, 'r').px(42, 19, 'y');

  // Foreground bone-shaped swimming pool with white stone coping!
  // Lobes bulge to y=25..28 and y=30..33 while the center channel pinches to y=27..31.
  c.oval(15, 27, 2.8, 2.1, 'W');
  c.oval(15, 31, 2.8, 2.1, 'W');
  c.oval(33, 27, 2.8, 2.1, 'W');
  c.oval(33, 31, 2.8, 2.1, 'W');
  c.rect(15, 27, 18, 5, 'W');
  // Bright blue pool water inside the bone shape
  c.oval(15, 27, 1.5, 1.3, 'U');
  c.oval(15, 31, 1.5, 1.3, 'U');
  c.oval(33, 27, 1.5, 1.3, 'U');
  c.oval(33, 31, 1.5, 1.3, 'U');
  c.rect(15, 28, 18, 3, 'U');
  // Sparkling water ripples
  c.hline(19, 29, 4, 'u');
  c.hline(25, 30, 5, 'u');
  c.px(15, 27, 'u').px(33, 31, 'u');

  c.outline('K');
});

export const houseArtworks: readonly PixelGrid[] = [
  house0,
  house1,
  house2,
  house3,
  house4,
  house5,
];
