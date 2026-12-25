// How Trooper asks for his ice cube, and what he does when it lands.
import { clamp, ease, keys, pulse } from './time.js';

const blinkAt = (t, ...at) => Math.max(0, ...at.map((b) => 1 - Math.abs(t - b) / 110));

// The begging hop: a small dip, then both front paws leave the floor together by about an inch, and land
// where they were. His seat stays down.
const INCH = 42;
const UP = [
  [-150, 0],
  [-60, -0.2],
  [70, 1],
  [130, 1],
  [260, 0],
  [320, -0.16],
  [430, 0],
];
const height = (t, hops) => {
  const at = hops.findLast((h) => t >= h - 150);
  return at === undefined || t > at + 430 ? 0 : keys(t - at, UP);
};
export function hop(t, hops) {
  const h = height(t, hops),
    late = height(t - 70, hops),
    air = Math.max(0, h);
  const paw = (delay) => {
    const a = Math.max(0, height(t - delay, hops));
    return INCH * a + 20 * Math.sin((Math.PI / 2) * a) * a;
  };
  return {
    air,
    lift: INCH * air + 30 * Math.min(0, h),
    pawN: paw(0),
    pawF: paw(18),
    ears: h - late, // they arrive a moment after the rest of him
  };
}

// The catch, on one clock. The cube reaches his lips at CONTACT.
export const CONTACT = 1400,
  TOSS = 680,
  FULL = 9200;
const BITES = [2050, 2340, 2640, 2960],
  HELD = 1.4;
export function ice(t) {
  const crunch = BITES.reduce(
    (m, b) => Math.max(m, t > b - 150 && t < b + 30 ? ease((t - b + 150) / 110) * (1 - ease((t - b + 30) / 60)) : 0),
    0,
  );
  const u = clamp((t - TOSS) / (CONTACT - TOSS)),
    // too cold, all at once
    freeze = pulse(t, 3260, 4180, 120),
    shiver = freeze * Math.sin(t / 17);
  const lids = Math.max(blinkAt(t, 250, 1460, 7050, 8300), freeze, pulse(t, 4900, 5500, 160));
  const [x, y] = keys(t, [
    [0, [0, 0]],
    [600, [-4, -4]],
    [1150, [-6, 8]],
    [1360, [-26, -14]],
    [1520, [0, 6]],
    [1800, [0, 0]],
    [3200, [0, 0]],
    [3320, [4, 16]],
    [4150, [4, 16]],
    [4500, [0, -4]],
    [5600, [0, 0]],
    [6200, [-6, 18]],
    [6900, [-6, 18]],
    [7300, [-2, -6]],
  ]);
  return {
    gaze: keys(t, [
      [0, [-2, -3]],
      [500, [-10, -8]],
      [900, [-11, -7]],
      [1300, [-3, 3]],
      [1500, [0, 2]],
      [4500, [0, 0]],
      [5900, [0, 0]],
      [6150, [-3, 8]],
      [6900, [-3, 8]],
      [7200, [-6, -9]],
    ]),
    near: lids,
    far: lids,
    worry: keys(t, [
      [0, 0.3],
      [500, 0.9],
      [1300, 0],
      [3200, 0],
      [3300, 1],
      [4200, 1],
      [4500, 0],
      [6000, 0],
      [6300, 0.4],
      [7200, 1],
    ]),
    mouth: Math.max(
      keys(t, [
        [900, 0],
        [1230, 1],
        [1380, 1],
        [1440, 0.3],
        [1900, 0.26],
        [1960, 0],
      ]),
      crunch * 0.55,
      keys(t, [
        [4300, 0],
        [4500, 0.35],
        [5400, 0.3],
        [5700, 0.42],
        [6000, 0.4],
        [6200, 0],
      ]),
    ),
    teeth: pulse(t, 1000, 1480, 80),
    lick: Math.max(pulse(t, 4380, 4760, 120), pulse(t, 4860, 5300, 130)),
    lickAt:
      t < 4820
        ? keys(t, [
            [4380, 0.1],
            [4760, 0.6],
          ])
        : keys(t, [
            [4860, 0.95],
            [5300, 0.35],
          ]),
    earN:
      keys(t, [
        [0, 0],
        [450, 9],
        [1300, 9],
        [1420, -8],
        [1700, 2],
        [3200, 2],
        [3300, -11],
        [4150, -11],
        [4500, 3],
        [7000, 0],
        [7300, 8],
      ]) +
      crunch * 5 +
      shiver * 2,
    earF:
      keys(t, [
        [0, 0],
        [450, 8],
        [1300, 8],
        [1420, -7],
        [1700, 2],
        [3200, 2],
        [3300, -9],
        [4150, -9],
        [4500, 2],
        [7000, 0],
        [7300, 7],
      ]) +
      crunch * 4 -
      shiver * 2,
    head: [x + shiver * 3, y - crunch * 5],
    turn:
      keys(t, [
        [0, 0],
        [600, 5],
        [1100, 9],
        [1380, -3],
        [1700, 0],
        [3200, 0],
        [3350, -5],
        [4150, -5],
        [4500, 4],
        [5600, 0],
        [6200, -9],
        [6900, -9],
        [7300, 9],
        [9200, 10],
      ]) +
      shiver * 2.6 -
      crunch * 2,
    wag:
      keys(t, [
        [0, 2],
        [600, 5],
        [1400, 2],
        [1700, 7],
        [3200, 5],
        [3300, 0],
        [4200, 0],
        [4500, 9],
        [6000, 8],
        [7200, 3],
        [9200, 5],
      ]) * Math.sin(t / 82),
    breath: 0.5 + 0.5 * Math.sin(t / 380),
    treat: t < TOSS || t >= 2060 ? [0, 0, 12, 0] : [0, 0, 12 - 388 * (1 - u), HELD + 0.35 * (1 - u)],
    chips: t,
  };
}
// In practice he skips the frozen moment: catch, crunch, lick, smile.
const CUT = 3050,
  RESUME = 4350;
