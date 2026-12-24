// Biscuit catch, head shake, and settling down to eat it. ms counts from the throw.
// The app's catchPose drives the hop; contact stays at 74% of its 450 ms slot.
// SNACK is where the story can stop early: after the shake he is sitting, looking at you, biscuit in his mouth.
export const CONTACT = 333,
  SNACK = 2200,
  CATCH = 10200;
export function caught(ms, raised, catchPose) {
  const s = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)),
    f = Math.min(1, ms / CONTACT),
    a = Math.max(0, ms - CONTACT),
    m = catchPose(f, a, raised),
    hit = ms >= CONTACT ? 1 : 0,
    w = 1 - f;
  const S = Math.sin,
    at = (t, d) => s((a - t) / d),
    ring = (d, p) => hit * Math.exp(-a / d) * S(a / p);
  // the catch: dip, reach, snap
  const open = s((f - 0.34) / 0.36) * (1 - s(a / 70)),
    reach = s((f - 0.45) / 0.5) * (1 - s(a / 210)),
    dip = s(f / 0.22) * (1 - s((f - 0.26) / 0.3)),
    hop = ((1 - raised) * m.up) / 0.36;
  const thud = hit * Math.exp(-(((a - 95) / 80) ** 2));
  // the shake: about four and a half swings a second; ears, tag and biscuit trail the skull
  const A = at(560, 130) * (1 - at(1260, 300)),
    ph = (a - 560) * 0.0285,
    sw = (d) => A * S(ph - d);
  // sitting tall, showing you
  const proud = at(1560, 280) * (1 - at(2300, 500));
  // down on the bed, paws on the biscuit
  const up = at(8750, 850),
    down = at(2350, 1050) * (1 - up),
    low = at(3250, 450) * (1 - at(7050, 480)),
    paws = at(3150, 380) * (1 - at(6900, 350));
  const T = [3850, 4430, 5010, 5750, 6330],
    bites = T.map((t) => {
      const p = (a - t) / 330;
      return p <= 0 || p >= 1 ? 0 : p < 0.62 ? s(p / 0.62) : 1 - s((p - 0.62) / 0.38);
    }),
    bite = bites.reduce((x, y) => x + y, 0),
    done = T.filter((t) => a >= t + 300).length;
  const side = [0, 1, -1, 1, -1].reduce((v, k, i) => v + (k - v) * at(T[i] - 190, 260), 0) * low;
  const munch = at(6640, 60) * (1 - at(7060, 80)) * (0.5 - 0.5 * Math.cos((a - 6640) * 0.03));
  const peek = at(5230, 130) * (1 - at(5560, 130)),
    glad = at(7250, 350) * (1 - up),
    blinkAt = (t) => (a > t && a < t + 200 ? S((Math.PI * (a - t)) / 200) : 0);
  const held = hit * (done < 5 ? 1 : 0),
    you = Math.min(1, 0.45 * at(430, 200) + 0.55 * at(1500, 320));
  const burst = [
    [45, 136, 480 - 215 * raised, 190],
    [640, 215, 440, 400],
    [860, 215, 440, 430],
    [1080, 215, 440, 400],
    [1300, 215, 440, 300],
    ...T.map((t) => [t + 290, 285, 985, 200]),
  ]
    .filter((b) => a >= b[0] && a < b[0] + 520)
    .pop();
  const wag =
    (at(1560, 200) * (1 - at(2500, 300)) + at(7250, 250) * (1 - at(8650, 250))) *
    (0.5 - 0.5 * Math.cos(a * 0.0145));
  return {
    turn: Math.max(0, Math.min(1, 1 - you * (1 - up) * (0.97 - 0.12 * low) + 0.3 * sw(0))),
    beg: Math.max(raised * (1 - at(230, 400)), 0.62 * m.up * (1 - raised)),
    press: [26 * paws, -40 * paws - 9 * bite * low],
    liftL: [-5 * hop, -30 * hop],
    liftR: [0, -6 * hop],
    pawL: 0,
    pawR: 0,
    down,
    chin: 0.9 * low,
    hold: at(3300, 130) * (1 - at(6860, 120)),
    gaze: [
      (-10 + 3 * f) * (1 - at(20, 150)) * (1 - hit * 0.2) - 7 * up,
      (-6 + 9 * f) * (1 - at(0, 140)) - 2 * proud - 5 * peek - 2 * up,
    ],
    head: -5 * dip + 13 * reach - 7 * thud + 14 * sw(0.35) - 2 * proud + (9 + 8 * side) * low + 3 * glad,
    headX: 9 * dip - 20 * reach + 10 * thud + 21 * sw(0) + 6 * side,
    headY:
      12 * dip -
      14 * reach +
      30 * thud +
      24 * m.absorb * (1 - raised) +
      7 * A -
      9 * proud +
      (16 - 13 * bite - 16 * peek) * low -
      3 * glad +
      3 * munch,
    lean: 1.7 * thud - 2.1 * sw(0),
    mouth: Math.max(1.3 * open, held * 0.45 * at(0, 40) + 0.5 * bite, munch * 0.4, 0.9 * glad),
    blink: Math.min(
      1,
      Math.max(
        0.9 * hit * s(a / 45) * (1 - at(120, 90)),
        A > 0.15 ? s((A - 0.15) / 0.35) : 0,
        low > 0.5 && a < 6950 ? (1 - peek) * s((low - 0.5) / 0.4) : 0,
        blinkAt(1900),
        blinkAt(2750),
        blinkAt(7900),
        blinkAt(9500),
      ),
    ),
    earR:
      -13 * s(f / 0.4) * (1 - hit * at(0, 90)) + 17 * ring(150, 55) + 27 * sw(1.25) + 5 * proud + 4 * glad,
    earL: 7 * s(f / 0.4) * (1 - hit * at(0, 90)) - 11 * ring(150, 55) + 27 * sw(1.25) - 4 * proud - 3 * glad,
    browR: 9 * s(f / 0.35) * (1 - at(0, 80)) + 6 * proud + 5 * glad + 6 * peek,
    browL: 6 * s(f / 0.35) * (1 - at(0, 80)) + 6 * proud + 5 * glad + 6 * peek,
    tag: -6 * reach + 18 * ring(210, 70) + 27 * sw(1.7),
    tail: 3 + 10 * down - 30 * wag,
    breath: 0.5 - 0.5 * Math.cos(a / 640),
    treat: [
      -440 * w * (1 + 0.4 * f),
      175 * w * (1 - 0.2 * w),
      170 * w - 6 * (1 - low) + 9 * sw(0.8),
      (done < 5 ? 1 : 0) * (0.25 + 0.75 * s(f / 0.16)),
    ],
    eaten: [0, 0.2, 0.38, 0.55, 0.7, 0.7][done],
    crumbs: burst ? [(a - burst[0]) / 520, ...burst.slice(1)] : [0, 0, 0, 0],
  };
}
