// Both drawings sample the same audio phase. At contact one paw bears the
// weight while the other is already up, ready for the next beat.
export function biscuits(index, fraction) {
  const left = (1 - Math.cos(Math.PI * (index % 2 + fraction))) / 2;
  return { left, right: 1 - left };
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
