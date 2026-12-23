// Normalized channels in the two Practice drawings. All durations come from
// the calling surface. The reward marker and the preview toy own contact time.
export function smooth(x) {
  return x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
}
export const present = {
  front: 0,
  yaw: 0,
  angle: 0,
  dx: 0,
  dy: 0,
  blink: 0,
  gaze: 0,
  gy: 0,
  earL: 0,
  earR: 0,
  tag: 0,
  wag: 0,
  joy: 0,
  pride: 0,
  interest: 0,
  jaw: 0,
  grip: 0,
  receive: 0,
  tongue: 1,
  smile: 0,
  nearLift: 0,
  farLift: 0,
  nearStep: 0,
  farStep: 0,
  shoulder: 0,
  body: 0,
  up: 0,
  absorb: 0,
  load: 0,
  lean: 0,
  prone: 0,
  chin: 0,
  sleep: 0,
  beg: 0,
};
export function blend(a, b, t) {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const m = {};
  for (const k in present) m[k] = a[k] + (b[k] - a[k]) * t;
  return m;
}

// Different support and weight-transfer curves on the way up and down.
// t is the fraction of the available wake or settle slot.
export function floorPose(t, rising) {
  const s = rising ? 1.12 + t * 2.76 : 5.86 + t * 2.07;
  const ramp = (a, b) => smooth((s - a) / (b - a));
  const step = (a, b, c, d) => (rising ? 1 - ramp(a, b) : ramp(c, d));
  const chin = step(1.7, 2.45, 7.07, 7.93),
    sleep = step(1.12, 1.46, 7.25, 7.86);
  const shift = rising ? ramp(2.19, 2.57) - ramp(2.82, 3.45) : ramp(6.04, 6.55) - ramp(6.86, 7.29);
  const brace = rising ? ramp(2.28, 2.62) - ramp(2.78, 3.45) : ramp(6.36, 6.83) - ramp(6.94, 7.29);
  return {
    ...present,
    chin,
    sleep,
    blink: smooth((sleep - 0.18) / 0.72),
    gy: chin * 1.8,
    prone: step(2.52, 3.88, 5.86, 7.18),
    nearStep: step(2.38, 2.88, 6.58, 7.14),
    farStep: step(2.9, 3.4, 6.06, 6.55),
    dx: -(rising ? 8.4 : 5.2) * shift,
    dy: -(rising ? 16 : 17) * brace,
    earL: rising ? 10 * Math.exp(-(((s - 1.64) / 0.12) ** 2)) : 0,
    earR: 3 * sleep,
  };
}

export function expression(value, t = 1) {
  const m = { ...present };
  if (value === 'sleep') return floorPose(1, false);
  if (value === 'rest') return m;
  const lift = value === 'beg',
    happy = value === 'happy';
  // Gaze, folded ears and pendant reach their limits at different times.
  const attention = smooth(t / 0.47),
    tilt = smooth((t - 0.1) / 0.75);
  m.interest = tilt;
  m.gaze = (happy ? 1 : -2.7) * attention;
  m.gy = -attention;
  m.angle = (lift ? 9 : happy ? -4 : 7.2) * tilt;
  m.tag = -7 * smooth((t - 0.32) / 0.68);
  m.earL = 5 * smooth((t - 0.22) / 0.74);
  m.earR = -3 * smooth((t - 0.17) / 0.71);
  if (lift) {
    m.beg = smooth(t);
    m.nearLift = smooth((t - 0.08) / 0.92);
    m.farLift = smooth(t / 0.92);
    m.dy = -28 * m.beg;
    m.dx = 9 * m.beg;
  }
  if (happy) {
    m.joy = 1;
    m.smile = 1;
    m.pride = 0.85;
    m.blink = 0.1;
  }
  return m;
}

// Quick Catch, retimed about the bite. Keep the supported sit-pretty pose
// when already raised. A marker launched from rest gets the small bounce.
export function catchPose(flight, after, raised) {
  const t = 0.53 * flight + after / 1000;
  const ramp = (a, b) => smooth((t - a) / (b - a));
  const win = (a, b, c, d) => ramp(a, b) - ramp(c, d);
  const lift = (d) => 0.36 * win(0.295 + d, 0.538 + d, 0.557 + d, 0.797 + d);
  const up = lift(-0.02),
    lean = win(0.16, 0.304, 0.32, 0.518);
  const absorb = 0.42 * Math.exp(-(((t - 0.84) / 0.114) ** 2));
  const seek = win(0.186, 0.375, 0.32, 0.53);
  const follow = win(0.045, 0.22, 0.52, 0.74);
  const joy = win(0.06, 0.22, 0.37, 0.62);
  return {
    ...present,
    up,
    lean,
    absorb,
    joy,
    front: ramp(0.13, 0.495),
    beg: raised,
    nearLift: raised + (1 - raised) * lift(0.009),
    farLift: raised + (1 - raised) * lift(-0.033),
    dx: 9 * raised - 5 * lean - 10 * up - 3 * seek,
    dy: -28 * raised + 11 * lean - 32 * up + 13 * absorb,
    jaw: win(0.276, 0.425, 0.454, 0.588),
    grip: ramp(0.48, 0.55),
    // Leave space for the ordinary biscuit through contact. The score's
    // marker duration and the Classic jaw curve remain independent.
    receive: win(0.295, 0.35, 0.567, 0.636),
    tongue: 1 - ramp(0.16, 0.3),
    angle: 3.5 * up - 2.7 * seek,
    earL: -7 * joy + up * 9 - 7 * absorb,
    earR: 5 * joy - up * 10 + 9 * absorb,
    tag: 15 * up - 13 * absorb,
    blink: 0.32 * absorb,
    interest: 1,
    pride: ramp(0.55, 0.79),
    gaze: -follow * 3.5 * (1 - ramp(0.29, 0.53)),
    gy: follow * (0.54 + 1.85 * ramp(0.35, 0.53)),
  };
}
