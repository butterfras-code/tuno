import { departure } from '../storybook/departure.js';
// Yard Guard. She watches the tree with both ears, barks, runs out of puff, sees stars, and is very pleased when the yard is safe.
import { bump, clamp, ease, full, span } from '../storybook/napper.js';
import { INK, f1 } from './ink.js';
import { daisy } from './figure.js';
import { BODY, GAITS, runner } from './run.js';

const [left, top, size] = [-450, -50, 1480],
  FLOOR = 1316,
  // Her shoulder when she is on her feet, on the same floor.
  FEET = 262;
const shadow = (x, rx) => `<ellipse cx="${x}" cy="${FLOOR}" rx="${rx}" ry="28" fill="${INK}" opacity=".15"/>`;
const svg = (name, x, art) =>
  `<svg xmlns="http://www.w3.org/2000/svg" data-drawing="daisy/${name}" viewBox="${f1(left + x)} ${top} ${size} ${size}" role="img"><title>Daisy guarding the yard</title><g stroke-linejoin="round" stroke-linecap="round">${art}</g></svg>`;

// bark, bonk and glad: ms since it began, or -1. tired, dizzy and joy: 0..1.
// stand: 0 sitting, 1 leaning into the first step.
export function guard({ bark = -1, bonk = -1, glad = -1, tired = 0, dizzy = 0, joy = 0, clock = 0, still = false, stand = 0 } = {}) {
  const k = bark < 0 || bark > 420 ? 0 : bark < 70 ? ease(bark / 70) : 1 - ease((bark - 120) / 300),
    hit = bonk < 0 ? 0 : Math.exp(-bonk / 150) * ease(bonk / 40) * 1.15,
    pant = still ? 0.5 : 0.5 + 0.5 * Math.sin(clock * 0.021),
    w = still ? 0.6 : Math.sin(clock * 0.006),
    spin = still ? 2 : clock * 0.009,
    on = Math.min(1, stand),
    up = (1 - 0.85 * tired) * (1 - dizzy) * (1 - joy) * (1 - on),
    puff = tired * (1 - dizzy) * (1 - joy),
    scan = still ? 0 : Math.sin(clock / 900) * up,
    // One ear turns on its own now and then. It hears things.
    ping = still ? 0 : bump(clock % 4300, 2600, 2900) * up,
    wag = still || glad < 0 ? 0 : joy * (0.5 - 0.5 * Math.cos(clock / 82));
  return svg(
    'guard',
    0,
    shadow(330, 380) +
      daisy(
        full({
          gaze: [-5 * up + 2 * scan - 1 * joy - 4 * on + dizzy * 5 * Math.cos(spin), -5 * up + dizzy * 5 * Math.sin(spin) + 3 * puff],
          head: [
            -8 * up - 16 * k + 12 * dizzy * w - 30 * stand,
            -10 * up - 22 * k + puff * (24 + 5 * pant) + 26 * dizzy + 44 * hit - 6 * joy + 18 * stand,
            9 * up + 7 * k - 4 * puff + dizzy * (12 * w - 3) - 9 * hit + 4 * joy + 4 * stand,
          ],
          ear: 8 * up - 22 * k - 10 * puff - 9 * dizzy - 14 * hit - 9 * joy,
          ears: [-14 * ping, 0],
          brow: 4 * up + 3 * k + 5 * dizzy + 3 * joy,
          mouth: Math.max(0.95 * k, puff * (0.62 + 0.2 * pant), (0.34 + 0.08 * w) * dizzy, (0.68 + (still ? 0 : 0.06 * pant)) * joy, 0.12 * on),
          tongue: Math.max(0, puff, 0.6 * dizzy, joy) * (1 - k),
          blink: clamp(Math.max(hit * 1.4, 0.3 * puff * (1 - k), 0.3 * dizzy)),
          breath: 0.9 * k + pant * (0.2 + 0.7 * tired),
          wag,
          swing: 14 * k + 7 * dizzy * w,
        }),
        { left: true },
      ),
  );
}

// Sent home. A bonk, stars, then she gets up, and trots off to screen left with her tail up, as though it was her idea.
// The page mirrors her when she guards from the other side.
const UP = 1150,
  AWAY = UP + 380,
  SPEED = 1.5;
export const GONE = 3300;
export function leaves(t, clock = 0) {
  const swap = clamp((t - UP - 160) / 70),
    go = Math.max(0, t - AWAY),
    { phase, plant, x: travel } = departure(go, SPEED / BODY, GAITS.trot.length, GAITS.trot.down, 0.44),
    x = BODY * travel,
    run = span(go, 0, 300);
  const seated = guard({
    dizzy: span(t, 120, 380) * (1 - span(t, UP - 260, UP - 60)),
    bonk: t,
    stand: 1.1 * span(t, UP - 40, UP + 190),
    clock,
  });
  const walker = runner({
    gait: 'trot',
    phase, plant: go > 0 ? plant : null,
    rest: 1 - run,
    sit: 0.62 * (1 - span(t, UP + 150, UP + 400)),
    tailSwing: 5 * run * Math.sin(clock / 130),
    look: { gaze: [-4, 0], mouth: 0.25 * run, tongue: 0, brow: 3, ear: 4 * run },
    id: 'walk',
  });
  // She trots on the spot, and the frame slides the other way.
  const moving = svg('walk', x, shadow(FEET + 190, 420) + `<g transform="translate(${FEET} ${FLOOR})">${walker.svg}</g>`);
  return { seated, moving, over: 1 - clamp(swap * 2 - 1), under: clamp(swap * 2) * (1 - span(t, GONE - 420, GONE - 20)) };
}
