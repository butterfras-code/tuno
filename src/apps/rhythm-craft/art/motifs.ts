export function flipSpriteH(sprite: readonly string[]): readonly string[] {
  return sprite.map(row => [...row].reverse().join(''));
}

// Peeking tUno squirrel facing LEFT (sits on the right side peeking toward the bed/throne).
export const SQUIRREL_PEEK_RIGHT: readonly string[] = [
  '..KK..KK.....',
  '.KfqKKqfK.KK.',
  '.KqQqqQqfKqfK',
  '.KfffffffKfqK',
  '.KffWKqqqKqfK',
  'KmmqKKmmKqqfK',
  '.KmmmmmqKqqK.',
  '..KKqqqKKqfK.',
  '.KmKmmqqqqK..',
  '.KKKmmqqQK...',
  '..KqqqqqK....',
  '..KKKKKK.....',
];

export const SQUIRREL_PEEK_LEFT: readonly string[] = flipSpriteH(SQUIRREL_PEEK_RIGHT);

// Small horizontal bone emblem (9x4) for doghouse nameplate / accents.
export const BONE_EMBLEM: readonly string[] = [
  'KK.....KK',
  'KWWWWWWWK',
  'KCCCCCCCK',
  'KK.....KK',
];

// Crisp 5x5 paw print (toe beans + center pad) in warm cream.
export const PAW_PRINT: readonly string[] = [
  '.W.W.',
  'W.W.W',
  '.WWW.',
  'WWWWW',
  '.CCC.',
];

// Ornate golden crown with crimson center gem (9x5).
export const ROYAL_CROWN: readonly string[] = [
  '.K..K..K.',
  'KyKKhKKyK',
  'KyhYrYhYK',
  'KyyyyyyYK',
  'KKKKKKKKK',
];

// Mini 5x5 green tennis ball for the launcher hopper & airborne ball.
export const MINI_TENNIS_BALL: readonly string[] = [
  '.KKK.',
  'KTWTk',
  'KWtWK',
  'KtWTK',
  '.KKK.',
];

// Mini personal chef bust (9x9) framed inside the Doggy Diner service window.
export const CHEF_BUST: readonly string[] = [
  '..KKKKK..',
  '.KWWWWWK.',
  '.KCCCCCK.',
  '..KmmnK..',
  '..KmKmK..',
  '.KWWWWWK.',
  'KWkWWWkWK',
  'KWWWWWWWK',
];