export const QUICK = 4750;
export const quick = (t) => (t <= CUT ? { pose: ice(t) } : { pose: ice(CUT), next: ice(t - CUT + RESUME), mix: ease((t - CUT) / 200) });

// Crushed ice flying off each bite, and the one chip he missed. One path, so the element count never changes.
const CHIP = [
  [-14, -6],
  [4, -14],
  [15, 4],
  [-3, 14],
];
export function chips(t, missed, [mx, my]) {
  let d = '';
  const chip = (x, y, turn, size) => {
    const c = Math.cos(turn) * size,
      s = Math.sin(turn) * size;
    d += 'M' + CHIP.map(([a, b]) => (x + a * c - b * s).toFixed(1) + ' ' + (y + a * s + b * c).toFixed(1)).join('L') + 'Z';
  };
  BITES.forEach((bite, j) => {
    const ms = t - bite,
      s = ms / 1000;
    if (ms < 0 || ms > 620) return;
    for (let i = 0; i < 6; i++) {
      const a = ((-150 + i * 24 + ((j * 17) % 20)) * Math.PI) / 180,
        v = 430 + ((i * 37 + j * 53) % 5) * 70;
      chip(
        mx + Math.cos(a) * v * s,
        my + Math.sin(a) * v * s + 1500 * s * s,
        ((i * 50 + ms * 0.5) * Math.PI) / 180,
        ((13 + ((i * 7 + j * 3) % 9)) * (1 - ms / 900)) / 14,
      );
    }
  });
  if (missed > 3000 && missed < FULL) {
    const fall = Math.min(1, (missed - 3000) / 300);
    chip(200 - 110 * fall, 500 + 520 * fall * fall, 0, 1.9 * (1 - ease((missed - 8500) / 600)));
  }
  return `<path class="ice-chips" d="${d}" fill="#dff5fc" stroke="#2f5d7a" stroke-width="7"/>`;
}
