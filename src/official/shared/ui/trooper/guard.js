// Yard Guard. He watches the tree, barks with his whole ribcage, runs out of puff, sees stars, and wiggles when the
// yard is safe.
import { body, GROUND, WALK, walkIn } from './walk.js';
import { trooper } from './figure.js';
import { rear } from './rear.js';
import { wiggle, LENGTH } from './wiggle.js';
import { clamp, ease, keys } from './time.js';

const [left, top, size] = [-265, -95, 1190];
const BOX = [left, top, size, size].join(' ');
// The good news takes a moment to reach him. The wiggle starts from the pose he waits in.
const NEWS = 380,
  START = 430;

// bark, bonk and glad: ms since it began, or -1. tired, dizzy and joy: 0..1.
// stand: 0 sitting, 1 on his feet, looking where he is about to go.
export function guard({ bark = -1, bonk = -1, glad = -1, tired = 0, dizzy = 0, joy = 0, clock = 0, still = false, stand = 0 } = {}) {
  if (glad >= NEWS && !still) return wiggle(Math.min(LENGTH, glad - NEWS + START), { drawing: 'trooper/guard' }).replace(/viewBox="[^"]*"/, `viewBox="${BOX}"`);
  const k = bark < 0 || bark > 420 ? 0 : bark < 70 ? ease(bark / 70) : 1 - ease((bark - 120) / 300),
    hit = bonk < 0 ? 0 : Math.exp(-bonk / 150) * ease(bonk / 40) * 1.15,
    pant = still ? 0.5 : 0.5 + 0.5 * Math.sin(clock * 0.021),
    w = still ? 0.6 : Math.sin(clock * 0.006),
    spin = still ? 2 : clock * 0.009,
    up = (1 - 0.85 * tired) * (1 - dizzy) * (1 - joy) * (1 - Math.min(1, stand)),
    puff = tired * (1 - dizzy) * (1 - joy),
    scan = still ? 0 : Math.sin(clock / 900) * up,
    smile = still ? joy : 0,
    wag = still ? 0 : 3 * up * Math.sin(clock / 190) + 5 * joy * Math.sin(clock / 82);
  return trooper({
    drawing: 'trooper/guard',
    title: 'Trooper guarding the yard',
    box: BOX,
    rib: Math.min(1, k * 1.2),
    lean: 0.6 * k,
    bend: 0.1 * up + 0.07 * dizzy * w,
    headTurn: 15 * up + 9 * k - 5 * puff + dizzy * (14 * w - 3) - 9 * hit + 2 * joy + 8 * stand,
    headAt: [-12 * up - 8 * k + 12 * dizzy * w - 26 * stand, -18 * up - 20 * k + puff * (26 + 4 * pant) + 34 * dizzy + 40 * hit + 10 * stand],
    rise: 96 * stand,
    rear: stand > 0 ? rear({ stand, wag, swing: 50, shoulder: 16, tail: 0.1, whirl: 0.3 }).svg : '',
    wag,
    breath: k * 2.4 + pant * (0.3 + 1.3 * tired),
    tap: [{ lift: 14 * k }, 0],
    look: {
      gaze: [
        -10 * up + 4 * scan - 5 * joy - 9 * stand + dizzy * 9 * Math.cos(spin),
        -9 * up + joy + dizzy * 8 * Math.sin(spin) + 3 * puff,
      ],
      blink: [0.42, 0.16].map((lid) => Math.max(Math.min(1, hit * 1.4), 0.34 * puff * (1 - k), lid * dizzy, 0.24 * smile)),
      worry: (0.55 * up + 0.4 * k + 0.7 * puff + 0.6 * dizzy) * (1 - smile),
      mouth: Math.max(k, puff * (0.62 + 0.2 * pant), (0.34 + 0.08 * w) * dizzy, 0.6 * smile, 0.12 * stand),
      teeth: k,
      earN: 11 * up - 19 * k - 9 * puff - 8 * dizzy - 12 * hit - 5 * joy,
      earF: 10 * up - 16 * k - 8 * puff - 9 * dizzy - 10 * hit - 5 * joy,
    },
  });
}

// Sent home. A bonk, stars, he gets up, shakes it off and walks away to screen left.
// The page mirrors him when he guards from the other side.
const UP = 1150,
  AWAY = UP + 420,
  SPEED = 1.25;
export const GONE = 3300;
const s = (x, d) => ease(x / d);
const SCALE = 0.94,
  WALK_X = -34;
export function leaves(t, clock = 0) {
  const swap = clamp((t - UP - 300) / 70),
    go = Math.max(0, t - AWAY),
    distance = ms => SPEED * (ms < 420 ? ms * ms / 840 : ms - 210),
    x = distance(go),
    run = s(go, 300);
  const seated = guard({
    dizzy: s(t - 120, 260) * (1 - s(t - UP + 260, 200)),
    bonk: t,
    stand: keys(t, [
      [UP - 90, 0],
      [UP + 215, 1.06],
      [UP + 260, 1],
    ]),
    clock,
  });
  const walker = body({
    ...walkIn(go, {
      at: ms => -distance(Math.max(0, ms)) / SCALE,
      run: ms => s(ms, 300),
      cadence: WALK * SCALE / SPEED,
      phase0: 0.48,
      fromRest: true,
    }),
    run,
    neck: 34 - 12 * run,
    pitch: -2,
    sink: 14 * (1 - s(t - UP - 300, 260)),
    wag: 0.5 * run,
    wagAt: clock / 130,
    look: { gaze: [-4, 0], ear: -4, worry: 0.6 * (1 - run), mouth: 0.25 * run },
    uid: 'trooper-w',
  });
  // He walks on the spot; the frame slides the other way.
  const moving =
    `<svg xmlns="http://www.w3.org/2000/svg" data-drawing="trooper/walk" viewBox="${left + x} ${top} ${size} ${size}"><g transform="translate(${WALK_X} ${1004 - GROUND * SCALE}) scale(${SCALE})" stroke-linejoin="round" stroke-linecap="round">` +
    `<ellipse cx="740" cy="${GROUND + 4}" rx="480" ry="30" fill="#5b3a33" opacity=".16"/>${walker.svg}</g></svg>`;
  return { seated, moving, over: 1 - clamp(swap * 2 - 1), under: clamp(swap * 2) * (1 - s(t - GONE + 420, 400)) };
}
