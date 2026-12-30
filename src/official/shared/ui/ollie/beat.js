import { smooth } from './engine.js';

// One paw takes two clicks to press, roll up at the wrist, fold back at
// the elbow and settle. The other paw is one click ahead.
function stroke(t) {
  const rise = (start, end) => smooth((t - start) / (end - start));
  return {
    press: 1 - rise(.06, .26) + rise(1.82, 2),
    wrist: rise(.08, .64) - rise(.91, 1.78),
    elbow: rise(.4, 1.08) - rise(1.16, 1.95),
    lift: rise(.52, 1.06) - rise(1.16, 1.94),
  };
}

export function biscuits(index, fraction) {
  const t = (index % 2 + fraction + 2) % 2;
  return { left: stroke(t), right: stroke((t + 1) % 2) };
}

// Each drawing has its own joint heights. Bend the sleeve of fur between
// them, but carry the toes as one piece rolling over the planted toe.
export function knead(pose, near, classic, skin) {
  const { press, wrist, elbow, lift } = pose;
  const [shoulderY, elbowY, wristY, wristX, floor] = classic
    ? (near ? [205, 232, 263, 149, 285] : [213, 235, 260, 124, 282])
    : (near ? [272, 335, 422, 207, 457] : [270, 332, 416, 174, 451]);
  const size = classic ? .5 : 1;
  const toeX = classic ? (near ? 131 : 106) : (near ? 180 : 149);
  // First lift the heel around the toe. The elbow takes the weight later.
  const angle = -.86 * wrist + .04 * elbow;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  return d => d.replace(/(-?[\d.]+)[ ,]+(-?[\d.]+)/g, (_, a, b) => {
    const x = +a, y = +b;
    const [u, v] = skin ? skin(x, y) : [x, y];
    const hand = smooth((y - elbowY) / (wristY - elbowY));
    const arm = smooth((y - shoulderY) / (elbowY - shoulderY)) * (1 - hand);
    const dx = x - toeX, dy = y - floor;
    const rollX = (cos - 1) * dx - sin * dy;
    const rollY = sin * dx + (cos - 1) * dy;
    const pad = smooth((y - wristY) / (floor - wristY));
    const px = u + size * (arm * (near ? 15 : 10) * elbow - hand * 2 * lift)
      + hand * rollX + pad * (x - wristX) * .07 * press;
    // Draw the forearm up behind the wrist without pulling the toes off the floor.
    const flex = smooth((y - shoulderY) / (wristY - shoulderY)) * (1 - pad);
    const py = v - size * 11 * wrist * flex + size * (arm * (4 * press - 15 * elbow) - hand * 26 * lift)
      + hand * (rollY + 4 * size * press * (1 - pad));
    return Math.round(px * 100) / 100 + ' ' + Math.round(py * 100) / 100;
  });
}

// The root leads on the way up. The tip catches up at the crest, then
// hangs back on the way down and snaps into place on the click.
export function whip(fraction) {
  const phase = Math.PI * fraction;
  const lift = Math.sin(phase) ** 2;
  return { lift, lag: lift * Math.sin(2 * phase) };
}

// Bend the foreground curl around its spine. The last section follows
// the tangent of the arc, and the return behind the hip stays fixed.
export function curlPoint(x, y, lift, lag) {
  const distance = 355 - x;
  if (distance <= 0 || !lift) return [x, y];
  // Two circular arcs share a tangent at the first ring. Opposite lag
  // on the two sections lets the tip uncurl without stretching the stripes.
  let angle = 0, u = 355, v = 437;
  function bend(length, turn) {
    const half = turn / 2;
    const chord = Math.abs(half) < 1e-6 ? length : length * Math.sin(half) / half;
    u -= chord * Math.cos(angle + half);
    v -= chord * Math.sin(angle + half);
    angle += turn;
  }
  const root = Math.min(distance, 70);
  bend(root, (.59 * lift + .34 * lag) * root / 70);
  if (distance > root) {
    const tip = Math.min(distance - root, 68);
    bend(tip, (.62 * lift - 1.14 * lag) * tip / 68);
    bend(distance - root - tip, 0);
  }
  return [u - (y - 437) * Math.sin(angle), v + (y - 437) * Math.cos(angle)];
}
